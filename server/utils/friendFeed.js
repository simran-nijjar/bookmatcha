const { run } = require('./friends');

const ROWS_AT_ONCE = 300;
const MAX_CARDS = 3;
const CARD_DAYS = 30;

const FRIENDS_QUERY = `
    SELECT u.user_id AS userId, u.user_name AS username, p.picture_id AS picture
    FROM friendships f
    INNER JOIN users u ON u.user_id = IF(f.user_low_id = ?, f.user_high_id, f.user_low_id)
    LEFT JOIN profile_pictures p ON p.user_id = u.user_id
    WHERE (f.user_low_id = ? OR f.user_high_id = ?) AND f.status = 'accepted'
    ORDER BY u.user_name
`;

const ACTIVITY_ROWS = `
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
`;

const FEED_QUERY = `
    SELECT a.userId, a.type, a.happenedAt, a.rating, a.review,
        b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink,
        ms.slug AS myShelfSlug, ms.name AS myShelfName
    FROM (
        ${ACTIVITY_ROWS}
    ) a
    INNER JOIN books b ON b.book_id = a.bookId
    LEFT JOIN user_books mb ON mb.user_id = ? AND mb.book_id = a.bookId
    LEFT JOIN shelves ms ON ms.shelf_id = mb.shelf_id
    WHERE a.happenedAt <= ?
    ORDER BY a.happenedAt DESC, a.userId, a.bookId, a.type
    LIMIT ? OFFSET ?
`;

const COUNT_QUERY = `
    SELECT COUNT(DISTINCT a.userId) AS total
    FROM (
        ${ACTIVITY_ROWS}
    ) a
    WHERE a.happenedAt >= ?
`;

const groupRows = (rows, timeZone) => {
    const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    const entries = new Map();
    for (const row of rows) {
        const day = format.format(row.happenedAt);
        const key = [day, row.userId, row.type, row.type === 'reviewed' ? row.bookId : ''].join('|');
        if (!entries.has(key)) entries.set(key, { day, items: [] });
        entries.get(key).items.push(row);
    }
    return [...entries.values()];
};

const splitFeed = (rows, { skip, limit, timeZone, isComplete }) => {
    const entries = groupRows(rows, timeZone);
    const end = skip + limit;
    const lastDay = entries.at(-1)?.day;
    const finished = isComplete ? entries.length : entries.filter(({ day }) => day !== lastDay).length;
    if (!isComplete && finished < end) return null;

    const following = entries[end];
    const firstOfDay = following && entries.findIndex(({ day }) => day === following.day);
    return {
        entries: entries.slice(skip, end),
        next: following ? { before: entries[firstOfDay].items[0].happenedAt, skip: end - firstOfDay } : null,
    };
};

const pickCards = (rows, { timeZone, since, isComplete }) => {
    const newest = new Map();
    for (const entry of groupRows(rows, timeZone)) {
        const [{ userId, happenedAt }] = entry.items;
        if (happenedAt >= since && !newest.has(userId)) newest.set(userId, entry);
    }
    const cards = [...newest.values()].slice(0, MAX_CARDS);
    if (isComplete) return cards;

    const last = groupRows(rows.slice(-1), timeZone)[0];
    const hasFoundAll = cards.length === MAX_CARDS || last.items[0].happenedAt < since;
    return hasFoundAll && cards.every(({ day }) => day !== last.day) ? cards : null;
};

const loadFriends = (userId) => run(FRIENDS_QUERY, [userId, userId, userId]);

const loadFeed = async (userId, friends, latest, pick) => {
    const friendIds = friends.map((friend) => friend.userId);
    const rows = [];
    let result = null;
    while (!result) {
        const batch = await run(FEED_QUERY, [friendIds, friendIds, userId, latest, ROWS_AT_ONCE, rows.length]);
        rows.push(...batch);
        result = pick(rows, batch.length < ROWS_AT_ONCE);
    }
    return result;
};

const getCardStart = () => new Date(Date.now() - CARD_DAYS * 24 * 60 * 60 * 1000);

const loadFriendCards = async (userId, timeZone) => {
    const friends = await loadFriends(userId);
    if (friends.length === 0) return [];

    const usernames = new Map(friends.map((friend) => [friend.userId, friend.username]));
    const since = getCardStart();
    const entries = await loadFeed(userId, friends, new Date(Date.now() + 60000), (rows, isComplete) => pickCards(rows, { timeZone, since, isComplete }));
    return entries.map(({ items: [{ userId: friendId, type, happenedAt, bookId, title, author, imageLink, rating }, ...others] }) => ({
        username: usernames.get(friendId),
        type,
        happenedAt,
        bookCount: others.length + 1,
        book: { bookId, title, author, imageLink, rating: rating === null ? null : Number(rating) },
    }));
};

const countFriendCards = async (userId) => {
    const friendIds = (await loadFriends(userId)).map((friend) => friend.userId);
    if (friendIds.length === 0) return 0;
    const [{ total }] = await run(COUNT_QUERY, [friendIds, friendIds, getCardStart()]);
    return Math.min(Number(total), MAX_CARDS);
};

module.exports = { splitFeed, loadFriends, loadFeed, loadFriendCards, countFriendCards };
