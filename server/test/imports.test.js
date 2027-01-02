const fs = require('fs');
const path = require('path');
const { beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { setUp, query, newClient, createUser, logIn, createBook, getShelf } = require('./helpers');
const { settings, wakeImports, resetPause } = require('../utils/importWorker');
const limits = require('../middleware/rateLimits');
const { toIsbn13, pickVolume } = require('../utils/findBook');

const TYPE = 'application/vnd.bookmatcha.import+json';
let ann;
let ben;
let annId;
let volumes;
let searches;
let failWith;

const addVolume = (id, title, authors, isbn, extra = {}) => {
    volumes.push({ id, volumeInfo: { title, authors, industryIdentifiers: isbn ? [{ type: 'ISBN_13', identifier: isbn }] : [], imageLinks: { thumbnail: `http://img/${id}` }, ...extra } });
};
const google = async (url, { params }) => {
    if (!url.endsWith('/volumes')) {
        const volume = volumes.find(({ id }) => id === url.split('/').pop());
        if (!volume) throw Object.assign(new Error('Missing'), { response: { status: 404 } });
        return { data: volume, headers: {} };
    }
    searches.push(params.q);
    const failure = failWith?.(params.q);
    if (failure) throw Object.assign(new Error('Google failed'), { isAxiosError: true, response: failure === 'offline' ? undefined : { status: failure } });
    const isbn = params.q.match(/^isbn:(\d+)$/)?.[1];
    const title = params.q.match(/^intitle:"([^"]*)"/)?.[1];
    return { data: { items: volumes.filter(({ volumeInfo: info }) => (isbn ? info.industryIdentifiers.some(({ identifier }) => identifier === isbn) : info.title.toLowerCase().includes(title.toLowerCase()))) }, headers: {} };
};

setUp(async () => {
    Object.assign(settings, { gapMs: 0, retryMs: 0 });
    annId = (await createUser('ann')).userId;
    await createUser('ben');
    [ann, ben] = [await logIn('ann'), await logIn('ben')];
});

const resetLimits = () => {
    limits.importLimiter.resetKey(`user:${annId}`);
    for (let i = 1; i <= 10; i++) [limits.writeLimiter, limits.apiLimiter].forEach((limiter) => limiter.resetKey(`10.0.0.${i}`));
};

beforeEach(async () => {
    await wakeImports();
    resetPause();
    settings.dailyLookups = 600;
    axios.get = google;
    [volumes, searches, failWith] = [[], [], null];
    for (const table of ['imports', 'import_lookups', 'friendships', 'reviews', 'user_books', 'books']) await query(`DELETE FROM ${table}`);
    resetLimits();
});

