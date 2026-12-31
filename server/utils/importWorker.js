const { run } = require('./friends');
const { findOnGoogle, createSavedBooks } = require('./findBook');
const { addBook, markMissing } = require('./imports');
const { getEditionKeys } = require('./relatedBooks');
const { logInfo, logError } = require('./log');

const MINUTE = 60 * 1000;
const settings = { dailyLookups: 600, gapMs: 700, retryMs: 5000 };
const MAX_ATTEMPTS = 3;
const MAX_FAILURES = 3;
const OUTAGE_PAUSE_MS = 10 * MINUTE;
const SHOW_PAUSE_AFTER_MS = 2 * MINUTE;

const SAVED_BOOKS_QUERY = `
    SELECT b.book_id AS bookId, b.name AS title, b.author, b.image_link AS imageLink, b.genre, b.sub_genre AS subGenre, b.isbn
    FROM books b
    LEFT JOIN (SELECT book_id, COUNT(*) AS total FROM reviews GROUP BY book_id) r ON r.book_id = b.book_id
    ORDER BY COALESCE(r.total, 0) DESC, b.book_id
`;

const NEXT_QUERY = `
    SELECT ib.id AS rowId, ib.import_id AS importId, i.user_id AS userId, ib.title, ib.author, ib.isbn
    FROM (
        SELECT w.import_id, MIN(w.id) AS id
        FROM import_books w
        INNER JOIN imports r ON r.import_id = w.import_id AND r.status = 'running'
        WHERE w.status = 'waiting'
        GROUP BY w.import_id
    ) next
    INNER JOIN import_books ib ON ib.id = next.id
    INNER JOIN imports i ON i.import_id = ib.import_id
    ORDER BY ib.import_id
`;

const FINISH_QUERY = `
    UPDATE imports i
    LEFT JOIN import_books ib ON ib.import_id = i.import_id AND ib.status = 'waiting'
    SET i.status = 'done', i.finished_at = CURRENT_TIMESTAMP
    WHERE i.status = 'running' AND ib.id IS NULL
`;

class LookupLimitError extends Error {}

let working = null;
let isWakeRequested = false;
let pausedUntil = 0;
let limitHits = 0;
let timer = null;
const failedRows = new Map();

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

const getDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

const countLookup = async () => {
    const day = getDay();
    const [today] = await run('SELECT lookups FROM import_lookups WHERE day = ?', [day]);
    if ((today?.lookups ?? 0) >= settings.dailyLookups) throw new LookupLimitError('Daily limit reached');
    await run('INSERT INTO import_lookups (day, lookups) VALUES (?, 1) ON DUPLICATE KEY UPDATE lookups = lookups + 1', [day]);
    await sleep(settings.gapMs);
};

const pause = (ms) => {
    pausedUntil = Date.now() + ms;
    clearTimeout(timer);
    timer = setTimeout(wakeImports, ms);
    timer.unref();
};

const isLimited = (error) => error instanceof LookupLimitError || [403, 429].includes(error.response?.status);

const findWithRetries = async (row) => {
    for (let attempt = 1; ; attempt++) {
        try {
            return { book: await findOnGoogle(row, countLookup) };
        } catch (error) {
            if (isLimited(error) || !(error.isAxiosError || error.response || error.request)) throw error;
            if (attempt === MAX_ATTEMPTS) return { book: null, hasFailed: true };
            await sleep(settings.retryMs * attempt);
        }
    }
};

const loadLibrary = async (userId) => {
    const books = await run(
        `SELECT b.name AS title, b.author FROM books b
         WHERE b.book_id IN (SELECT book_id FROM user_books WHERE user_id = ? AND shelf_id IS NOT NULL UNION SELECT book_id FROM reviews WHERE user_id = ?)`,
        [userId, userId]
    );
    return new Set(books.flatMap(getEditionKeys));
};

const markExisting = (rowId) => run("UPDATE import_books SET status = 'existing', review = NULL WHERE id = ? AND status = 'waiting'", [rowId]);

const saveBook = async (row, book) => {
    try {
        return await addBook({ ...row, book, from: 'waiting' });
    } catch (error) {
        const failures = (failedRows.get(row.rowId) ?? 0) + 1;
        failedRows.set(row.rowId, failures);
        if (failures < MAX_FAILURES) throw error;
        logError('imports.book_skipped', { code: error.code });
        return null;
    }
};

const work = async () => {
    const libraries = new Map();
    let findSaved = null;
    let hasGoogleWorked = false;

    while (pausedUntil <= Date.now()) {
        const rows = await run(NEXT_QUERY);
        if (rows.length === 0) {
            await run(FINISH_QUERY);
            failedRows.clear();
            return;
        }
        findSaved ??= createSavedBooks(await run(SAVED_BOOKS_QUERY));

        for (const row of rows) {
            if (!libraries.has(row.importId)) libraries.set(row.importId, await loadLibrary(row.userId));
            const library = libraries.get(row.importId);
            const keys = getEditionKeys(row);
            if (keys.some((key) => library.has(key))) {
                await markExisting(row.rowId);
                continue;
            }

            const saved = findSaved(row);
            const { book, hasFailed } = saved ? { book: saved } : await findWithRetries(row);
            if (hasFailed) {
                const failures = (failedRows.get(row.rowId) ?? 0) + 1;
                failedRows.set(row.rowId, failures);
                if (!hasGoogleWorked && failures < MAX_FAILURES) {
                    pause(OUTAGE_PAUSE_MS);
                    return;
                }
                hasGoogleWorked = false;
            } else if (!saved) {
                hasGoogleWorked = true;
                limitHits = 0;
            }

            const status = book && await saveBook(row, book);
            if (status) keys.forEach((key) => library.add(key));
            else await markMissing(row.rowId);
        }
        await run(FINISH_QUERY);
    }
};

const runWorker = async () => {
    try {
        do {
            isWakeRequested = false;
            await work();
        } while (isWakeRequested);
    } catch (error) {
        if (isLimited(error)) {
            const minutes = error instanceof LookupLimitError ? 60 : Math.min(60, 2 ** limitHits);
            limitHits += 1;
            logInfo('imports.paused', { minutes });
            pause(minutes * MINUTE);
        } else {
            logError('imports.failed', { code: error.code, message: error.message });
            pause(MINUTE);
        }
    } finally {
        working = null;
    }
};

const wakeImports = () => {
    isWakeRequested = true;
    if (!working && pausedUntil <= Date.now()) working = runWorker();
    return working;
};

const isImportPaused = () => pausedUntil - Date.now() > SHOW_PAUSE_AFTER_MS;

const resetPause = () => {
    clearTimeout(timer);
    pausedUntil = 0;
    limitHits = 0;
};

module.exports = { settings, wakeImports, isImportPaused, resetPause };
