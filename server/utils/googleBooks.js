const axios = require('axios');

const BASE_URL = 'https://www.googleapis.com/books/v1/volumes';

const searchVolumes = async (q, startIndex, maxResults) => {
    const response = await axios.get(BASE_URL, {
        params: { q, startIndex, maxResults, key: process.env.GOOGLE_BOOKS_API_KEY },
        timeout: 10000,
    });
    return response.data.items || [];
};

const getVolume = async (bookId) => {
    const response = await axios.get(`${BASE_URL}/${encodeURIComponent(bookId)}`, {
        params: { key: process.env.GOOGLE_BOOKS_API_KEY },
        timeout: 10000,
    });
    return response.data;
};

const toBookRecord = (volume) => {
    const info = volume.volumeInfo || {};
    const identifiers = info.industryIdentifiers || [];
    const categories = info.categories || [];
    const isbn = identifiers.find(id => id.type === 'ISBN_13') || identifiers.find(id => id.type === 'ISBN_10');
    const imageLink = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || '';

    return {
        bookId: volume.id,
        title: (info.title || 'Untitled').slice(0, 255),
        author: (info.authors?.join(', ') || 'Unknown').slice(0, 255),
        imageLink: imageLink.replace(/^http:/, 'https:'),
        genre: (categories[0]?.split('/')[1]?.trim() || 'Unknown').slice(0, 100),
        subGenre: (categories.map(c => c.split('/')[2]?.trim()).filter(Boolean).join(',') || 'Unknown').slice(0, 100),
        isbn: isbn?.identifier?.slice(0, 20) || null,
    };
};

module.exports = { searchVolumes, getVolume, toBookRecord };
