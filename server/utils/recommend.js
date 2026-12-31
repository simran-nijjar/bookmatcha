const { getIsbn } = require('./googleBooks');

const MAX_AUTHORS = 5;
const MAX_GENRES = 3;
const MAX_RECOMMENDATIONS = 60;
const MIN_LIKED_WEIGHT = 0.1;
const DISLIKED_SCORE = -0.2;
const HIDDEN_GENRE_WEIGHT = -0.6;
const HIDDEN_AUTHOR_WEIGHT = -0.25;

const SHELF_WEIGHTS = { want_to_read: 0.4, reading: 0.4, read: 0.2, dnf: -0.6 };
const DEFAULT_SHELF_WEIGHT = 0.2;
const SOURCE_WEIGHTS = { readers: 1.2, author: 1, genre: 0.7, popular: 0.1 };

const VAGUE_GENRES = new Set(['', 'unknown', 'general', 'fiction', 'nonfiction', 'juvenilefiction', 'juvenilenonfiction', 'youngadultfiction']);
const NAME_ENDINGS = /^(jr|sr|ii|iii|iv|phd|md)\.?$/i;
const NOT_THE_BOOK = /\b(summary (of|and)|study guide|sparknotes|cliffs ?notes|teacher'?s guide|colou?ring book|box(ed)? set|omnibus|(novels|works) of|conversation starters|trivia)\b/i;

const normalize = (text) => (text || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const splitAuthors = (author) => (author || '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name && name !== 'Unknown' && !NAME_ENDINGS.test(name));

const getMainAuthor = (author) => splitAuthors(author)[0] ?? null;

const splitGenres = (...genres) => [...new Set(genres.join(',').split(/[,/]/).map((genre) => genre.trim()))]
    .filter((genre) => !VAGUE_GENRES.has(normalize(genre)));

const getBookKeys = (title, author) => {
    const withoutEdition = (title || '').replace(/[([].*?[)\]]/g, '');
    const titleKey = normalize(withoutEdition) || normalize(title);
    const authors = splitAuthors(author);
    return (authors.length > 0 ? authors : ['']).map((name) => `${titleKey}|${normalize(name)}`);
};

const getWeight = ({ rating, shelf }) => {
    if (rating !== null && rating !== undefined) {
        return (Number(rating) - 2.75) / 2.25;
    }
    return SHELF_WEIGHTS[shelf] ?? DEFAULT_SHELF_WEIGHT;
};

const addPreference = (preferences, name, book, weight) => {
    const key = normalize(name);
    const entry = preferences.get(key) || { name, total: 0, count: 0, best: null, bestWeight: MIN_LIKED_WEIGHT };
    entry.total += weight;
    entry.count += 1;
    entry.score = entry.total / (entry.count + 1);
    if (weight > entry.bestWeight) {
        entry.best = book;
        entry.bestWeight = weight;
    }
    preferences.set(key, entry);
};

const buildTaste = (library, hidden = []) => {
    const authors = new Map();
    const genres = new Map();
    for (const book of library) {
        const weight = getWeight(book);
        splitAuthors(book.author).forEach((name) => addPreference(authors, name, book, weight));
        splitGenres(book.genre, book.subGenre).forEach((name) => addPreference(genres, name, book, weight));
    }
    const ownedIds = new Set(library.map((book) => book.bookId));
    for (const book of hidden.filter(({ reason, bookId }) => reason === 'taste' && !ownedIds.has(bookId))) {
        splitAuthors(book.author).forEach((name) => addPreference(authors, name, book, HIDDEN_AUTHOR_WEIGHT));
        splitGenres(book.genre, book.subGenre).forEach((name) => addPreference(genres, name, book, HIDDEN_GENRE_WEIGHT));
    }
    return { authors, genres };
};

const getFavourites = (preferences, limit) => [...preferences.values()]
    .filter((entry) => entry.best && entry.score > 0)
    .sort((a, b) => b.score - a.score || b.count - a.count)
    .slice(0, limit);

const getSearches = (taste) => [
    ...getFavourites(taste.authors, MAX_AUTHORS).map((entry) => ({ source: 'author', entry })),
    ...getFavourites(taste.genres, MAX_GENRES).map((entry) => ({ source: 'genre', entry })),
];

const getReason = (source, seed) => {
    if (source === 'popular' || !seed) return 'Popular with bookmatcha readers';
    if (source === 'readers') return `Popular with readers who liked ${seed.title}`;
    if (source === 'genre') return `Similar to ${seed.title}`;
    return Number(seed.rating) >= 4 ? `Because you liked ${seed.title}` : `Because you added ${seed.title}`;
};

const toCandidate = (volume) => {
    const info = volume.volumeInfo || {};
    return {
        bookId: volume.id,
        title: info.title || '',
        author: info.authors?.join(', ') || 'Unknown',
        imageLink: (info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '').replace(/^http:/, 'https:'),
        genres: splitGenres(...(info.categories || [])),
        language: info.language,
        isbn: getIsbn(info),
        googleRating: info.averageRating,
        googleRatingCount: info.ratingsCount,
    };
};

const fromSearch = ({ source, entry }, volumes) => volumes
    .map(toCandidate)
    .filter((book) => book.title && !NOT_THE_BOOK.test(book.title) && (!book.language || book.language === 'en'))
    .filter((book) => (source === 'author'
        ? splitAuthors(book.author).some((name) => normalize(name) === normalize(entry.name))
        : book.imageLink && book.author !== 'Unknown'))
    .map((book, index) => ({ book, source, seed: entry.best, strength: entry.score * (1 - index / 100) }));

const fromReaders = (rows, library) => rows.map((row) => ({
    book: row,
    source: 'readers',
    seed: library.find((book) => book.bookId === row.seedId),
    strength: (row.readers / Math.sqrt(row.seedReaders * row.bookReaders)) * (row.readers / (row.readers + 1)),
}));

const fromPopular = (rows) => rows.map((row) => ({
    book: row,
    source: 'popular',
    seed: null,
    strength: ((row.ratingTotal + 3 * 3) / (row.ratingCount + 3)) / 5,
}));

const getQuality = (book) => {
    const cover = book.imageLink ? 0.1 : -0.1;
    if (!book.googleRatingCount) return cover;
    return cover + ((book.googleRating - 3) / 10) * (book.googleRatingCount / (book.googleRatingCount + 5));
};

const getDislikes = (book, taste) => {
    const authors = splitAuthors(book.author).map((name) => taste.authors.get(normalize(name))?.score ?? 0);
    const genres = (book.genres || splitGenres(book.genre, book.subGenre)).map((name) => taste.genres.get(normalize(name))?.score ?? 0);
    return { author: Math.min(0, ...authors), genre: Math.min(0, ...genres) };
};

const spreadOut = (books) => {
    const remaining = [...books];
    const authorCounts = new Map();
    const seedCounts = new Map();
    const result = [];
    const getSpreadScore = (book) => {
        const repeats = 0.75 ** (authorCounts.get(book.authorKey) || 0) * 0.92 ** (seedCounts.get(book.reason) || 0);
        return book.score > 0 ? book.score * repeats : book.score;
    };

    while (remaining.length > 0 && result.length < MAX_RECOMMENDATIONS) {
        let best = 0;
        for (let i = 1; i < remaining.length; i++) {
            if (getSpreadScore(remaining[i]) > getSpreadScore(remaining[best])) best = i;
        }
        const [book] = remaining.splice(best, 1);
        authorCounts.set(book.authorKey, (authorCounts.get(book.authorKey) || 0) + 1);
        seedCounts.set(book.reason, (seedCounts.get(book.reason) || 0) + 1);
        result.push(book);
    }
    return result;
};

const rank = (library, taste, suggestions, hidden = []) => {
    const excluded = [...library, ...hidden];
    const excludedIds = new Set(excluded.map((book) => book.bookId));
    const excludedKeys = new Set(excluded.flatMap((book) => getBookKeys(book.title, book.author)));
    const hiddenAuthors = new Set(hidden.filter(({ reason }) => reason === 'author').map(({ author }) => normalize(getMainAuthor(author))).filter(Boolean));
    const found = new Map();

    for (const { book, source, seed, strength } of suggestions) {
        const keys = getBookKeys(book.title, book.author);
        if (excludedIds.has(book.bookId) || keys.some((key) => excludedKeys.has(key))) continue;
        if (splitAuthors(book.author).some((name) => hiddenAuthors.has(normalize(name)))) continue;

        const points = SOURCE_WEIGHTS[source] * strength;
        const entry = keys.map((key) => found.get(key)).find(Boolean) || { book, points: {}, topPoints: 0 };
        if (!entry.book.imageLink && book.imageLink) entry.book = book;
        entry.points[source] = Math.max(entry.points[source] || 0, points);
        if (points > entry.topPoints) {
            entry.topPoints = points;
            entry.reason = getReason(source, seed);
        }
        keys.forEach((key) => found.set(key, entry));
    }

    const scored = [];
    for (const { book, points, reason } of new Set(found.values())) {
        const dislikes = getDislikes(book, taste);
        if (dislikes.author <= DISLIKED_SCORE) continue;
        const total = Object.values(points).reduce((sum, value) => sum + value, 0);
        scored.push({
            ...book,
            reason,
            authorKey: normalize(splitAuthors(book.author)[0]),
            score: total + getQuality(book) + dislikes.author + dislikes.genre,
        });
    }
    return spreadOut(scored.sort((a, b) => b.score - a.score));
};

module.exports = { normalize, getMainAuthor, splitAuthors, splitGenres, getBookKeys, buildTaste, getSearches, fromSearch, fromReaders, fromPopular, rank };
