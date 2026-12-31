const { beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, newClient, createUser, logIn, createBook, getShelf } = require('./helpers');

let ann;
let ben;
let annId;

const shelve = async (client, bookId, slug, details) => {
    const { shelf_id: shelfId } = await getShelf(client, slug);
    await client.post('/api/user-books').send({ bookId, shelfId, ...details }).expect(200);
};
const setTime = (bookId, time) => query('UPDATE user_books SET updated_at = ? WHERE book_id = ? AND user_id = ?', [time, bookId, annId]);
const getActivity = async (client) => (await client.get('/api/friends/activity').expect(200)).body;
const summarize = ({ activity }) => activity.map(({ type, bookId }) => `${type} ${bookId}`);

setUp(async () => {
    for (const username of ['ann', 'ben', 'cat']) await createUser(username);
    [ann, ben] = [await logIn('ann'), await logIn('ben')];
    [{ user_id: annId }] = await query("SELECT user_id FROM users WHERE user_name = 'ann'");
    for (const bookId of ['one', 'two', 'three', 'secret']) await createBook(bookId);
});

beforeEach(async () => {
    for (const table of ['friendships', 'user_blocks', 'user_books', 'reviews']) await query(`DELETE FROM ${table}`);
    await ben.post('/api/friends/requests').send({ username: 'ann' }).expect(201);
});

const accept = () => ann.put('/api/friends/requests/ben').expect(200);

test('shows what friends started, read, rated and reviewed, newest first, and nothing else', async () => {
    await accept();
    await shelve(ann, 'one', 'reading', { startDate: '2026-01-01', mediaType: 'print' });
    await setTime('one', '2026-01-03 10:00:00');
    await shelve(ann, 'two', 'read');
    await setTime('two', '2026-01-02 10:00:00');
    await ann.post('/api/reviews').send({ bookId: 'three', rating: 4.5, writtenReview: ' Loved it ' }).expect(201);
    await shelve(ann, 'secret', 'want_to_read');
    await shelve(ben, 'two', 'dnf');

    const body = await getActivity(ben);
    assert.deepEqual(body.reading, { ann: 'Title one' });
    const [{ happenedAt, ...review }, ...others] = body.activity;
    assert.ok(Math.abs(Date.now() - new Date(happenedAt)) < 60000);
    assert.deepEqual(review, { username: 'ann', type: 'reviewed', bookId: 'three', title: 'Title three', author: 'Ann Author', imageLink: null, rating: 4.5, review: 'Loved it', myShelf: null });
    assert.deepEqual(others, [
        { username: 'ann', type: 'started', happenedAt: '2026-01-03T10:00:00.000Z', bookId: 'one', title: 'Title one', author: 'Ann Author', imageLink: null, rating: null, review: null, myShelf: null },
        { username: 'ann', type: 'read', happenedAt: '2026-01-02T10:00:00.000Z', bookId: 'two', title: 'Title two', author: 'Ann Author', imageLink: null, rating: null, review: null, myShelf: { slug: 'dnf', name: 'Did Not Finish' } },
    ]);

    await ann.put('/api/reviews').send({ bookId: 'three', rating: 3, writtenReview: '' }).expect(200);
    assert.equal((await getActivity(ben)).activity[0].type, 'rated');
});

test('books on custom shelves stay private', async () => {
    await accept();
    await ann.post('/api/shelves').send({ shelfName: 'Private' });
    const { body: shelves } = await ann.get('/api/shelves').expect(200);
    const { shelf_id: shelfId } = shelves.find((shelf) => shelf.shelf_type === 'custom');
    await ann.post('/api/user-books').send({ bookId: 'secret', shelfId }).expect(200);
    assert.deepEqual(await getActivity(ben), { reading: {}, activity: [] });
});

test('only current friends are included', async () => {
    const nothing = { reading: {}, activity: [] };
    await newClient().get('/api/friends/activity').expect(401);
    await shelve(ann, 'one', 'reading');
    assert.deepEqual(await getActivity(ben), nothing);
    await accept();
    assert.deepEqual(summarize(await getActivity(ben)), ['started one']);
    assert.deepEqual(await getActivity(ann), nothing);
    assert.deepEqual(await getActivity(await logIn('cat')), nothing);
    await ann.post('/api/blocks').send({ username: 'ben' }).expect(200);
    assert.deepEqual(await getActivity(ben), nothing);
});

test('changing dates or adding a rating does not make an old book look new, but changing shelf does', async () => {
    await accept();
    await shelve(ann, 'one', 'reading');
    await setTime('one', '2026-01-03 10:00:00');
    const getStarted = async () => (await getActivity(ben)).activity.find(({ type }) => type === 'started').happenedAt;

    await shelve(ann, 'one', 'reading', { mediaType: 'ebook' });
    await ann.post('/api/reviews').send({ bookId: 'one', rating: 4 }).expect(201);
    assert.equal(await getStarted(), '2026-01-03T10:00:00.000Z');

    await shelve(ann, 'one', 'dnf');
    await shelve(ann, 'one', 'reading');
    assert.ok(Date.now() - new Date(await getStarted()) < 60000);
});

test('returns the latest 20', async () => {
    await accept();
    for (let i = 0; i < 22; i++) {
        await createBook(`many${i}`);
        await shelve(ann, `many${i}`, 'read');
        await setTime(`many${i}`, `2026-02-${String(i + 1).padStart(2, '0')} 10:00:00`);
    }
    const summary = summarize(await getActivity(ben));
    assert.equal(summary.length, 20);
    assert.equal(summary[0], 'read many21');
    assert.equal(summary[19], 'read many2');
});
