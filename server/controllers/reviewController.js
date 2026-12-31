const connection = require('../config/db');
const { isValidBookId, isValidRating } = require('../utils/validation');
const { logError } = require('../utils/log');
const { toPublicReview } = require('../utils/publicReviews');

const MAX_REVIEW_LENGTH = 2000;

const getReviewError = ({ writtenReview, rating }) => {
    if (!rating) {
        return "rating is required";
    }
    if (!isValidRating(rating)) {
        return "rating must be between 0.5 and 5 in half steps";
    }
    if (writtenReview && typeof writtenReview !== 'string') {
        return "Review must be text";
    }
    if (writtenReview && writtenReview.length > MAX_REVIEW_LENGTH) {
        return `Review cannot exceed ${MAX_REVIEW_LENGTH} characters`;
    }
    return null;
};

// Helper to sync a reviewed book to the read shelf
const syncToReadShelf = async (userId, bookId) => {
    const db = connection.promise();
    try {
        const [[shelf]] = await db.query("SELECT shelf_id FROM shelves WHERE user_id = ? AND slug = 'read'", [userId]);
        if (!shelf) return;

        await db.query(`
            INSERT INTO user_books (user_id, book_id, shelf_id, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            ON DUPLICATE KEY UPDATE
                created_at = IF(shelf_id IS NULL, CURRENT_TIMESTAMP, created_at),
                updated_at = IF(shelf_id IS NULL, CURRENT_TIMESTAMP, updated_at),
                shelf_id = COALESCE(shelf_id, VALUES(shelf_id))
        `, [userId, bookId, shelf.shelf_id]);
    } catch (error) {
        logError('reviews.shelf_failed', { code: error.code, message: error.message });
    }
};

// Add a review for a book
exports.addReview = (req, res) => {
    const userId = req.user.userId;
    const writtenReview = req.body.writtenReview || '';
    const { bookId, rating } = req.body;

    // Validate input
    if (!isValidBookId(bookId)) {
        return res.status(400).json({ message: "A valid bookId is required" });
    }

    const reviewError = getReviewError(req.body);
    if (reviewError) {
        return res.status(400).json({ message: reviewError });
    }

    const query = 'INSERT INTO reviews (book_id, written_review, rating, user_id) VALUES (?, ?, ?, ?)';

    connection.query(query, [bookId, writtenReview, rating, userId], async (err) => {
        if (err?.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: "You have already reviewed this book" });
        }
        if (err) {
            return res.status(500).json({ message: "Error saving review" });
        }
        await syncToReadShelf(userId, bookId);

        return res.status(201).json({ message: "Review saved successfully" });
    });
};

// Update an existing review
exports.updateReview = (req, res) => {
    const userId = req.user.userId;
    const writtenReview = req.body.writtenReview || '';
    const { bookId, rating } = req.body;

    if (!isValidBookId(bookId)) {
        return res.status(400).json({ message: "A valid bookId is required" });
    }

    const reviewError = getReviewError(req.body);
    if (reviewError) {
        return res.status(400).json({ message: reviewError });
    }

    const query = `
        UPDATE reviews
        SET written_review = ?, rating = ?, updated_at = CURRENT_TIMESTAMP
        WHERE book_id = ? AND user_id = ?
    `;

    connection.query(query, [writtenReview, rating, bookId, userId], async (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error updating review" });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        await syncToReadShelf(userId, bookId);

        return res.status(200).json({ message: "Review updated successfully" });
    });
};

// Get all reviews for a specific book
exports.getBookReviews = (req, res) => {
    const { bookId } = req.query;

    if (!isValidBookId(bookId)) {
        return res.status(400).json({ message: "A valid bookId is required" });
    }

    const query = `
        SELECT 
            r.BookReviewID,
            r.written_review,
            r.rating,
            r.book_id,
            r.created_at,
            r.updated_at,
            r.spoiler_flag,
            b.name AS bookTitle,
            b.author AS bookAuthor,
            avg_ratings.average_rating,
            u.user_name,
            p.picture_id AS picture
        FROM reviews r
        INNER JOIN books b ON r.book_id = b.book_id
        INNER JOIN users u ON r.user_id = u.user_id
        LEFT JOIN profile_pictures p ON p.user_id = u.user_id
        LEFT JOIN (
            SELECT book_id, AVG(rating) AS average_rating
            FROM reviews
            GROUP BY book_id
        ) AS avg_ratings ON r.book_id = avg_ratings.book_id
        WHERE r.book_id = ?;
    `;

    connection.query(query, [bookId], (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error getting reviews for bookId: " + bookId });
        }
        return res.status(200).json(result.map(toPublicReview));
    });
};

// Get all reviews written by a user
exports.getUsersBookReviews = (req, res) => {
    const userId = req.user.userId;

    if (!userId) {
        return res.status(401).json({ message: "userId is required" });
    }

    const query = `
        SELECT 
            r.BookReviewID,
            r.written_review,
            r.rating,
            r.book_id,
            r.created_at,
            r.updated_at,
            r.spoiler_flag,
            b.name AS bookTitle,
            b.author AS bookAuthor,
            avg_ratings.average_rating
        FROM reviews r
        INNER JOIN books b ON r.book_id = b.book_id
        LEFT JOIN (
            SELECT book_id, AVG(rating) AS average_rating
            FROM reviews
            GROUP BY book_id
        ) AS avg_ratings ON r.book_id = avg_ratings.book_id
        WHERE r.user_id = ?;
    `;

    connection.query(query, [userId], (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error getting reviews written by user" });
        }
        return res.status(200).json(result);
    });
};

// Get a specific review for a book by a user
exports.getReviewForBookByUser = (req, res) => {
    const userId = req.user.userId;
    const { bookId } = req.query;

    if (!isValidBookId(bookId)) {
        return res.status(400).json({ message: "A valid bookId is required" });
    }

    const query = 'SELECT * FROM reviews WHERE book_id = ? AND user_id = ?';

    connection.query(query, [bookId, userId], (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error getting review" });
        }
        return res.status(200).json(result);
    });
};

// Delete a review
exports.deleteReview = (req, res) => {
    const userId = req.user.userId;
    const reviewID = req.params.id;

    const query = 'DELETE FROM reviews WHERE BookReviewID = ? AND user_id = ?';

    connection.query(query, [reviewID, userId], (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error deleting review" });
        }
        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Review not found" });
        }
        return res.status(200).json({ message: "Review deleted successfully" });
    });
};