const { run } = require('./friends');
const { splitAuthors } = require('./recommend');
const { getEditionKeys } = require('./relatedBooks');
const { searchOpenLibrary } = require('./openLibrary');

const SAVED_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink
    FROM books b
    LEFT JOIN (SELECT book_id, COUNT(*) AS total FROM reviews GROUP BY book_id) r ON r.book_id = b.book_id
    WHERE b.name LIKE ? OR b.author LIKE ?
    ORDER BY COALESCE(r.total, 0) DESC, b.name, b.book_id
    LIMIT ?
`;

const searchSaved = async (query, limit) => {
    const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`;
    return (await run(SAVED_QUERY, [pattern, pattern, limit])).map(({ bookId, title, author, imageLink }) => ({
        id: bookId,
        volumeInfo: { title, authors: splitAuthors(author), ...(imageLink && { imageLinks: { thumbnail: imageLink } }) },
    }));
};

const getKeys = ({ volumeInfo: { title, authors } }) => getEditionKeys({ title, author: authors.join(', ') });

const searchWithoutGoogle = async (query, startIndex, limit) => {
    const [saved, openLibrary] = await Promise.allSettled([
        startIndex === 0 ? searchSaved(query, limit) : [],
        searchOpenLibrary(query, startIndex, limit),
    ]);
    const known = saved.value ?? [];
    if (openLibrary.status === 'rejected' && known.length === 0) throw openLibrary.reason;

    const found = openLibrary.value ?? [];
    const seen = new Set(known.flatMap((volume) => [volume.id, ...getKeys(volume)]));
    const items = [...known, ...found.filter((volume) => ![volume.id, ...getKeys(volume)].some((key) => seen.has(key)))];
    return { items, hasMore: found.length === limit };
};

module.exports = { searchWithoutGoogle };
