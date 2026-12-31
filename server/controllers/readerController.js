const { run, findReader, areFriends, handleErrors } = require('../utils/friends');
const { getPictureId, getPicture, sendPicture } = require('../utils/pictures');
const { SHELF_STATUSES } = require('../constants/shelfConstants');

const BOOKS_QUERY = `
    SELECT s.slug AS shelf, b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, r.rating
    FROM user_books ub
    INNER JOIN shelves s ON s.shelf_id = ub.shelf_id AND s.user_id = ub.user_id
    INNER JOIN books b ON b.book_id = ub.book_id
    LEFT JOIN reviews r ON r.book_id = ub.book_id AND r.user_id = ub.user_id
    WHERE ub.user_id = ? AND s.shelf_type = 'system' AND s.slug IN (?)
    ORDER BY COALESCE(ub.updated_at, ub.created_at) DESC, ub.id DESC
`;

const REVIEWS_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, r.rating, r.written_review AS review,
        COALESCE(r.updated_at, r.created_at) AS reviewedAt
    FROM reviews r
    INNER JOIN books b ON b.book_id = r.book_id
    WHERE r.user_id = ?
    ORDER BY reviewedAt DESC, r.BookReviewID DESC
`;

const toRating = (rating) => (rating === null ? null : Number(rating));

const forFriends = (handler) => handleErrors(async (req, res) => {
    const reader = await findReader(req.params.username);
    if (!reader || !await areFriends(req.user.userId, reader.userId)) {
        return res.status(404).json({ message: 'You can only see this page if you’re friends.' });
    }
    return handler(req, res, reader);
});

exports.getReader = forFriends(async (req, res, reader) => res.status(200).json({ username: reader.username, picture: await getPictureId(reader.userId) }));

exports.getPicture = handleErrors(async (req, res) => {
    const reader = await findReader(req.params.username);
    return sendPicture(res, reader && await getPicture(reader.userId));
});

exports.getBooks = forFriends(async (req, res, reader) => {
    const rows = await run(BOOKS_QUERY, [reader.userId, SHELF_STATUSES]);
    return res.status(200).json(rows.map(({ shelf, bookId, title, author, imageLink, rating }) => ({
        shelf, bookId, title, author, imageLink, rating: toRating(rating),
    })));
});

exports.getReviews = forFriends(async (req, res, reader) => {
    const rows = await run(REVIEWS_QUERY, [reader.userId]);
    return res.status(200).json(rows.map(({ bookId, title, author, imageLink, rating, review, reviewedAt }) => ({
        bookId, title, author, imageLink, rating: toRating(rating), review, reviewedAt,
    })));
});
