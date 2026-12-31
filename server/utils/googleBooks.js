const axios = require('axios');
const { useGoogleRequest } = require('./googleBudget');
const { isOpenLibraryId, getOpenLibraryBook } = require('./openLibrary');

const BASE_URL = 'https://www.googleapis.com/books/v1/volumes';

const VOLUME_ID_LENGTH = 12;

const SEARCH_CACHE_TIME = 24 * 60 * 60 * 1000;
const MAX_CACHED_SEARCHES = 300;
const cachedSearches = new Map();

const MAX_SAVED_RESPONSES = 500;
const savedResponses = new Map();
const runningRequests = new Map();

const getCacheTime = (headers) => {
    const cacheControl = String(headers?.['cache-control'] ?? '').toLowerCase();
    if (/no-store|no-cache/.test(cacheControl)) return 0;
    const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] ?? 0);
    return Math.max(0, maxAge - (Number(headers?.age) || 0)) * 1000;
};

const requestBooks = async (key, path, params, purpose) => {
    useGoogleRequest(purpose);
    const response = await axios.get(`${BASE_URL}${path}`, {
        params: { ...params, key: process.env.GOOGLE_BOOKS_API_KEY },
        timeout: 10000,
    });
    const cacheTime = getCacheTime(response.headers);
    savedResponses.delete(key);
    if (cacheTime > 0) {
        const isPrivate = /private/i.test(String(response.headers['cache-control']));
        savedResponses.set(key, { data: response.data, expiresAt: Date.now() + cacheTime, isPrivate });
        if (savedResponses.size > MAX_SAVED_RESPONSES) {
            savedResponses.delete(savedResponses.keys().next().value);
        }
    }
    return response.data;
};

const getKey = (path, params = {}) => JSON.stringify([path, params]);

const getFromGoogle = (path, params, purpose) => {
    const key = getKey(path, params);
    const saved = savedResponses.get(key);
    if (saved?.expiresAt > Date.now()) return Promise.resolve(saved.data);

    if (!runningRequests.has(key)) {
        runningRequests.set(key, requestBooks(key, path, params, purpose).finally(() => runningRequests.delete(key)));
    }
    return runningRequests.get(key);
};

const searchVolumes = async (q, startIndex, maxResults, { purpose = 'reader', ...options } = {}) => {
    const data = await getFromGoogle('', { ...options, q, startIndex, maxResults }, purpose);
    return data.items || [];
};

const searchBooks = async (type, name) => {
    const field = type === 'author' ? 'inauthor' : 'subject';
    const q = `${field}:"${name.replace(/"/g, '')}"`;
    const cached = cachedSearches.get(q);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.volumes;
    }

    const volumes = await searchVolumes(q, 0, 40, { langRestrict: 'en', printType: 'books', purpose: 'extra' });
    cachedSearches.delete(q);
    cachedSearches.set(q, { volumes, expiresAt: Date.now() + SEARCH_CACHE_TIME });
    if (cachedSearches.size > MAX_CACHED_SEARCHES) {
        cachedSearches.delete(cachedSearches.keys().next().value);
    }
    return volumes;
};

const getVolumePath = (bookId) => `/${encodeURIComponent(bookId)}`;

const getVolume = (bookId, purpose = 'reader') => (
    isOpenLibraryId(bookId) ? getOpenLibraryBook(bookId) : getFromGoogle(getVolumePath(bookId), {}, purpose)
);

const getSharedCacheSeconds = (bookId) => {
    const saved = savedResponses.get(getKey(getVolumePath(bookId)));
    return !saved || saved.isPrivate ? 0 : Math.max(0, Math.floor((saved.expiresAt - Date.now()) / 1000));
};

const isMissingVolume = (bookId, error) => {
    const status = error.response?.status;
    return status === 404 || (!isOpenLibraryId(bookId) && bookId.length !== VOLUME_ID_LENGTH && (status === 400 || status >= 500));
};

const getIsbn = ({ industryIdentifiers = [] }) => {
    const isbn = industryIdentifiers.find((id) => id.type === 'ISBN_13') || industryIdentifiers.find((id) => id.type === 'ISBN_10');
    return isbn?.identifier?.slice(0, 20) || null;
};

const getOpenLibraryCover = (isbn) => (
    /^([0-9]{13}|[0-9]{9}[0-9X])$/.test(isbn ?? '') ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : ''
);

const toBookRecord = (volume) => {
    const info = volume.volumeInfo || {};
    const categories = info.categories || [];
    const isbn = getIsbn(info);
    const imageLink = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '';

    return {
        bookId: volume.id,
        title: (info.title || 'Untitled').slice(0, 255),
        author: (info.authors?.join(', ') || 'Unknown').slice(0, 255),
        imageLink: imageLink.replace(/^http:/, 'https:') || getOpenLibraryCover(isbn),
        genre: (categories[0]?.split('/')[1]?.trim() || 'Unknown').slice(0, 100),
        subGenre: (categories.map(c => c.split('/')[2]?.trim()).filter(Boolean).join(',') || 'Unknown').slice(0, 100),
        isbn,
    };
};

module.exports = { searchVolumes, searchBooks, getVolume, getSharedCacheSeconds, isMissingVolume, toBookRecord, getIsbn, getOpenLibraryCover };
