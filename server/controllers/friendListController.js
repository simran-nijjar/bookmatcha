const { run, handleErrors } = require('../utils/friends');
const { loadFriends, loadFeed, loadFriendCards, splitFeed } = require('../utils/friendFeed');

const MAX_FRIENDS = 24;
const ENTRIES = 20;
const MAX_NUMBER = 100000;

const READING_QUERY = `
    SELECT ub.user_id AS userId, b.name AS title, b.author, b.image_link AS imageLink
    FROM user_books ub
    INNER JOIN shelves s ON s.shelf_id = ub.shelf_id AND s.user_id = ub.user_id
    INNER JOIN books b ON b.book_id = ub.book_id
    WHERE ub.user_id IN (?) AND s.shelf_type = 'system' AND s.slug = 'reading'
    ORDER BY COALESCE(ub.updated_at, ub.created_at) DESC, ub.id DESC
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

    const usernames = new Map(friends.map((friend) => [friend.userId, friend.username]));
    const feed = await loadFeed(userId, friends, latest, (rows, isComplete) => splitFeed(rows, { skip, limit: ENTRIES, timeZone, isComplete }));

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

exports.getRecentCards = handleErrors(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    return res.status(200).json({ cards: await loadFriendCards(req.user.userId, readTimeZone(req.query.timeZone)) });
});
