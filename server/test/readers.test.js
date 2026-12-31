const { beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, createUser, logIn, createBook, getShelf } = require('./helpers');

const PAGES = ['/api/readers/ann/books', '/api/readers/ann/reviews'];
let ann;
let ben;
let cat;

setUp(async () => {
    for (const username of ['ann', 'ben', 'cat']) await createUser(username);
    [ann, ben, cat] = [await logIn('ann'), await logIn('ben'), await logIn('cat')];
    for (const bookId of ['finished', 'saved', 'secret', 'bens']) await createBook(bookId);

    await ann.post('/api/shelves').send({ shelfName: 'Private' }).expect(201);
    const shelve = async (client, bookId, slug, details) => {
        const { shelf_id: shelfId } = await getShelf(client, slug);
        await client.post('/api/user-books').send({ bookId, shelfId, ...details }).expect(200);
    };
    await shelve(ann, 'finished', 'read', { mediaType: 'ebook', startDate: '2026-01-02', finishedDate: '2026-02-03' });
    await shelve(ann, 'saved', 'want_to_read');
    await shelve(ann, 'secret', 'private');
    await shelve(ben, 'bens', 'reading');
    await ann.post('/api/reviews').send({ bookId: 'finished', rating: 4.5, writtenReview: 'Loved it' }).expect(201);
    await ben.post('/api/reviews').send({ bookId: 'saved', rating: 1, writtenReview: 'Not for me' }).expect(201);
});

beforeEach(async () => {
    await query('DELETE FROM friendships');
    await query('DELETE FROM user_blocks');
});

const request = () => ben.post('/api/friends/requests').send({ username: 'ann' }).expect(201);
const becomeFriends = async () => {
    await request();
    await ann.put('/api/friends/requests/ben').expect(200);
};
const expectAccess = async (client, status) => {
    for (const page of PAGES) await client.get(page).expect(status);
};

test('friends see the four main shelves with ratings, and nothing else', async () => {
    await becomeFriends();
    const { body } = await ben.get('/api/readers/ann/books').expect(200);
    assert.deepEqual(body.sort((a, b) => a.bookId.localeCompare(b.bookId)), [
        { shelf: 'read', bookId: 'finished', title: 'Title finished', author: 'Ann Author', imageLink: null, rating: 4.5 },
        { shelf: 'want_to_read', bookId: 'saved', title: 'Title saved', author: 'Ann Author', imageLink: null, rating: null },
    ]);
});

test('friends see ratings and reviews, and nothing else', async () => {
    await becomeFriends();
    const { body } = await ben.get('/api/readers/ann/reviews').expect(200);
    const [{ reviewedAt, ...review }] = body;
    assert.equal(body.length, 1);
    assert.deepEqual(review, { bookId: 'finished', title: 'Title finished', author: 'Ann Author', imageLink: null, rating: 4.5, review: 'Loved it' });
    assert.ok(Math.abs(Date.now() - new Date(reviewedAt)) < 60000);
});

test('sharing works both ways', async () => {
    await becomeFriends();
    const { body } = await ann.get('/api/readers/ben/books').expect(200);
    assert.ok(body.some(({ bookId, shelf }) => bookId === 'bens' && shelf === 'reading'));
});

test('only current friends have access', async () => {
    await expectAccess(ben, 404);
    await request();
    await expectAccess(ben, 404);
    await ann.get('/api/readers/ben/books').expect(404);

    await ann.put('/api/friends/requests/ben').expect(200);
    await expectAccess(ben, 200);
    await expectAccess(cat, 404);

    await ann.delete('/api/friends/ben').expect(204);
    await expectAccess(ben, 404);

    await becomeFriends();
    await expectAccess(ben, 200);
    await ann.post('/api/blocks').send({ username: 'ben' }).expect(200);
    await expectAccess(ben, 404);
    await ann.get('/api/readers/ben/books').expect(404);
});

test('a stranger and a username that does not exist get the same answer', async () => {
    const stranger = await ben.get('/api/readers/ann/books').expect(404);
    const nobody = await ben.get('/api/readers/nobody/books').expect(404);
    assert.deepEqual(stranger.body, nobody.body);
    await ben.get('/api/readers/%25/books').expect(404);
});
