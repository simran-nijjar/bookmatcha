const { handleErrors } = require('../utils/friends');
const { getVolume, isMissingVolume, toBookRecord } = require('../utils/googleBooks');
const { createImport, getImport, addBook, stopImport, undoImport, markImportSeen } = require('../utils/imports');
const { wakeImports, isImportPaused } = require('../utils/importWorker');
const { isValidBookId, isValidDay, isValidId, isValidRating } = require('../utils/validation');
const { SHELF_STATUSES } = require('../constants/shelfConstants');

const MAX_BOOKS = 5000;
const MAX_TEXT_LENGTH = 255;
const MAX_REVIEW_LENGTH = 2000;
const FIRST_DAY = '1900-01-01';
const ISBN = /^([0-9]{13}|[0-9]{9}[0-9X])$/;
const NOT_FOUND = { message: 'Import not found.' };

const isText = (value, max) => typeof value === 'string' && value.length <= max;
const isOptional = (value, check) => value === null || value === undefined || check(value);
const isDay = (value) => isValidDay(value) && value >= FIRST_DAY;

const isValidBook = (book) => (
    book !== null && typeof book === 'object'
    && isText(book.title, MAX_TEXT_LENGTH) && book.title.trim() !== ''
    && isText(book.author, MAX_TEXT_LENGTH)
    && SHELF_STATUSES.includes(book.shelf)
    && isOptional(book.isbn, (isbn) => typeof isbn === 'string' && ISBN.test(isbn))
    && isOptional(book.rating, isValidRating)
    && isOptional(book.review, (review) => isText(review, MAX_REVIEW_LENGTH) && isValidRating(book.rating))
    && isOptional(book.finishedDate, (day) => isDay(day) && book.shelf === 'read')
    && isOptional(book.addedDate, isDay)
);

const toRow = ({ title, author, shelf, isbn = null, rating = null, review = null, finishedDate = null, addedDate = null }) => ({
    title: title.trim(), author: author.trim(), shelf, isbn, rating, review, finishedDate, addedDate,
});

const sendImport = async (res, userId, status = 200) => {
    const current = await getImport(userId);
    return res.status(status).json(current && { ...current, status: current.status === 'running' && isImportPaused() ? 'paused' : current.status });
};

const withImport = (handler) => handleErrors((req, res) => (
    isValidId(req.params.id) ? handler(req, res, Number(req.params.id)) : res.status(404).json(NOT_FOUND)
));

exports.getCurrentImport = handleErrors(async (req, res) => {
    await sendImport(res, req.user.userId);
    wakeImports();
});

exports.startImport = handleErrors(async (req, res) => {
    const { books } = req.body;
    if (!Array.isArray(books) || books.length === 0 || !books.every(isValidBook)) {
        return res.status(400).json({ message: 'We couldn’t read that list of books. Please try your file again.' });
    }
    if (books.length > MAX_BOOKS) {
        return res.status(400).json({ message: `You can import up to ${MAX_BOOKS.toLocaleString('en-US')} books at a time.` });
    }
    if (!await createImport(req.user.userId, books.map(toRow))) {
        return res.status(409).json({ message: 'You already have an import running.' });
    }
    await sendImport(res, req.user.userId, 201);
    wakeImports();
});

exports.stopImport = withImport(async (req, res, importId) => {
    await stopImport(req.user.userId, importId);
    return sendImport(res, req.user.userId);
});

exports.undoImport = withImport(async (req, res, importId) => {
    const removed = await undoImport(req.user.userId, importId);
    return removed === null ? res.status(404).json(NOT_FOUND) : res.status(200).json({ removed });
});

exports.markSeen = withImport(async (req, res, importId) => {
    await markImportSeen(req.user.userId, importId);
    return res.status(204).end();
});

exports.matchBook = withImport(async (req, res, importId) => {
    const { bookId } = req.body;
    if (!isValidBookId(bookId) || !isValidId(req.params.rowId)) {
        return res.status(400).json({ message: 'Please choose a book.' });
    }

    let book;
    try {
        book = toBookRecord(await getVolume(bookId));
    } catch (error) {
        return isMissingVolume(bookId, error)
            ? res.status(404).json({ message: 'That book could not be found.' })
            : res.status(502).json({ message: 'That book could not be loaded. Please try again later.' });
    }

    const status = await addBook({ importId, rowId: Number(req.params.rowId), userId: req.user.userId, book: { ...book, bookId }, from: 'missing' });
    return status ? res.status(200).json({ status, title: book.title }) : res.status(404).json(NOT_FOUND);
});