const book = (title, changes = {}) => ({ title, author: 'Ann Author', shelf: 'read', isbn: null, rating: null, review: null, finishedDate: null, addedDate: null, ...changes });
const post = (client, books) => client.post('/api/imports').set('Content-Type', TYPE).send(JSON.stringify({ books }));
const getCurrent = async (client = ann) => (await client.get('/api/imports/current').expect(200)).body;
const finish = async (client = ann) => {
    for (let i = 0; i < 400; i++) {
        const current = await getCurrent(client);
        if (current.status !== 'running') return current;
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('The import did not finish');
};
const importBooks = async (books, client = ann) => {
    await post(client, books).expect(201);
    return finish(client);
};
const getBooks = async (client = ann) => (await client.get('/api/user-books').expect(200)).body.map((row) => [row.book_id, row.shelfSlug, row.rating && Number(row.rating), row.finished_date]);

test('books land on the right shelves with ratings, reviews and dates', async () => {
    addVolume('dune', 'Dune', ['Frank Herbert'], '9780441172719');
    addVolume('emma', 'Emma', ['Jane Austen'], '9780141439587');
    addVolume('circe', 'Circe', ['Madeline Miller'], '9780316556347');
    addVolume('ulysses', 'Ulysses', ['James Joyce'], '9780679722762');
    const result = await importBooks([
        book('Dune (Dune, #1)', { author: 'Frank Herbert', isbn: '0441172717', rating: 4.5, review: 'Great <worms>', finishedDate: '2020-02-03', addedDate: '2019-01-01' }),
        book('Emma', { author: 'Jane Austen', isbn: '9780141439587', shelf: 'reading' }),
        book('Circe', { author: 'Madeline Miller', shelf: 'want_to_read', addedDate: '2021-05-06' }),
        book('Ulysses', { author: 'James Joyce', shelf: 'dnf' }),
    ]);
    assert.deepEqual({ ...result, id: 0 }, { id: 0, status: 'done', isSeen: false, total: 4, processed: 4, added: 4, existing: 0, now: null, missing: [] });
    assert.deepEqual((await getBooks()).sort(), [['circe', 'want_to_read', null, null], ['dune', 'read', 4.5, '2020-02-03'], ['emma', 'reading', null, null], ['ulysses', 'dnf', null, null]]);

    const [review] = await query('SELECT written_review, rating, created_at, updated_at FROM reviews');
    assert.deepEqual([review.written_review, review.rating, review.updated_at], ['Great <worms>', '4.5', null]);
    const [saved] = await query("SELECT name, image_link, isbn FROM books WHERE book_id = 'dune'");
    assert.deepEqual({ ...saved }, { name: 'Dune', image_link: 'https://img/dune', isbn: '9780441172719' });
    assert.equal((await query('SELECT * FROM import_books WHERE review IS NOT NULL')).length, 0);
});

test('books already on bookmatcha are found without asking Google', async () => {
    await query("INSERT INTO books (book_id, name, author, isbn) VALUES ('one', 'The One', 'Ann Author', '9780441172719'), ('two', 'Two', 'Bea Writer', NULL)");
    const result = await importBooks([book('Different title', { isbn: '0441172717' }), book('Two (Numbers, #2)', { author: 'Bea Writer' })]);
    assert.equal(result.added, 2);
    assert.deepEqual(searches, []);
    assert.deepEqual((await getBooks()).map(([id]) => id).sort(), ['one', 'two']);
});

test('books you already have never change, in any edition', async () => {
    for (const id of ['same', 'other', 'rated', 'gone']) await createBook(id);
    const shelf = await getShelf(ann, 'reading');
    for (const bookId of ['same', 'other', 'gone']) await ann.post('/api/user-books').send({ bookId, shelfId: shelf.shelf_id, startDate: '2026-01-01' }).expect(200);
    await ann.delete('/api/user-books/gone').expect(200);
    await ann.post('/api/reviews').send({ bookId: 'rated', rating: 2, writtenReview: 'Mine' }).expect(201);
    await query("UPDATE books SET isbn = '9780441172719' WHERE book_id = 'other'");
    const before = await getBooks();

    const result = await importBooks([
        book('Title same', { rating: 5, finishedDate: '2020-01-01' }), book('Same book, new name', { isbn: '9780441172719', rating: 5 }),
        book('Title rated', { rating: 5, review: 'Imported' }), book('Title gone', { finishedDate: '2020-01-01' }),
    ]);
    assert.deepEqual([result.added, result.existing], [1, 3]);
    assert.deepEqual((await getBooks()).filter(([id]) => id !== 'gone').sort(), before.sort());
    assert.deepEqual((await getBooks()).find(([id]) => id === 'gone'), ['gone', 'read', null, '2020-01-01']);
});

test('the same book twice in a file is added once, but volumes of a series are all added', async () => {
    addVolume('saga1', 'Saga', ['Brian Vaughan'], '9781607066019');
    addVolume('saga2', 'Saga', ['Brian Vaughan'], '9781607066927');
    addVolume('dune', 'Dune', ['Frank Herbert'], '9780441172719');
    const result = await importBooks([
        book('Saga, Volume 1', { author: 'Brian Vaughan', isbn: '9781607066019' }), book('Saga, Volume 2', { author: 'Brian Vaughan', isbn: '9781607066927' }),
        book('Dune', { author: 'Frank Herbert', rating: 4 }), book('Dune (Dune, #1)', { author: 'Frank Herbert', isbn: '9780441172719', rating: 5 }),
    ]);
    assert.deepEqual([result.added, result.existing], [3, 1]);
    assert.equal((await query('SELECT rating FROM reviews'))[0].rating, '4.0');
});

test('only a book with the same title and author counts as a match', () => {
    const volume = (id, title, author, extra) => ({ id, volumeInfo: { title, authors: author && [author], ...extra } });
    const pick = (volumes_, title, author) => pickVolume(volumes_, { title, author })?.id;
    assert.equal(pick([volume('a', 'Summary of Dune', 'Quick Reads'), volume('b', 'Dune', 'Quick Reads'), volume('c', 'Dune', 'Frank Herbert')], 'Dune (Dune, #1)', 'Frank Herbert'), 'c');
    assert.equal(pick([volume('a', 'Emma', 'J. Austen')], 'Emma', 'Jane Austen'), 'a');
    assert.equal(pick([volume('a', 'Sapiens', 'Yuval Noah Harari', { subtitle: 'A Brief History' })], 'Sapiens: A Brief History', 'Yuval Noah Harari'), 'a');
    assert.equal(pick([volume('a', 'Dune Messiah', 'Frank Herbert'), volume('b', 'Dune')], 'Dune', 'Frank Herbert'), undefined);
    assert.equal(pick([volume('a', 'Dune', 'Frank Herbert'), volume('b', 'Dune', 'Frank Herbert', { imageLinks: {} })], 'Dune', 'Frank Herbert'), 'b');
    assert.equal(toIsbn13('0441172717'), '9780441172719');
    assert.equal(toIsbn13('080442957X'), '9780804429573');
});

test('a book that was not found can be chosen by hand, keeping its shelf, rating, review and dates', async () => {
    addVolume('right', 'Tales of the Ferry', ['Many People'], null);
    const result = await importBooks([book('Night Ferry Tales', { rating: 3, review: 'Odd', finishedDate: '2022-03-04' })]);
    assert.deepEqual(result.missing.map(({ title, author }) => [title, author]), [['Night Ferry Tales', 'Ann Author']]);
    const url = `/api/imports/${result.id}/books/${result.missing[0].id}`;
    await ben.post(url).send({ bookId: 'right' }).expect(404);
    await ann.post(url).send({ bookId: 'nothere' }).expect(404);
    await ann.post(url).send({ bookId: '../x' }).expect(400);
    assert.deepEqual((await ann.post(url).send({ bookId: 'right' }).expect(200)).body, { status: 'added', title: 'Tales of the Ferry' });
    await ann.post(url).send({ bookId: 'right' }).expect(404);
    assert.deepEqual(await getBooks(), [['right', 'read', 3, '2022-03-04']]);
    assert.equal((await query('SELECT written_review FROM reviews'))[0].written_review, 'Odd');
    assert.deepEqual([(await getCurrent()).added, (await getCurrent()).missing], [1, []]);
});

test('imported books stay out of friends’ feeds until something new happens', async () => {
    for (const id of ['one', 'two']) await createBook(id);
    await ben.post('/api/friends/requests').send({ username: 'ann' }).expect(201);
    await ann.put('/api/friends/requests/ben').expect(200);
    await importBooks([book('Title one', { rating: 5, review: 'Old' }), book('Title two', { shelf: 'reading' })]);
    const getFeed = async () => (await ben.get('/api/friends/feed').expect(200)).body;
    assert.deepEqual(await getFeed(), { entries: [], next: null });
    assert.equal((await ben.get('/api/friends/list').expect(200)).body.friends[0].reading.title, 'Title two');
    assert.equal((await ben.get('/api/readers/ann/books').expect(200)).body.length, 2);

    await ann.put('/api/reviews').send({ bookId: 'one', rating: 4, writtenReview: 'New' }).expect(200);
    const { shelf_id: shelfId } = await getShelf(ann, 'read');
    await ann.post('/api/user-books').send({ bookId: 'two', shelfId }).expect(200);
    assert.deepEqual((await getFeed()).entries.map(({ type, books: [{ bookId }] }) => `${type} ${bookId}`).sort(), ['read two', 'reviewed one']);
});

test('undo removes what was imported, and keeps everything else', async () => {
    for (const id of ['plain', 'edited', 'moved', 'reviewed', 'mine', 'gone']) await createBook(id);
    const [reading, want] = [await getShelf(ann, 'reading'), await getShelf(ann, 'want_to_read')];
    await ann.post('/api/user-books').send({ bookId: 'mine', shelfId: reading.shelf_id }).expect(200);
    await ann.post('/api/user-books').send({ bookId: 'gone', shelfId: reading.shelf_id }).expect(200);
    await ann.delete('/api/user-books/gone').expect(200);
    const { id } = await importBooks(['plain', 'edited', 'moved', 'reviewed', 'mine', 'gone'].map((name) => book(`Title ${name}`, { rating: ['plain', 'edited'].includes(name) ? 4 : null })));

    await ann.put('/api/reviews').send({ bookId: 'edited', rating: 1 }).expect(200);
    await ann.post('/api/user-books').send({ bookId: 'moved', shelfId: want.shelf_id }).expect(200);
    await ann.post('/api/reviews').send({ bookId: 'reviewed', rating: 2 }).expect(201);

    await ben.post(`/api/imports/${id}/undo`).expect(404);
    assert.deepEqual((await ann.post(`/api/imports/${id}/undo`).expect(200)).body, { removed: 2 });
    assert.deepEqual((await getBooks()).map(([bookId, shelf]) => [bookId, shelf]).sort(), [['edited', 'read'], ['mine', 'reading'], ['moved', 'want_to_read'], ['reviewed', 'read']]);
    assert.deepEqual((await query('SELECT book_id FROM reviews ORDER BY book_id')).map((row) => row.book_id), ['edited', 'reviewed']);
    assert.equal(await getCurrent(), null);
    await ann.post(`/api/imports/${id}/undo`).expect(404);
});

test('stopping keeps what was added and drops the rest', async () => {
    let release;
    const waiting = new Promise((resolve) => { release = resolve; });
    addVolume('one', 'One', ['Ann Author']);
    addVolume('two', 'Two', ['Ann Author']);
    axios.get = async (url, options) => {
        if (options.params.q?.includes('"Two"')) await waiting;
        return google(url, options);
    };
    const { body } = await post(ann, [book('One'), book('Two'), book('Three')]).expect(201);
    assert.deepEqual([body.status, body.total], ['running', 3]);
    await post(ann, [book('One')]).expect(409);
    let current = body;
    while (current.processed < 1) current = await getCurrent();
    assert.deepEqual([current.added, current.now], [1, 'Two']);
    await ann.post(`/api/imports/${body.id}/undo`).expect(404);
    await ben.post(`/api/imports/${body.id}/stop`).expect(200);
    assert.equal((await getCurrent()).status, 'running');
    current = (await ann.post(`/api/imports/${body.id}/stop`).expect(200)).body;
    assert.deepEqual([current.status, current.total, current.added, current.isSeen], ['stopped', 1, 1, true]);
    release();
    await wakeImports();
    assert.deepEqual((await getBooks()).map(([id]) => id), ['one']);
});

test('at the daily limit the import waits, then carries on where it was', async () => {
    settings.dailyLookups = 1;
    addVolume('one', 'One', ['Ann Author']);
    addVolume('two', 'Two', ['Ann Author']);
    await post(ann, [book('One'), book('Two')]).expect(201);
    await wakeImports();
    const paused = await getCurrent();
    assert.deepEqual([paused.status, paused.processed, searches.length], ['paused', 1, 1]);
    settings.dailyLookups = 600;
    resetPause();
    assert.equal((await finish()).added, 2);
});

for (const status of [429, 403]) {
    test(`when Google says ${status}, no book is given up on`, async () => {
        addVolume('one', 'One', ['Ann Author']);
        failWith = () => status;
        await post(ann, [book('One')]).expect(201);
        await wakeImports();
        assert.deepEqual([(await getCurrent()).processed, searches.length], [0, 1]);
        failWith = null;
        resetPause();
        assert.equal((await finish()).added, 1);
    });
}

test('short problems with Google are retried, and an outage pauses the import', async () => {
    addVolume('one', 'One', ['Ann Author']);
    let failures = 2;
    failWith = () => (failures-- > 0 ? 503 : null);
    assert.equal((await importBooks([book('One')])).added, 1);

    failWith = () => 'offline';
    await post(ann, [book('Two'), book('Three')]).expect(201);
    await wakeImports();
    const current = await getCurrent();
    assert.deepEqual([current.status, current.processed], ['paused', 0]);
});

test('one book Google cannot handle does not hold up the others', async () => {
    addVolume('one', 'One', ['Ann Author']);
    addVolume('three', 'Three', ['Ann Author']);
    failWith = (q) => (q.includes('"Two"') ? 503 : null);
    const result = await importBooks([book('One'), book('Two'), book('Three')]);
    assert.deepEqual([result.added, result.missing.map(({ title }) => title)], [2, ['Two']]);
});

test('a book that cannot be saved is skipped instead of blocking everyone', async () => {
    addVolume('x'.repeat(60), 'One', ['Ann Author']);
    addVolume('two', 'Two', ['Ann Author']);
    await post(ann, [book('One'), book('Two')]).expect(201);
    for (let i = 0; i < 3; i++) {
        await wakeImports();
        resetPause();
    }
    const result = await finish();
    assert.deepEqual([result.added, result.missing.map(({ title }) => title)], [1, ['One']]);
});

test('two people can import at the same time without seeing each other’s books', async () => {
    addVolume('one', 'One', ['Ann Author']);
    addVolume('two', 'Two', ['Ann Author']);
    await Promise.all([post(ann, [book('One')]).expect(201), post(ben, [book('Two')]).expect(201)]);
    await Promise.all([finish(ann), finish(ben)]);
    assert.deepEqual([(await getBooks(ann)).map(([id]) => id), (await getBooks(ben)).map(([id]) => id)], [['one'], ['two']]);
});

test('pressing Import twice starts one import', async () => {
    await createBook('one');
    const replies = await Promise.all([post(ann, [book('Title one')]), post(ann, [book('Title one')])]);
    assert.ok(replies.every(({ status }) => [201, 409].includes(status)));
    await finish();
    assert.equal((await query('SELECT * FROM imports')).length, 1);
    assert.equal((await getBooks()).length, 1);
});

test('strange lists, visitors and other websites are refused', async () => {
    const invalid = [
        [], 'x', [null], [book('')], [book('x'.repeat(256))], [book('A', { shelf: 'custom' })], [book('A', { rating: 6 })], [book('A', { review: 'No rating' })],
        [book('A', { rating: 4, review: 'x'.repeat(2001) })], [book('A', { finishedDate: '2020-13-01' })], [book('A', { finishedDate: '2020-01-01', shelf: 'reading' })],
        [book('A', { isbn: "1' OR 1=1" })], [book('A', { author: 5 })], [book('A', { addedDate: '0001-01-01' })],
    ];
    for (const books of invalid.slice(0, 9)) await post(ann, books).expect(400);
    resetLimits();
    for (const books of invalid.slice(9)) await post(ann, books).expect(400);
    assert.deepEqual(await query('SELECT * FROM imports'), []);
    await post(newClient(), [book('A')]).expect(401);
    await newClient().get('/api/imports/current').expect(401);
    await post(ann, [book('A')]).set('Origin', 'https://evil.example').expect(403);
    await ann.post('/api/imports/abc/stop').expect(404);
});

test('a big library is accepted, but not one that is too big', async () => {
    await query("INSERT INTO books (book_id, name, author) VALUES ('b', 'Book 0', 'Ann Author')");
    settings.dailyLookups = 0;
    const review = 'é'.repeat(300);
    const { body } = await post(ann, Array.from({ length: 5000 }, (_, i) => book(`Book ${i}`, { rating: 5, review }))).expect(201);
    assert.equal(body.total, 5000);
    await wakeImports();
    assert.equal((await getCurrent()).added, 1);
    await ann.post(`/api/imports/${body.id}/stop`).expect(200);
    await post(ann, Array.from({ length: 5001 }, () => book('A'))).expect(400);
});

test('a finished import is announced until it has been seen', async () => {
    await createBook('one');
    const { id, isSeen } = await importBooks([book('Title one')]);
    assert.equal(isSeen, false);
    await ben.post(`/api/imports/${id}/seen`).expect(204);
    assert.equal((await getCurrent()).isSeen, false);
    await ann.post(`/api/imports/${id}/seen`).expect(204);
    assert.equal((await getCurrent()).isSeen, true);
});

test('the one-time script brings an older database up to date', async () => {
    const script = path.join(__dirname, '../SQL Scripts/AddImports.sql');
    if (!fs.existsSync(script)) return;
    const getLayout = async () => {
        const layout = {};
        for (const table of ['imports', 'import_books', 'import_lookups', 'reviews', 'user_books']) {
            layout[table] = (await query(`SHOW COLUMNS FROM ${table}`)).map(({ Field, Type, Null, Key, Default }) => [Field, Type, Null, Key, Default].join(' ')).sort();
        }
        return layout;
    };
    const expected = await getLayout();
    await query('DROP TABLE import_books; DROP TABLE imports; DROP TABLE import_lookups; ALTER TABLE reviews DROP COLUMN is_imported; ALTER TABLE user_books DROP COLUMN is_imported;');
    await query(fs.readFileSync(script, 'utf8').replace(/^USE .*;$/m, ''));
    assert.deepEqual(await getLayout(), expected);
});
