const connection = require('../config/db');
const { searchBooks, getVolume, getSharedCacheSeconds, isMissingVolume, toBookRecord } = require('../utils/googleBooks');
const { getMainAuthor, splitAuthors, splitGenres, fromSearch } = require('../utils/recommend');
const { MIN_SIMILAR_BOOKS, groupEditions, uniqueEditions, getMoreByAuthor, getSimilar } = require('../utils/relatedBooks');
const { toPublicReview } = require('../utils/publicReviews');
const { getSynopsis } = require('../utils/synopsis');
const { isValidBookId } = require('../utils/validation');
const { logError } = require('../utils/log');

const MAX_RELATED_BOOKS = 6;
const MAX_SIMILAR_BOOKS = 24;
const SEARCH_WAIT_MS = 3000;
const NOT_FOUND = { code: 'page_not_found', message: 'Page not found' };

const RATED_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, b.genre, b.sub_genre AS subGenre,
        rated.averageRating, rated.ratingCount, rated.reviewCount, rated.lastModified
    FROM (
        SELECT book_id, AVG(rating) AS averageRating, COUNT(rating) AS ratingCount,
            SUM(CASE WHEN TRIM(COALESCE(written_review, '')) <> '' THEN 1 ELSE 0 END) AS reviewCount,
            MAX(COALESCE(updated_at, created_at)) AS lastModified
        FROM reviews
        GROUP BY book_id
    ) rated
    INNER JOIN books b ON b.book_id = rated.book_id
    ORDER BY rated.ratingCount DESC, rated.reviewCount DESC, b.book_id
    LIMIT 5000
`;

const SHARED_READERS_QUERY = `
    SELECT mine.book_id AS bookId, theirs.book_id AS otherId, COUNT(*) AS readers
    FROM reviews mine
    INNER JOIN reviews theirs ON theirs.user_id = mine.user_id AND theirs.book_id <> mine.book_id AND theirs.rating >= 4
    WHERE mine.rating >= 4
    GROUP BY mine.book_id, theirs.book_id
    HAVING COUNT(*) >= 2
    LIMIT 20000
`;

const SAVED_BOOK_QUERY = `
    SELECT book_id AS bookId, name AS title, author, image_link AS imageLink, genre, sub_genre AS subGenre, isbn
    FROM books
    WHERE book_id = ?
`;

const REVIEWS_QUERY = `
    SELECT r.BookReviewID, u.user_name, p.picture_id AS picture, r.rating, r.written_review, r.created_at
    FROM reviews r
    INNER JOIN users u ON u.user_id = r.user_id
    LEFT JOIN profile_pictures p ON p.user_id = u.user_id
    WHERE r.book_id = ?
    ORDER BY r.created_at DESC, r.BookReviewID DESC
