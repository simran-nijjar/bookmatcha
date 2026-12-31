const { run, handleErrors } = require('../utils/friends');
const { getMainAuthor } = require('../utils/recommend');
const { isValidBookId } = require('../utils/validation');

const REASONS = [null, 'taste', 'author'];

const HIDDEN_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, h.reason
    FROM hidden_recommendations h
    INNER JOIN books b ON b.book_id = h.book_id
    WHERE h.user_id = ?
    ORDER BY h.created_at DESC, b.name
`;

exports.getHidden = handleErrors(async (req, res) => {
    const books = [];
    const authors = new Map();
    for (const { reason, ...book } of await run(HIDDEN_QUERY, [req.user.userId])) {
        const name = reason === 'author' ? getMainAuthor(book.author) : null;
        if (name) {
            authors.set(name, [...(authors.get(name) || []), book.bookId]);
        } else {
            books.push(book);
        }
    }
    return res.status(200).json({ books, authors: [...authors].map(([name, bookIds]) => ({ name, bookIds })) });
});

exports.hideBook = handleErrors(async (req, res) => {
    const { bookId } = req.params;
    const { reason = null } = req.body;
    if (!isValidBookId(bookId) || !REASONS.includes(reason)) {
        return res.status(400).json({ message: 'A valid book and reason are required' });
    }

    const books = await run('SELECT 1 FROM books WHERE book_id = ?', [bookId]);
    if (books.length === 0) {
        return res.status(404).json({ message: 'Book not found' });
    }

    await run(
        'INSERT INTO hidden_recommendations (user_id, book_id, reason) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE reason = VALUES(reason)',
        [req.user.userId, bookId, reason]
    );
    return res.status(200).json({ message: 'Book hidden' });
});

exports.showBook = handleErrors(async (req, res) => {
    const { bookId } = req.params;
    if (!isValidBookId(bookId)) {
        return res.status(400).json({ message: 'A valid book is required' });
    }
    await run('DELETE FROM hidden_recommendations WHERE user_id = ? AND book_id = ?', [req.user.userId, bookId]);
    return res.status(200).json({ message: 'Book can be recommended again' });
});
