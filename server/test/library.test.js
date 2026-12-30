const { test } = require('node:test');
const assert = require('node:assert/strict');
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
    assert.equal((await reader.get('/api/user-books/shelved').expect(200)).body, null);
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
