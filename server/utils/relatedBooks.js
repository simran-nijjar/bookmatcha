const { normalize, getMainAuthor, splitAuthors, splitGenres, getBookKeys } = require('./recommend');

const MIN_SIMILAR_RATING = 3;
const MIN_SHARED_READERS = 2;
const MIN_SIMILAR_BOOKS = 4;
const VOLUME_LABEL = /[([]([^)\]]*\b(?:vol|volume|book|part|no|number)\b[^)\]]*\d[^)\]]*|\s*#?\d+\s*)[)\]]/gi;

const getEditionKeys = ({ title, author }) => (
    splitAuthors(author).length > 0 ? getBookKeys((title || '').replace(VOLUME_LABEL, ' $1 '), author) : []
);

const groupEditions = (books) => {
    const mainByKey = new Map();
    const mainById = new Map();
    for (const book of books) {
        const keys = getEditionKeys(book);
        const main = keys.map((key) => mainByKey.get(key)).find(Boolean) ?? book;
        mainById.set(book.bookId, main);
        keys.filter((key) => !mainByKey.has(key)).forEach((key) => mainByKey.set(key, main));
    }
    const findMain = (book) => mainById.get(book.bookId) ?? getEditionKeys(book).map((key) => mainByKey.get(key)).find(Boolean) ?? null;
    return { mains: [...new Set(mainById.values())], findMain };
};

const uniqueEditions = (books, exclude = []) => {
    const seen = new Set(exclude.flatMap((book) => [book.bookId, ...getEditionKeys(book)]));
    return books.filter((book) => {
        const keys = [book.bookId, ...getEditionKeys(book)];
        const isNew = !keys.some((key) => seen.has(key));
        keys.forEach((key) => seen.add(key));
        return isNew;
    });
};

const isBy = (book, author) => splitAuthors(book.author).some((name) => normalize(name) === normalize(author));

const getMoreByAuthor = (book, mains) => {
    const author = getMainAuthor(book.author);
    return author ? mains.filter((other) => isBy(other, author)) : [];
};

const getSimilar = (book, mains, sharedReaders = new Map()) => {
    const author = getMainAuthor(book.author);
    const genres = new Set(splitGenres(book.genre, book.subGenre).map(normalize));
    return mains
        .filter((other) => other.bookId !== book.bookId && other.averageRating >= MIN_SIMILAR_RATING && !(author && isBy(other, author)))
        .map((other) => {
            const readers = sharedReaders.get(other.bookId) ?? 0;
            return {
                other,
                readers: readers >= MIN_SHARED_READERS ? readers : 0,
                genres: splitGenres(other.genre, other.subGenre).filter((genre) => genres.has(normalize(genre))).length,
            };
        })
        .filter(({ readers, genres: shared }) => readers > 0 || shared > 0)
        .map((match) => ({ ...match, score: match.readers + match.genres + match.other.averageRating / 10 }))
        .sort((a, b) => b.score - a.score || b.other.ratingCount - a.other.ratingCount || (a.other.bookId < b.other.bookId ? -1 : 1))
        .map(({ other }) => other);
};

module.exports = { MIN_SIMILAR_BOOKS, getEditionKeys, groupEditions, uniqueEditions, getMoreByAuthor, getSimilar };