`;

const select = async (sql, values) => (await connection.promise().query(sql, values))[0];

const getRatedBooks = async () => (await select(RATED_QUERY)).map((book) => ({
    ...book,
    averageRating: Number(book.averageRating),
    ratingCount: Number(book.ratingCount),
}));

const getSharedReaders = async () => {
    const readers = new Map();
    for (const { bookId, otherId, readers: count } of await select(SHARED_READERS_QUERY)) {
        if (!readers.has(bookId)) readers.set(bookId, new Map());
        readers.get(bookId).set(otherId, Number(count));
    }
    return readers;
};

const toCard = ({ bookId, title, author, imageLink, averageRating = null, ratingCount = 0 }) => ({
    bookId, title, author, imageLink: imageLink || '', averageRating, ratingCount,
});

const findOnGoogle = async (type, name) => {
    if (!name) return [];
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, SEARCH_WAIT_MS, []); });
    try {
        const volumes = await Promise.race([searchBooks(type, name), timeout]);
        return fromSearch({ source: type, entry: { name, best: null, score: 1 } }, volumes).map(({ book }) => ({
            ...book, averageRating: null, ratingCount: 0,
        }));
    } catch {
        return [];
    } finally {
        clearTimeout(timer);
    }
};

const fillUp = async (books, exclude, findMain, search) => {
    const known = uniqueEditions(books, exclude);
    if (known.length >= MAX_RELATED_BOOKS) return known.slice(0, MAX_RELATED_BOOKS);
    const found = (await search()).map((book) => findMain(book) ?? book);
    return uniqueEditions([...known, ...found], exclude).slice(0, MAX_RELATED_BOOKS);
};

const getMainAndSimilar = (book, rated, sharedReaders) => {
    const { mains, findMain } = groupEditions(rated);
    const main = findMain(book);
    const similar = getSimilar(main ?? book, mains, sharedReaders.get(main?.bookId ?? book.bookId));
    return { mains, findMain, main, similar, hasSimilarPage: main !== null && similar.length >= MIN_SIMILAR_BOOKS };
};

const fail = (res, error) => {
    logError('pages.failed', { code: error.code, status: error.response?.status, message: error.message });
    return res.status(503).json({ message: 'This page could not be loaded. Please try again later.' });
};

exports.getBookPage = async (req, res) => {
    const { bookId } = req.params;
    const isCrawler = req.query.crawler === '1';
    if (!isValidBookId(bookId)) return res.status(404).json(NOT_FOUND);

    try {
        const [[saved], reviews, rated, sharedReaders, google] = await Promise.all([
            select(SAVED_BOOK_QUERY, [bookId]),
            select(REVIEWS_QUERY, [bookId]),
            getRatedBooks(),
            getSharedReaders(),
            getVolume(bookId, isCrawler ? 'crawler' : 'reader').then((volume) => ({ volume }), (error) => ({ error })),
        ]);

        const isMissing = Boolean(google.error) && isMissingVolume(bookId, google.error);
        if (!saved && isMissing) return res.status(404).json(NOT_FOUND);
        if (!saved && google.error) return fail(res, google.error);

        const info = google.volume?.volumeInfo ?? {};
        const book = google.volume ? { ...toBookRecord(google.volume), bookId } : saved;
        const { mains, findMain, main, similar, hasSimilarPage } = getMainAndSimilar(book, rated, sharedReaders);
        const author = getMainAuthor(book.author);
        const [genre] = splitGenres(book.subGenre, book.genre);

        const search = isCrawler ? () => [] : findOnGoogle;
        const moreByAuthor = await fillUp(getMoreByAuthor(book, mains), [main ?? book, book], findMain, () => search('author', author));
        const similarBooks = await fillUp(similar, [main ?? book, book, ...moreByAuthor], findMain, () => search('genre', genre));

        return res.status(200).json({
            book: {
                bookId,
                title: book.title || 'Untitled',
                authors: info.authors ?? splitAuthors(book.author),
                synopsis: google.volume || isMissing ? getSynopsis(info.description) : null,
                imageLink: book.imageLink || '',
                isbn: book.isbn || null,
                viewability: google.volume?.accessInfo?.viewability ?? null,
            },
            reviews: reviews.map(toPublicReview),
            mainBookId: main?.bookId ?? bookId,
            moreByAuthor: moreByAuthor.map(toCard),
            similarBooks: similarBooks.map(toCard),
            hasSimilarPage,
            cacheSeconds: google.volume ? getSharedCacheSeconds(bookId) : 0,
        });
    } catch (error) {
        return fail(res, error);
    }
};

exports.getSimilarPage = async (req, res) => {
    const { bookId } = req.params;
    if (!isValidBookId(bookId)) return res.status(404).json(NOT_FOUND);

    try {
        const [rated, sharedReaders] = await Promise.all([getRatedBooks(), getSharedReaders()]);
        const book = rated.find((other) => other.bookId === bookId);
        const { main, similar, hasSimilarPage } = book ? getMainAndSimilar(book, rated, sharedReaders) : {};
        if (!hasSimilarPage) return res.status(404).json(NOT_FOUND);

        return res.status(200).json({
            book: toCard(book),
            mainBookId: main.bookId,
            books: similar.slice(0, MAX_SIMILAR_BOOKS).map(toCard),
        });
    } catch (error) {
        return fail(res, error);
    }
};

exports.getSitemap = async (req, res) => {
    try {
        const [rated, sharedReaders] = await Promise.all([getRatedBooks(), getSharedReaders()]);
        const { mains } = groupEditions(rated);
        return res.status(200).json({
            books: mains.map((book) => ({
                bookId: book.bookId,
                lastModified: book.lastModified,
                hasSimilarPage: getSimilar(book, mains, sharedReaders.get(book.bookId)).length >= MIN_SIMILAR_BOOKS,
            })),
        });
    } catch (error) {
        return fail(res, error);
    }
};
