export const MAX_BOOKS = 5000;
export const MAX_REVIEW_LENGTH = 2000;

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_TEXT_LENGTH = 255;
const FIRST_DAY = '1900-01-01';
const SPOILER_NOTE = '(Contains spoilers) ';
const NEEDED_COLUMNS = ['Title', 'Author', 'My Rating', 'Exclusive Shelf'];
const SHELF_SLUGS = { read: 'read', 'currently-reading': 'reading', 'to-read': 'want_to_read' };
const DNF_SHELF = /^(dnf|did-?not-?finish(ed)?|abandoned|gave-up(-on)?|unfinished|(books-)?i-did-not-finish)$/;

export const parseCsv = (text) => {
    const rows = [];
    let row = [];
    let field = '';
    let isQuoted = false;
    const endRow = () => {
        row.push(field);
        if (row.length > 1 || field !== '') rows.push(row);
        row = [];
        field = '';
    };

    for (let i = text.charCodeAt(0) === 0xFEFF ? 1 : 0; i < text.length; i++) {
        const character = text[i];
        if (isQuoted) {
            if (character !== '"') field += character;
            else if (text[i + 1] === '"') {
                field += '"';
                i += 1;
            } else isQuoted = false;
        } else if (character === '"' && field === '') isQuoted = true;
        else if (character === ',') {
            row.push(field);
            field = '';
        } else if (character === '\n') endRow();
        else if (character !== '\r') field += character;
    }
    endRow();
    return rows;
};

const cleanText = (text) => (text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);

const getIsbn = (...values) => values
    .map((value) => (value || '').toUpperCase().replace(/[^0-9X]/g, ''))
    .find((value) => /^([0-9]{13}|[0-9]{9}[0-9X])$/.test(value)) ?? null;

const getDay = (value) => {
    const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec((value || '').trim());
    if (!match) return null;
    const day = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
    const time = new Date(day);
    return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(day) && day >= FIRST_DAY ? day : null;
};

const getRating = (value) => {
    const rating = Number(value);
    return rating >= 0.5 && rating <= 5 && Number.isInteger(rating * 2) ? rating : null;
};

const getShelf = (exclusive, shelves) => {
    const names = shelves.split(',').map((name) => name.trim().toLowerCase());
    const known = SHELF_SLUGS[exclusive];
    const isUnfinished = DNF_SHELF.test(exclusive) || names.some((name) => DNF_SHELF.test(name));
    return isUnfinished && (!known || known === 'read') ? 'dnf' : known ?? null;
};

const getReview = (html, spoiler) => {
    if (!html?.trim()) return '';
    const hasSpoiler = /<spoiler>/i.test(html) || spoiler?.trim().toLowerCase() === 'true';
    const withLines = html.replace(/\r?\n/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n');
    const text = new DOMParser().parseFromString(withLines, 'text/html').body.textContent.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return text && hasSpoiler ? `${SPOILER_NOTE}${text}` : text;
};

export const readLibrary = (text) => {
    const [header = [], ...rows] = parseCsv(text);
    const columns = header.map((name) => name.trim());
    if (!NEEDED_COLUMNS.every((name) => columns.includes(name))) return null;

    const library = { books: [], otherShelves: 0, unratedReviews: 0 };
    rows.forEach((values) => {
        const get = (name) => values[columns.indexOf(name)] ?? '';
        const title = cleanText(get('Title'));
        if (!title) return;
        const shelf = getShelf(get('Exclusive Shelf').trim().toLowerCase(), get('Bookshelves'));
        if (!shelf) {
            library.otherShelves += 1;
            return;
        }
        const rating = getRating(get('My Rating'));
        const review = getReview(get('My Review'), get('Spoiler'));
        if (review && rating === null) library.unratedReviews += 1;
        library.books.push({
            title,
            author: cleanText(get('Author')),
            isbn: getIsbn(get('ISBN13'), get('ISBN')),
            shelf,
            rating,
            review: review && rating !== null ? review : null,
            finishedDate: shelf === 'read' ? getDay(get('Date Read')) : null,
            addedDate: getDay(get('Date Added')),
        });
    });
    return library;
};

export const readLibraryFile = async (file) => {
    if (file.size > MAX_FILE_SIZE) return null;
    const library = readLibrary(await file.text());
    return library && library.books.length + library.otherShelves > 0 ? library : null;
};

export const chooseBooks = (books, { shelves, ratings, reviews }) => books
    .filter(({ shelf }) => shelves.includes(shelf))
    .map((book) => ({
        ...book,
        rating: ratings ? book.rating : null,
        review: ratings && reviews ? book.review?.slice(0, MAX_REVIEW_LENGTH) ?? null : null,
    }));
