const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, newClient, createUser, logIn, createBook, getShelf } = require('./helpers');

let owner;
let stranger;

setUp(async () => {
    await createUser('owner');
    await createUser('stranger');
    owner = await logIn('owner');
    stranger = await logIn('stranger');
    await createBook('book1');
});

test('nobody can change or delete another person\'s review', async () => {
    await owner.post('/api/reviews').send({ bookId: 'book1', rating: 5, writtenReview: 'Mine' }).expect(201);
    const [review] = (await owner.get('/api/reviews/user').expect(200)).body;

    await stranger.delete(`/api/reviews/${review.BookReviewID}`).expect(404);
    await stranger.put('/api/reviews').send({ bookId: 'book1', rating: 1, writtenReview: 'Changed' });
    const [unchanged] = (await owner.get('/api/reviews/user').expect(200)).body;
    assert.deepEqual([unchanged.written_review, unchanged.rating], ['Mine', '5.0']);

    await owner.delete(`/api/reviews/${review.BookReviewID}`).expect(200);
    assert.deepEqual((await owner.get('/api/reviews/user').expect(200)).body, []);
});

test('nobody can delete or add books to another person\'s shelf', async () => {
    await owner.post('/api/shelves').send({ shelfName: 'Private' }).expect(201);
    const shelf = await getShelf(owner, 'private');

    await stranger.delete(`/api/shelves/${shelf.shelf_id}`);
    await stranger.post('/api/user-books').send({ bookId: 'book1', shelfId: shelf.shelf_id }).expect(404);

    const after = await getShelf(owner, 'private');
    assert.deepEqual([after.shelf_id, after.book_count], [shelf.shelf_id, 0]);
    assert.equal(await getShelf(stranger, 'private'), undefined);
});

test('nobody can see, change or delete another person\'s reading sessions', async () => {
    const { sessionId } = (await owner.post('/api/reading-sessions').send({ bookId: 'book1', startDate: '2026-01-02' }).expect(201)).body;

    assert.deepEqual((await stranger.get('/api/reading-sessions').expect(200)).body, []);
    await stranger.put(`/api/reading-sessions/${sessionId}`).send({ startDate: '2020-01-01' }).expect(404);
    await stranger.delete(`/api/reading-sessions/${sessionId}`).expect(404);

    const [session] = (await owner.get('/api/reading-sessions').expect(200)).body;
    assert.equal(session.start_date, '2026-01-02');
});

test('private pages need a login', async () => {
    const visitor = newClient();
    const requests = [
        ['get', 'users/userid'], ['put', 'users/userid'], ['put', 'users/password'], ['post', 'users/validate-password'],
        ['get', 'books/users'], ['post', 'books/insertbook'],
        ['post', 'reviews'], ['put', 'reviews'], ['delete', 'reviews/1'], ['get', 'reviews/user'], ['get', 'reviews/books/user'],
        ['get', 'shelves'], ['post', 'shelves'], ['delete', 'shelves/1'],
        ['get', 'user-books'], ['post', 'user-books'], ['get', 'user-books/shelf/read'], ['get', 'user-books/book1'], ['delete', 'user-books/book1'],
        ['get', 'reading-sessions'], ['post', 'reading-sessions'], ['get', 'reading-sessions/book/book1'], ['put', 'reading-sessions/1'], ['delete', 'reading-sessions/1'],
        ['get', 'friends'], ['get', 'friends/recent'], ['post', 'friends/requests'], ['put', 'friends/requests/owner'], ['delete', 'friends/requests/owner'], ['delete', 'friends/owner'],
        ['get', 'blocks'], ['post', 'blocks'], ['delete', 'blocks/owner'],
        ['get', 'readers/owner/books'], ['get', 'readers/owner/reviews'],
        ['get', 'readers/owner'], ['get', 'users/picture'], ['put', 'users/picture'], ['delete', 'users/picture'],
    ];
    for (const [method, path] of requests) {
        const response = await visitor[method](`/api/${path}`);
        assert.equal(response.status, 401, `${method} ${path}`);
    }
});

test('public reviews do not include private account details', async () => {
    await owner.post('/api/reviews').send({ bookId: 'book1', rating: 4, writtenReview: 'Good' }).expect(201);
    const [review] = (await newClient().get('/api/reviews?bookId=book1').expect(200)).body;
    assert.equal(review.user_name, 'owner');
    for (const field of ['email', 'password', 'user_id', 'reset_token']) {
        assert.equal(review[field], undefined, field);
    }
    await query('DELETE FROM reviews');
});

test('a rating without a written review does not say who gave it', async () => {
    for (const writtenReview of ['', '   ']) {
        await owner.post('/api/reviews').send({ bookId: 'book1', rating: 4, writtenReview }).expect(201);
        const visitor = newClient();
        assert.deepEqual((await visitor.get('/api/reviews?bookId=book1').expect(200)).body, [{ rating: '4.0' }]);
        assert.deepEqual((await visitor.get('/api/pages/books/book1').expect(200)).body.reviews, [{ rating: '4.0' }]);
        await query('DELETE FROM reviews');
    }
});
