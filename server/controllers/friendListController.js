const { run, handleErrors } = require('../utils/friends');
const { splitFeed } = require('../utils/friendFeed');

const MAX_FRIENDS = 24;
const ENTRIES = 20;
const ROWS_AT_ONCE = 300;
const MAX_NUMBER = 100000;

const FRIENDS_QUERY = `
    SELECT u.user_id AS userId, u.user_name AS username, p.picture_id AS picture
    FROM friendships f
    INNER JOIN users u ON u.user_id = IF(f.user_low_id = ?, f.user_high_id, f.user_low_id)
    LEFT JOIN profile_pictures p ON p.user_id = u.user_id
    WHERE (f.user_low_id = ? OR f.user_high_id = ?) AND f.status = 'accepted'
    ORDER BY u.user_name
`;

const READING_QUERY = `
    SELECT ub.user_id AS userId, b.name AS title, b.author, b.image_link AS imageLink
    FROM user_books ub
    INNER JOIN shelves s ON s.shelf_id = ub.shelf_id AND s.user_id = ub.user_id
    INNER JOIN books b ON b.book_id = ub.book_id
    WHERE ub.user_id IN (?) AND s.shelf_type = 'system' AND s.slug = 'reading'
    ORDER BY COALESCE(ub.updated_at, ub.created_at) DESC, ub.id DESC
`;

const FEED_QUERY = `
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
    WHERE a.happenedAt <= ?
    ORDER BY a.happenedAt DESC, a.userId, a.bookId, a.type
    LIMIT ? OFFSET ?
`;

const readNumber = (value, fallback, max) => {
    const number = Number(value ?? fallback);
    return Number.isInteger(number) && number >= 0 ? Math.min(number, max) : fallback;
};

const readTimeZone = (timeZone) => {
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: String(timeZone) }).resolvedOptions().timeZone;
    } catch {
        return 'UTC';
    }
};

const loadFriends = (userId) => run(FRIENDS_QUERY, [userId, userId, userId]);

exports.listFriends = handleErrors(async (req, res) => {
    const { search = '', sort } = req.query;
    const offset = readNumber(req.query.offset, 0, MAX_NUMBER);
    const limit = Math.max(1, readNumber(req.query.limit, MAX_FRIENDS, MAX_FRIENDS));
    const wanted = String(search).trim().toLowerCase();

    const friends = (await loadFriends(req.user.userId)).filter(({ username }) => username.includes(wanted));
    const readingRows = friends.length > 0 ? await run(READING_QUERY, [friends.map(({ userId }) => userId)]) : [];
    const reading = new Map();
    for (const { userId, ...book } of readingRows) {
        if (!reading.has(userId)) reading.set(userId, book);
    }

    const sorted = sort === 'name' ? friends : [...friends.filter(({ userId }) => reading.has(userId)), ...friends.filter(({ userId }) => !reading.has(userId))];
    return res.status(200).json({
        total: friends.length,
        friends: sorted.slice(offset, offset + limit).map(({ userId, username, picture }) => ({ username, picture, reading: reading.get(userId) ?? null })),
    });
});

exports.getFeed = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const timeZone = readTimeZone(req.query.timeZone);
    const skip = readNumber(req.query.skip, 0, MAX_NUMBER);
    const before = new Date(String(req.query.before ?? ''));
    const latest = Number.isNaN(before.getTime()) ? new Date(Date.now() + 60000) : before;

    const friends = await loadFriends(userId);
    if (friends.length === 0) return res.status(200).json({ entries: [], next: null });

    const friendIds = friends.map((friend) => friend.userId);
    const usernames = new Map(friends.map((friend) => [friend.userId, friend.username]));
    const rows = [];
    let feed = null;
    while (!feed) {
        const batch = await run(FEED_QUERY, [friendIds, friendIds, userId, latest, ROWS_AT_ONCE, rows.length]);
        rows.push(...batch);
        feed = splitFeed(rows, { skip, limit: ENTRIES, timeZone, isComplete: batch.length < ROWS_AT_ONCE });
    }

    return res.status(200).json({
        entries: feed.entries.map(({ items }) => ({
            username: usernames.get(items[0].userId),
            type: items[0].type,
            happenedAt: items[0].happenedAt,
            books: items.map((row) => ({
                bookId: row.bookId,
                title: row.title,
                author: row.author,
                imageLink: row.imageLink,
                rating: row.rating === null ? null : Number(row.rating),
                review: row.review?.trim() || null,
                myShelf: row.myShelfSlug ? { slug: row.myShelfSlug, name: row.myShelfName } : null,
            })),
        })),
        next: feed.next,
    });
});
