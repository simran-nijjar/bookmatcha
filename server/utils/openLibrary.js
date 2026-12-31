const axios = require('axios');

const SEARCH_URL = 'https://openlibrary.org/search.json';
const FIELDS = 'key,title,author_name,cover_i,editions,editions.title,editions.isbn,editions.cover_i';
const WORK_ID = /^OL[0-9]+W$/;

const isOpenLibraryId = (bookId) => WORK_ID.test(bookId);

const search = async (params) => {
    const { data } = await axios.get(SEARCH_URL, {
        params: { ...params, lang: 'en', fields: FIELDS },
        headers: { 'User-Agent': 'book-search' },
        timeout: 5000,
    });
    return data.docs ?? [];
};

const toVolume = ({ key, title, author_name: authors = [], cover_i: workCover, editions }) => {
    const edition = editions?.docs?.[0] ?? {};
    const cover = edition.cover_i ?? workCover;
    const isbns = edition.isbn ?? [];
    return {
        id: String(key).split('/').pop(),
        volumeInfo: {
            title: edition.title || title,
            authors,
            industryIdentifiers: isbns.map((identifier) => ({ type: `ISBN_${identifier.length}`, identifier })),
            ...(Number.isInteger(cover) && cover > 0 && { imageLinks: { thumbnail: `https://covers.openlibrary.org/b/id/${cover}-L.jpg` } }),
        },
    };
};

const searchOpenLibrary = async (query, offset, limit) => (
    (await search({ q: query, offset, limit })).map(toVolume).filter(({ id, volumeInfo }) => isOpenLibraryId(id) && volumeInfo.title)
);

const getOpenLibraryBook = async (bookId) => {
    const [work] = await search({ q: `key:/works/${bookId}`, limit: 1 });
    if (!work) throw Object.assign(new Error('Book not found'), { response: { status: 404 } });
    return toVolume(work);
};

module.exports = { isOpenLibraryId, searchOpenLibrary, getOpenLibraryBook };
