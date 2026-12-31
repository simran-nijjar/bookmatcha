const { searchVolumes, toBookRecord } = require('./googleBooks');
const { normalize, getMainAuthor, splitAuthors } = require('./recommend');
const { groupEditions } = require('./relatedBooks');

const MAX_RESULTS = 20;

const toIsbn13 = (isbn) => {
    if (!isbn || isbn.length === 13) return isbn || null;
    const digits = `978${isbn.slice(0, 9)}`;
    const total = [...digits].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0);
    return `${digits}${(10 - (total % 10)) % 10}`;
};

const removeLabels = (title) => title.replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || title;

const getTitleKeys = (title) => {
    const plain = removeLabels(title || '');
    return [...new Set([normalize(plain), normalize(plain.split(':')[0])])].filter(Boolean);
};

const getLastName = (name) => normalize((name || '').trim().split(/\s+/).at(-1));

const isSameAuthor = (author, names) => {
    const wanted = getMainAuthor(author);
    return !wanted || names.some((name) => normalize(name) === normalize(wanted) || getLastName(name) === getLastName(wanted));
};

const getVolumeTitleKeys = ({ title = '', subtitle }) => [...new Set([...getTitleKeys(title), ...(subtitle ? getTitleKeys(`${title}: ${subtitle}`) : [])])];

const pickVolume = (volumes, { title, author }) => {
    const wanted = getTitleKeys(title);
    return volumes
        .filter(({ volumeInfo: info = {} }) => isSameAuthor(author, info.authors ?? []) && getVolumeTitleKeys(info).some((key) => wanted.includes(key)))
        .map((volume, index) => {
            const isFullTitle = getVolumeTitleKeys(volume.volumeInfo).includes(wanted[0]);
            return { volume, score: (isFullTitle ? 100 : 0) + (volume.volumeInfo.imageLinks ? 50 : 0) - index };
        })
        .sort((a, b) => b.score - a.score)[0]?.volume ?? null;
};

const hasIsbn = ({ volumeInfo = {} }, isbn) => (volumeInfo.industryIdentifiers ?? []).some(({ identifier }) => toIsbn13(String(identifier).replace(/[^0-9X]/gi, '')) === isbn);

const findOnGoogle = async ({ title, author, isbn }, countLookup) => {
    const isbn13 = toIsbn13(isbn);
    if (isbn13) {
        await countLookup();
        const volumes = await searchVolumes(`isbn:${isbn13}`, 0, MAX_RESULTS, { purpose: 'import' });
        const match = volumes.find((volume) => hasIsbn(volume, isbn13)) ?? pickVolume(volumes, { title, author });
        if (match) return toBookRecord(match);
    }

    await countLookup();
    const clean = (text) => text.replace(/"/g, '').trim();
    const mainAuthor = getMainAuthor(author);
    const query = `intitle:"${clean(removeLabels(title).split(':')[0])}"${mainAuthor ? ` inauthor:"${clean(mainAuthor)}"` : ''}`;
    const match = pickVolume(await searchVolumes(query, 0, MAX_RESULTS, { purpose: 'import' }), { title, author });
    return match ? toBookRecord(match) : null;
};

const createSavedBooks = (books) => {
    const byIsbn = new Map(books.filter(({ isbn }) => isbn).map((book) => [toIsbn13(book.isbn), book]).reverse());
    const { findMain } = groupEditions(books);
    return ({ title, author, isbn }) => {
        const exact = isbn && byIsbn.get(toIsbn13(isbn));
        return exact || (splitAuthors(author).length > 0 ? findMain({ bookId: '', title, author }) : null);
    };
};

module.exports = { toIsbn13, pickVolume, findOnGoogle, createSavedBooks };
