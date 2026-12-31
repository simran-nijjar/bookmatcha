const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { setUp, query, newClient, createUser, logIn, createBook, getShelf } = require('./helpers');

let reader;

setUp(async () => {
    await createUser('reader');
    reader = await logIn('reader');
});

const waitForShelf = async (bookId) => {
    for (let i = 0; i < 50; i++) {
        const { body } = await reader.get(`/api/user-books/${bookId}`).expect(200);
        if (body) return body;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return null;
};

test('book details come from Google, not from the visitor', async () => {
    await reader.post('/api/books/insertbook').send({ bookId: 'real', title: 'Fake', author: 'Fake' }).expect(201);
    await reader.post('/api/books/insertbook').send({ bookId: 'real' }).expect(200);
    await reader.post('/api/books/insertbook').send({ bookId: '../bad' }).expect(400);

    const books = await query('SELECT name, author, isbn FROM books');
    assert.deepEqual(books.map((book) => ({ ...book })), [{ name: 'Title real', author: 'Ann Author', isbn: '9780000000001' }]);
});

test('a review is saved as typed and puts the book on the Read shelf', async () => {
    await createBook('reviewed');
    const text = 'I <3 this & "that" <b>é😀</b>';
    await reader.post('/api/reviews').send({ bookId: 'reviewed', rating: 4.5, writtenReview: text }).expect(201);

    const [review] = (await newClient().get('/api/reviews?bookId=reviewed').expect(200)).body;
    assert.deepEqual([review.written_review, review.rating], [text, '4.5']);
    assert.equal((await waitForShelf('reviewed')).shelfSlug, 'read');
});

test('ratings and review length are checked when adding and editing', async () => {
    await createBook('checked');
    const tooLong = 'x'.repeat(2001);
    for (const rating of [undefined, 0, 0.3, 5.5, 'abc', [5]]) {
        await reader.post('/api/reviews').send({ bookId: 'checked', rating }).expect(400);
    }
    await reader.post('/api/reviews').send({ bookId: 'checked', rating: 5, writtenReview: tooLong }).expect(400);
    await reader.post('/api/reviews').send({ bookId: 'checked', rating: 0.5 }).expect(201);
    await reader.put('/api/reviews').send({ bookId: 'checked', rating: 6 }).expect(400);
    await reader.put('/api/reviews').send({ bookId: 'checked', rating: 5, writtenReview: tooLong }).expect(400);
    await reader.put('/api/reviews').send({ bookId: 'checked', rating: 5 }).expect(200);
});

test('a book can be shelved with dates, moved and removed', async () => {
    await createBook('shelved');
    const read = await getShelf(reader, 'read');
    const wantToRead = await getShelf(reader, 'want_to_read');

    await reader.post('/api/user-books').send({ bookId: 'shelved', shelfId: read.shelf_id, startDate: '2026-03-08', finishedDate: '2026-12-31' }).expect(200);
    const { body: saved } = await reader.get('/api/user-books/shelved').expect(200);
    assert.deepEqual([saved.start_date, saved.finished_date], ['2026-03-08', '2026-12-31']);

    await reader.post('/api/user-books').send({ bookId: 'shelved', shelfId: wantToRead.shelf_id }).expect(200);
    const { body: moved } = await reader.get('/api/user-books/shelved').expect(200);
    assert.deepEqual([moved.shelfSlug, moved.start_date], ['want_to_read', null]);

    await reader.delete('/api/user-books/shelved').expect(200);
    assert.equal((await reader.get('/api/user-books/shelved').expect(200)).body.shelfSlug, null);
});

test('removing a book from its shelf keeps its dates, format, rating and review', async () => {
    await createBook('removed');
    const [read, reading] = [await getShelf(reader, 'read'), await getShelf(reader, 'reading')];
    const details = { mediaType: 'ebook', startDate: '2026-02-01', finishedDate: '2026-02-20' };
    await reader.post('/api/user-books').send({ bookId: 'removed', shelfId: read.shelf_id, ...details }).expect(200);
    await reader.post('/api/reviews').send({ bookId: 'removed', rating: 4, writtenReview: 'Keep me' }).expect(201);
    await query("UPDATE user_books SET created_at = '2020-01-01' WHERE book_id = 'removed'");

    await reader.delete('/api/user-books/removed').expect(200);
    const getEntry = async () => (await reader.get('/api/user-books/removed').expect(200)).body;
    const removed = await getEntry();
    assert.deepEqual([removed.shelfSlug, removed.media_type, removed.start_date, removed.finished_date], [null, 'ebook', '2026-02-01', '2026-02-20']);
    const [review] = (await reader.get('/api/reviews/books/user?bookId=removed').expect(200)).body;
    assert.deepEqual([review.rating, review.written_review], ['4.0', 'Keep me']);
    assert.ok(!(await reader.get('/api/user-books').expect(200)).body.some(({ book_id: bookId }) => bookId === 'removed'));
    assert.equal((await getShelf(reader, 'read')).book_count, read.book_count);

    await reader.post('/api/user-books').send({ bookId: 'removed', shelfId: reading.shelf_id, ...details }).expect(200);
    const returned = await getEntry();
    assert.deepEqual([returned.shelfSlug, returned.finished_date], ['reading', '2026-02-20']);
    assert.ok(new Date(returned.created_at).getFullYear() > 2020);
});

test('rating a book adds it to Read only when it is not on a shelf', async () => {
    await createBook('moved');
    const reading = await getShelf(reader, 'reading');
    const getEntry = async () => (await reader.get('/api/user-books/moved').expect(200)).body;

    await reader.post('/api/user-books').send({ bookId: 'moved', shelfId: reading.shelf_id, startDate: '2026-02-01' }).expect(200);
    await reader.post('/api/reviews').send({ bookId: 'moved', rating: 3 }).expect(201);
    assert.equal((await getEntry()).shelfSlug, 'reading');

    await reader.delete('/api/user-books/moved').expect(200);
    await reader.put('/api/reviews').send({ bookId: 'moved', rating: 4 }).expect(200);
    const entry = await getEntry();
    assert.deepEqual([entry.shelfSlug, entry.start_date], ['read', '2026-02-01']);
});

test('a finish date before the start date is refused, without blocking hidden or older dates', async () => {
    await createBook('dated');
    const [read, reading] = [await getShelf(reader, 'read'), await getShelf(reader, 'reading')];
    const save = (shelf, startDate, finishedDate, mediaType) => reader.post('/api/user-books').send({ bookId: 'dated', shelfId: shelf.shelf_id, startDate, finishedDate, mediaType });

    await save(read, '2026-02-02', '2026-02-01').expect(400);
    for (const day of ['2026-02-30', 'soon', '26-1-1', 5, ['2026-01-01']]) await save(read, day, null).expect(400);
    await save(read, '2026-02-01', '2026-02-01').expect(200);
    await save(await getShelf(reader, 'dnf'), '2026-05-01', '2026-02-01').expect(200);
    await save(reading, '2026-06-01', '2026-02-01').expect(200);
    await save(read, '2026-06-01', '2026-02-01', 'print').expect(200);
    await save(read, '2026-06-02', '2026-02-01').expect(400);
    await save(read, '2026-06-01', '2026-06-09').expect(200);
});

test('built-in shelves cannot be deleted', async () => {
    const shelf = await getShelf(reader, 'read');
    await reader.delete(`/api/shelves/${shelf.shelf_id}`).expect(403);
});

test('deleting a custom shelf moves its books to the shelf that fits', async () => {
    await reader.post('/api/shelves').send({ shelfName: 'Holiday' }).expect(201);
    const { shelf_id: shelfId } = await getShelf(reader, 'holiday');
    const books = [
        ['unread', {}, 'want_to_read'],
        ['started', { startDate: '2026-03-08' }, 'reading'],
        ['finished', { startDate: '2026-03-08', finishedDate: '2026-03-20', mediaType: 'ebook' }, 'read'],
        ['rated', {}, 'read'],
    ];
    for (const [bookId, details] of books) {
        await createBook(bookId);
        await reader.post('/api/user-books').send({ bookId, shelfId, ...details }).expect(200);
    }
    await query("INSERT INTO reviews (book_id, user_id, rating) SELECT 'rated', user_id, 4 FROM users WHERE user_name = 'reader'");

    await reader.delete(`/api/shelves/${shelfId}`).expect(200);

    assert.equal(await getShelf(reader, 'holiday'), undefined);
    for (const [bookId, details, shelfSlug] of books) {
        const { body } = await reader.get(`/api/user-books/${bookId}`).expect(200);
        assert.deepEqual(
            [body?.shelfSlug, body?.start_date, body?.finished_date, body?.media_type],
            [shelfSlug, details.startDate ?? null, details.finishedDate ?? null, details.mediaType ?? null]
        );
    }
});

test('a shelf is kept if its books cannot be moved', async (t) => {
    t.mock.method(console, 'error', () => {});
    await createUser('unlucky');
    const unlucky = await logIn('unlucky');
    await createBook('stuck');
    await unlucky.post('/api/shelves').send({ shelfName: 'Holiday' }).expect(201);
    const { shelf_id: shelfId } = await getShelf(unlucky, 'holiday');
    await unlucky.post('/api/user-books').send({ bookId: 'stuck', shelfId }).expect(200);
    await query("DELETE FROM shelves WHERE slug = 'want_to_read' AND user_id = (SELECT user_id FROM users WHERE user_name = 'unlucky')");

    await unlucky.delete(`/api/shelves/${shelfId}`).expect(500);
    assert.equal((await unlucky.get('/api/user-books/stuck').expect(200)).body.shelfSlug, 'holiday');
});

test('a shelf cannot be deleted by someone else', async () => {
    await createUser('stranger');
    const stranger = await logIn('stranger');
    await reader.post('/api/shelves').send({ shelfName: 'Mine' }).expect(201);
    const { shelf_id: shelfId } = await getShelf(reader, 'mine');
    await stranger.delete(`/api/shelves/${shelfId}`);
    assert.ok(await getShelf(reader, 'mine'));
});

test('book search checks its input', async () => {
    const visitor = newClient();
    const { body } = await visitor.get('/api/google-books/search?query=dune').expect(200);
    assert.deepEqual([body.items.length, body.hasMore], [1, false]);
    for (const search of ['', 'query=a&startIndex=-1', 'query=a&startIndex=1.5', `query=${'a'.repeat(201)}`]) {
        await visitor.get(`/api/google-books/search?${search}`).expect(400);
    }
});

test('when Google fails, search uses saved books, then Open Library, without repeats', async () => {
    const visitor = newClient();
    const original = axios.get;
    let docs = [
        { key: '/works/OL1W', title: 'Zeta 100%', author_name: ['Ann Author'] },
        { key: '/works/OL2W', title: 'Zeta Two', author_name: ['Bo Li'], cover_i: 7, editions: { docs: [{ title: 'Zeta Two', isbn: ['9780441172719'] }] } },
        { key: '/authors/OL3A', title: 'Not a book' },
    ];
    axios.get = async (url, { params }) => {
        if (!url.includes('openlibrary')) throw Object.assign(new Error('Limit'), { response: { status: 429 } });
        if (!docs) throw new Error('Offline');
        return { data: { docs: params.q.startsWith('key:') ? docs.filter(({ key }) => params.q === `key:${key}`) : docs } };
    };
    const search = (query, status = 200) => visitor.get('/api/google-books/search').query({ query }).expect(status);
    try {
        await query("INSERT INTO books (book_id, name, author) VALUES ('zeta', 'Zeta 100%', 'Ann Author')");
        const { body } = await search('zeta');
        assert.deepEqual([body.items.map(({ id }) => id), body.isBackup, body.hasMore], [['zeta', 'OL2W'], true, false]);
        assert.equal(body.items[1].volumeInfo.imageLinks.thumbnail, 'https://covers.openlibrary.org/b/id/7-L.jpg');

        const page = (await visitor.get('/api/pages/books/OL2W').expect(200)).body;
        assert.deepEqual([page.book.title, page.book.authors, page.book.isbn], ['Zeta Two', ['Bo Li'], '9780441172719']);
        await visitor.get('/api/pages/books/OL9W').expect(404);
        await reader.post('/api/books/insertbook').send({ bookId: 'OL2W' }).expect(201);

        docs = null;
        assert.deepEqual((await search('0%')).body.items.map(({ id }) => id), ['zeta']);
        await search('a_b', 503);
        await visitor.get('/api/pages/books/OL9W').expect(503);
    } finally {
        axios.get = original;
        await query("DELETE FROM books WHERE book_id IN ('zeta', 'OL2W')");
    }
});

test('Google replies are only reused for as long as Google allows', async () => {
    const visitor = newClient();
    const original = axios.get;
    let calls = 0;
    const count = async (headers, send) => {
        calls = 0;
        axios.get = async (url) => {
            calls += 1;
            await new Promise((resolve) => setTimeout(resolve, 20));
            return { data: { id: url.split('/').pop(), volumeInfo: {} }, headers };
        };
        await send();
        return calls;
    };
    const twice = (id) => async () => {
        for (let i = 0; i < 2; i++) await visitor.get(`/api/google-books/books/${id}`).expect(200);
    };
    try {
        assert.equal(await count({ 'cache-control': 'private, max-age=60' }, twice('kept')), 1);
        assert.equal(await count({ 'cache-control': 'private, max-age=60', age: '60' }, twice('old')), 2);
        assert.equal(await count({ 'cache-control': 'private, max-age=0, must-revalidate' }, twice('expired')), 2);
        assert.equal(await count({ 'cache-control': 'no-store, max-age=60' }, twice('never')), 2);
        assert.equal(await count({}, twice('unknown')), 2);
        assert.equal(await count({}, () => Promise.all([1, 2].map(() => visitor.get('/api/google-books/books/together').expect(200)))), 1);
    } finally {
        axios.get = original;
    }
});

test('Open Library is only used for covers Google does not have', () => {
    const { toBookRecord } = require('../utils/googleBooks');
    const getImage = (volumeInfo) => toBookRecord({ id: 'x', volumeInfo }).imageLink;
    const industryIdentifiers = [{ type: 'ISBN_10', identifier: '044117271X' }, { type: 'ISBN_13', identifier: '9780441172719' }];
    assert.equal(getImage({ industryIdentifiers, imageLinks: { thumbnail: 'http://img/a' } }), 'https://img/a');
    assert.equal(getImage({ industryIdentifiers }), 'https://covers.openlibrary.org/b/isbn/9780441172719-L.jpg?default=false');
    assert.equal(getImage({ industryIdentifiers: [{ type: 'ISBN_13', identifier: '../../evil' }] }), '');
    assert.equal(getImage({}), '');
});
