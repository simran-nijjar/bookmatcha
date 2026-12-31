const { run } = require('./friends');
const { inTransaction } = require('./inTransaction');

const INSERT_SIZE = 200;
const MAX_TRIES = 4;

const withRetries = async (work) => {
    for (let attempt = 1; ; attempt++) {
        try {
            return await inTransaction(work);
        } catch (error) {
            if (error.code !== 'ER_LOCK_DEADLOCK' || attempt === MAX_TRIES) throw error;
        }
    }
};

const toNoon = (day) => new Date(Math.min(Date.now(), new Date(`${day}T12:00:00Z`).getTime()));

const createImport = (userId, books) => withRetries(async (db) => {
    await run('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [userId], db);
    const running = await run("SELECT import_id FROM imports WHERE user_id = ? AND status = 'running' FOR UPDATE", [userId], db);
    if (running.length > 0) return false;

    await run('DELETE FROM imports WHERE user_id = ?', [userId], db);
    const { insertId } = await run("INSERT INTO imports (user_id, status) VALUES (?, 'running')", [userId], db);
    for (let start = 0; start < books.length; start += INSERT_SIZE) {
        const rows = books.slice(start, start + INSERT_SIZE).map((book, index) => [
            insertId, start + index, book.title, book.author, book.isbn, book.shelf, book.rating, book.review, book.finishedDate, book.addedDate,
        ]);
        await run('INSERT INTO import_books (import_id, position, title, author, isbn, shelf, rating, review, finished_date, added_date) VALUES ?', [rows], db);
    }
    return true;
});

const getImport = async (userId) => {
    const [latest] = await run('SELECT import_id AS id, status, is_seen AS isSeen FROM imports WHERE user_id = ? ORDER BY import_id DESC LIMIT 1', [userId]);
    if (!latest) return null;

    const isRunning = latest.status === 'running';
    const [counts, missing, [next]] = await Promise.all([
        run('SELECT status, COUNT(*) AS total FROM import_books WHERE import_id = ? GROUP BY status', [latest.id]),
        isRunning ? [] : run("SELECT id, title, author FROM import_books WHERE import_id = ? AND status = 'missing' ORDER BY position", [latest.id]),
        isRunning ? run("SELECT title FROM import_books WHERE import_id = ? AND status = 'waiting' ORDER BY position LIMIT 1", [latest.id]) : [],
    ]);
    const count = (status) => Number(counts.find((row) => row.status === status)?.total ?? 0);
    const total = counts.reduce((sum, row) => sum + Number(row.total), 0);
    return {
        id: latest.id,
        status: latest.status,
        isSeen: Boolean(latest.isSeen),
        total,
        processed: total - count('waiting'),
        added: count('added'),
        existing: count('existing'),
        now: next?.title ?? null,
        missing,
    };
};

const addBook = ({ importId, rowId, userId, book, from }) => withRetries(async (db) => {
    const [current] = await run('SELECT status FROM imports WHERE import_id = ? AND user_id = ? FOR UPDATE', [importId, userId], db);
    if (!current || (from === 'waiting') !== (current.status === 'running')) return null;
    const [row] = await run('SELECT * FROM import_books WHERE id = ? AND import_id = ? AND status = ? FOR UPDATE', [rowId, importId, from], db);
    const [shelf] = row ? await run("SELECT shelf_id AS id FROM shelves WHERE user_id = ? AND slug = ? AND shelf_type = 'system'", [userId, row.shelf], db) : [];
    if (!shelf) return null;

    await run(
        'INSERT INTO books (book_id, name, author, image_link, genre, sub_genre, isbn) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE book_id = book_id',
        [book.bookId, book.title, book.author, book.imageLink, book.genre, book.subGenre, book.isbn],
        db
    );
    const [saved] = await run('SELECT shelf_id AS shelfId FROM user_books WHERE user_id = ? AND book_id = ? FOR UPDATE', [userId, book.bookId], db);
    const [review] = await run('SELECT BookReviewID FROM reviews WHERE user_id = ? AND book_id = ? FOR UPDATE', [userId, book.bookId], db);
    const status = saved?.shelfId || review ? 'existing' : 'added';

    if (status === 'added') {
        const day = row.finished_date ?? row.added_date;
        const time = day ? toNoon(day) : new Date();
        await run(
            `INSERT INTO user_books (user_id, book_id, shelf_id, finished_date, created_at, updated_at, is_imported)
             VALUES (?, ?, ?, ?, ?, NULL, TRUE)
             ON DUPLICATE KEY UPDATE shelf_id = VALUES(shelf_id), finished_date = COALESCE(finished_date, VALUES(finished_date)),
                created_at = VALUES(created_at), updated_at = NULL, is_imported = TRUE`,
            [userId, book.bookId, shelf.id, row.finished_date, time],
            db
        );
        if (row.rating !== null) {
            await run(
                'INSERT INTO reviews (book_id, user_id, rating, written_review, created_at, is_imported) VALUES (?, ?, ?, ?, ?, TRUE)',
                [book.bookId, userId, row.rating, row.review ?? '', time],
                db
            );
        }
    }
    await run('UPDATE import_books SET status = ?, book_id = ?, was_removed = ?, review = NULL WHERE id = ?', [status, book.bookId, Boolean(saved) && status === 'added', rowId], db);
    return status;
});

const markMissing = (rowId) => run("UPDATE import_books SET status = 'missing' WHERE id = ? AND status = 'waiting'", [rowId]);

const stopImport = (userId, importId) => withRetries(async (db) => {
    const { affectedRows } = await run("UPDATE imports SET status = 'stopped', is_seen = TRUE, finished_at = CURRENT_TIMESTAMP WHERE import_id = ? AND user_id = ? AND status = 'running'", [importId, userId], db);
    if (affectedRows > 0) await run("DELETE FROM import_books WHERE import_id = ? AND status = 'waiting'", [importId], db);
    return affectedRows > 0;
});

const undoImport = (userId, importId) => withRetries(async (db) => {
    const [current] = await run('SELECT status FROM imports WHERE import_id = ? AND user_id = ? FOR UPDATE', [importId, userId], db);
    if (!current || current.status === 'running') return null;

    await run(
        `DELETE r FROM reviews r
         INNER JOIN import_books ib ON ib.book_id = r.book_id AND ib.import_id = ? AND ib.status = 'added'
         WHERE r.user_id = ? AND r.is_imported = TRUE AND r.updated_at IS NULL`,
        [importId, userId],
        db
    );
    const { affectedRows: hidden } = await run(
        `UPDATE user_books ub
         INNER JOIN import_books ib ON ib.book_id = ub.book_id AND ib.import_id = ? AND ib.status = 'added' AND ib.was_removed = TRUE
         LEFT JOIN reviews r ON r.user_id = ub.user_id AND r.book_id = ub.book_id
         SET ub.shelf_id = NULL
         WHERE ub.user_id = ? AND ub.is_imported = TRUE AND ub.updated_at IS NULL AND r.BookReviewID IS NULL`,
        [importId, userId],
        db
    );
    const { affectedRows: deleted } = await run(
        `DELETE ub FROM user_books ub
         INNER JOIN import_books ib ON ib.book_id = ub.book_id AND ib.import_id = ? AND ib.status = 'added' AND ib.was_removed = FALSE
         LEFT JOIN reviews r ON r.user_id = ub.user_id AND r.book_id = ub.book_id
         WHERE ub.user_id = ? AND ub.is_imported = TRUE AND ub.updated_at IS NULL AND ub.start_date IS NULL AND ub.media_type IS NULL
            AND ub.finished_date <=> ib.finished_date AND r.BookReviewID IS NULL`,
        [importId, userId],
        db
    );
    await run('DELETE FROM imports WHERE import_id = ?', [importId], db);
    return hidden + deleted;
});

const markImportSeen = (userId, importId) => run('UPDATE imports SET is_seen = TRUE WHERE import_id = ? AND user_id = ?', [importId, userId]);

module.exports = { createImport, getImport, addBook, markMissing, stopImport, undoImport, markImportSeen };
