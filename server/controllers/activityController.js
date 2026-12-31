const { run, handleErrors } = require('../utils/friends');

const ACTIVITY_LIMIT = 20;

const FRIENDS_QUERY = `
    SELECT u.user_id AS userId, u.user_name AS username
    FROM friendships f
    INNER JOIN users u ON u.user_id = IF(f.user_low_id = ?, f.user_high_id, f.user_low_id)
    WHERE (f.user_low_id = ? OR f.user_high_id = ?) AND f.status = 'accepted'
`;

const READING_QUERY = `
    SELECT ub.user_id AS userId, b.name AS title
    FROM user_books ub
    INNER JOIN shelves s ON s.shelf_id = ub.shelf_id AND s.user_id = ub.user_id
    INNER JOIN books b ON b.book_id = ub.book_id
    WHERE ub.user_id IN (?) AND s.shelf_type = 'system' AND s.slug = 'reading'
    ORDER BY COALESCE(ub.updated_at, ub.created_at) DESC, ub.id DESC
`;

const ACTIVITY_QUERY = `
    SELECT a.userId, a.type, a.happenedAt, a.rating, a.review,
        b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink,
        ms.slug AS myShelfSlug, ms.name AS myShelfName
    FROM (
        SELECT r.user_id AS userId, r.book_id AS bookId,
            IF(TRIM(COALESCE(r.written_review, '')) = '', 'rated', 'reviewed') AS type,
            COALESCE(r.updated_at, r.created_at) AS happenedAt, r.rating, r.written_review AS review
        FROM reviews r
        WHERE r.user_id IN (?) AND (r.is_imported = FALSE OR r.updated_at IS NOT NULL)
        UNION ALL
        SELECT ub.user_id, ub.book_id, IF(s.slug = 'reading', 'started', 'read'),
            COALESCE(ub.updated_at, ub.created_at), NULL, NULL
        FROM user_books ub
        INNER JOIN shelves s ON s.shelf_id = ub.shelf_id AND s.user_id = ub.user_id
        LEFT JOIN reviews r ON r.user_id = ub.user_id AND r.book_id = ub.book_id
        WHERE ub.user_id IN (?) AND (ub.is_imported = FALSE OR ub.updated_at IS NOT NULL) AND s.shelf_type = 'system' AND (s.slug = 'reading' OR (s.slug = 'read' AND r.BookReviewID IS NULL))
    ) a
    INNER JOIN books b ON b.book_id = a.bookId
    LEFT JOIN user_books mb ON mb.user_id = ? AND mb.book_id = a.bookId
    LEFT JOIN shelves ms ON ms.shelf_id = mb.shelf_id
    ORDER BY a.happenedAt DESC, a.userId, a.bookId, a.type
    LIMIT ?
`;

exports.getActivity = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const friends = await run(FRIENDS_QUERY, [userId, userId, userId]);
    if (friends.length === 0) {
        return res.status(200).json({ reading: {}, activity: [] });
    }

    const friendIds = friends.map((friend) => friend.userId);
    const usernames = new Map(friends.map((friend) => [friend.userId, friend.username]));
    const [readingRows, activityRows] = await Promise.all([
        run(READING_QUERY, [friendIds]),
        run(ACTIVITY_QUERY, [friendIds, friendIds, userId, ACTIVITY_LIMIT]),
    ]);

    const reading = new Map();
    for (const row of readingRows) {
        const username = usernames.get(row.userId);
        if (!reading.has(username)) reading.set(username, row.title);
    }

    return res.status(200).json({
        reading: Object.fromEntries(reading),
        activity: activityRows.map((row) => ({
            username: usernames.get(row.userId),
            type: row.type,
            happenedAt: row.happenedAt,
            bookId: row.bookId,
            title: row.title,
            author: row.author,
            imageLink: row.imageLink,
            rating: row.rating === null ? null : Number(row.rating),
            review: row.review?.trim() || null,
            myShelf: row.myShelfSlug ? { slug: row.myShelfSlug, name: row.myShelfName } : null,
        })),
    });
});
