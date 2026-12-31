const connection = require('../config/db');
const { searchBooks, getOpenLibraryCover } = require('../utils/googleBooks');
const { getMainAuthor, buildTaste, getSearches, fromSearch, fromReaders, fromPopular, rank } = require('../utils/recommend');

const LIBRARY_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.genre, b.sub_genre AS subGenre, r.rating, s.slug AS shelf
    FROM (
        SELECT book_id FROM reviews WHERE user_id = ?
        UNION
        SELECT book_id FROM user_books WHERE user_id = ? AND shelf_id IS NOT NULL
    ) mine
    INNER JOIN books b ON b.book_id = mine.book_id
    LEFT JOIN reviews r ON r.book_id = mine.book_id AND r.user_id = ?
    LEFT JOIN user_books ub ON ub.book_id = mine.book_id AND ub.user_id = ?
    LEFT JOIN shelves s ON s.shelf_id = ub.shelf_id
    ORDER BY COALESCE(r.updated_at, r.created_at, ub.updated_at, ub.created_at) DESC
`;

const READERS_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, b.genre, b.sub_genre AS subGenre,
        pairs.seedId, pairs.readers,
        (SELECT COUNT(*) FROM reviews WHERE book_id = pairs.seedId AND rating >= 4 AND user_id <> ?) AS seedReaders,
        (SELECT COUNT(*) FROM reviews WHERE book_id = pairs.bookId AND rating >= 4 AND user_id <> ?) AS bookReaders
    FROM (
        SELECT mine.book_id AS seedId, theirs.book_id AS bookId, COUNT(*) AS readers
        FROM reviews mine
        INNER JOIN reviews shared ON shared.book_id = mine.book_id AND shared.user_id <> mine.user_id AND shared.rating >= 4
        INNER JOIN reviews theirs ON theirs.user_id = shared.user_id AND theirs.book_id <> mine.book_id AND theirs.rating >= 4
        WHERE mine.user_id = ? AND mine.rating >= 4
            AND theirs.book_id NOT IN (SELECT book_id FROM reviews WHERE user_id = ?)
        GROUP BY mine.book_id, theirs.book_id
        ORDER BY readers DESC
        LIMIT 200
    ) pairs
    INNER JOIN books b ON b.book_id = pairs.bookId
`;

const POPULAR_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, b.genre, b.sub_genre AS subGenre,
        popular.ratingTotal, popular.ratingCount
    FROM (
        SELECT book_id, SUM(rating) AS ratingTotal, COUNT(rating) AS ratingCount
        FROM reviews
        WHERE book_id NOT IN (SELECT book_id FROM reviews WHERE user_id = ?)
        GROUP BY book_id
        HAVING AVG(rating) >= 3.5
        ORDER BY (SUM(rating) + 9) / (COUNT(rating) + 3) DESC
        LIMIT 40
    ) popular
    INNER JOIN books b ON b.book_id = popular.book_id
`;

const HIDDEN_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.genre, b.sub_genre AS subGenre, h.reason
    FROM hidden_recommendations h
    INNER JOIN books b ON b.book_id = h.book_id
    WHERE h.user_id = ?
`;

const select = async (sql, values) => (await connection.promise().query(sql, values))[0];

const toNumbers = (row, ...names) => ({ ...row, ...Object.fromEntries(names.map((name) => [name, Number(row[name])])) });

const getAverageRatings = async (bookIds) => {
    if (bookIds.length === 0) return new Map();
    const rows = await select('SELECT book_id, AVG(rating) AS average, COUNT(rating) AS total FROM reviews WHERE book_id IN (?) GROUP BY book_id', [bookIds]);
    return new Map(rows.map((row) => [row.book_id, { average: Number(row.average), total: Number(row.total) }]));
};

exports.getRecommendations = async (req, res) => {
    const userId = req.user.userId;

    try {
        const [library, readerRows, popularRows, hidden] = await Promise.all([
            select(LIBRARY_QUERY, [userId, userId, userId, userId]),
            select(READERS_QUERY, [userId, userId, userId, userId]),
            select(POPULAR_QUERY, [userId]),
            select(HIDDEN_QUERY, [userId]),
        ]);

        const taste = buildTaste(library, hidden);
        const searches = getSearches(taste);
        const results = await Promise.allSettled(searches.map(({ source, entry }) => searchBooks(source, entry.name)));
        const found = results.flatMap((result, index) => (
            result.status === 'fulfilled' ? fromSearch(searches[index], result.value) : []
        ));

        const ranked = rank(library, taste, [
            ...fromReaders(readerRows.map((row) => toNumbers(row, 'readers', 'seedReaders', 'bookReaders')), library),
            ...found,
            ...fromPopular(popularRows.map((row) => toNumbers(row, 'ratingTotal', 'ratingCount'))),
        ], hidden);

        const allSearchesFailed = searches.length > 0 && results.every((result) => result.status === 'rejected');
        if (ranked.length === 0 && allSearchesFailed) {
            return res.status(502).json({ message: "Failed to fetch recommendations" });
        }

        const ratings = await getAverageRatings(ranked.map((book) => book.bookId));
        return res.status(200).json({
            personalized: searches.length > 0,
            books: ranked.map(({ bookId, title, author, imageLink, isbn, reason }) => ({
                bookId, title, author, mainAuthor: getMainAuthor(author), imageLink: imageLink || getOpenLibraryCover(isbn), reason, averageRating: ratings.get(bookId)?.average ?? null, ratingCount: ratings.get(bookId)?.total ?? 0,
            })),
        });
    } catch {
        return res.status(500).json({ message: "Error fetching recommendations" });
    }
};
