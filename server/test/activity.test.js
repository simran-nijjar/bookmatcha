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
const getFeed = async (client, params = {}) => (await client.get('/api/friends/feed').query(params).expect(200)).body;
const getReading = async (client) => Object.fromEntries((await client.get('/api/friends/list').expect(200)).body.friends.map(({ username, reading }) => [username, reading?.title ?? null]));
const summarize = ({ entries }) => entries.map(({ type, books }) => `${type} ${books.map(({ bookId }) => bookId).join(' ')}`);
const rate = (bookId, time, review = null) => query('INSERT INTO reviews (user_id, book_id, rating, written_review, created_at) VALUES (?, ?, 4, ?, ?)', [annId, bookId, review, time]);
const EMPTY = { entries: [], next: null };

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

    assert.deepEqual(await getReading(ben), { ann: 'Title one' });
    const { entries: [{ happenedAt, ...review }, ...others], next } = await getFeed(ben);
    assert.equal(next, null);
    assert.ok(Math.abs(Date.now() - new Date(happenedAt)) < 60000);
    assert.deepEqual(review, { username: 'ann', type: 'reviewed', books: [{ bookId: 'three', title: 'Title three', author: 'Ann Author', imageLink: null, rating: 4.5, review: 'Loved it', myShelf: null }] });
    assert.deepEqual(others, [
        { username: 'ann', type: 'started', happenedAt: '2026-01-03T10:00:00.000Z', books: [{ bookId: 'one', title: 'Title one', author: 'Ann Author', imageLink: null, rating: null, review: null, myShelf: null }] },
        { username: 'ann', type: 'read', happenedAt: '2026-01-02T10:00:00.000Z', books: [{ bookId: 'two', title: 'Title two', author: 'Ann Author', imageLink: null, rating: null, review: null, myShelf: { slug: 'dnf', name: 'Did Not Finish' } }] },
    ]);

    await ann.put('/api/reviews').send({ bookId: 'three', rating: 3, writtenReview: '' }).expect(200);
    assert.equal((await getFeed(ben)).entries[0].type, 'rated');
});

test('books on custom shelves stay private', async () => {
    await accept();
    await ann.post('/api/shelves').send({ shelfName: 'Private' });
    const { body: shelves } = await ann.get('/api/shelves').expect(200);
    const { shelf_id: shelfId } = shelves.find((shelf) => shelf.shelf_type === 'custom');
    await ann.post('/api/user-books').send({ bookId: 'secret', shelfId }).expect(200);
    assert.deepEqual(await getFeed(ben), EMPTY);
    assert.deepEqual(await getReading(ben), { ann: null });
});

test('only current friends are included', async () => {
    await newClient().get('/api/friends/feed').expect(401);
    await newClient().get('/api/friends/list').expect(401);
    await shelve(ann, 'one', 'reading');
    assert.deepEqual(await getFeed(ben), EMPTY);
    await accept();
    assert.deepEqual(summarize(await getFeed(ben)), ['started one']);
    assert.deepEqual(await getFeed(ann), EMPTY);
    assert.deepEqual(await getFeed(await logIn('cat')), EMPTY);
    await ann.post('/api/blocks').send({ username: 'ben' }).expect(200);
    assert.deepEqual(await getFeed(ben), EMPTY);
    assert.deepEqual(await getReading(ben), {});
});

test('changing dates or adding a rating does not make an old book look new, but changing shelf does', async () => {
    await accept();
    await shelve(ann, 'one', 'reading');
    await setTime('one', '2026-01-03 10:00:00');
    const getStarted = async () => (await getFeed(ben)).entries.find(({ type }) => type === 'started').happenedAt;

    await shelve(ann, 'one', 'reading', { mediaType: 'ebook' });
    await ann.post('/api/reviews').send({ bookId: 'one', rating: 4 }).expect(201);
    assert.equal(await getStarted(), '2026-01-03T10:00:00.000Z');

    await shelve(ann, 'one', 'dnf');
    await shelve(ann, 'one', 'reading');
    assert.ok(Date.now() - new Date(await getStarted()) < 60000);
});

test('the same friend, action and day become one entry, but written reviews stay on their own', async () => {
    await accept();
    for (let i = 0; i < 4; i++) await createBook(`group${i}`);
    await rate('group0', '2026-03-02 09:00:00');
    await rate('group1', '2026-03-02 11:00:00');
    await rate('group2', '2026-03-01 09:00:00');
    await rate('one', '2026-03-02 10:00:00', 'Good');
    await rate('two', '2026-03-02 10:30:00', 'Great');
    await shelve(ann, 'group3', 'read');
    await setTime('group3', '2026-03-02 08:00:00');
    assert.deepEqual(summarize(await getFeed(ben)), ['rated group1 group0', 'reviewed two', 'reviewed one', 'read group3', 'rated group2']);
});

test('days follow the reader’s time zone, and an unknown one falls back to UTC', async () => {
    await accept();
    await rate('one', '2026-03-02 06:00:00');
    await rate('two', '2026-03-02 20:00:00');
    assert.deepEqual(summarize(await getFeed(ben)), ['rated two one']);
    assert.deepEqual(summarize(await getFeed(ben, { timeZone: 'America/Vancouver' })), ['rated two', 'rated one']);
    assert.deepEqual(summarize(await getFeed(ben, { timeZone: 'Nowhere/Land', before: 'x', skip: '-4' })), ['rated two one']);
});

test('comes 20 entries at a time, with nothing missing or repeated, even on very busy days', async () => {
    await accept();
    const ids = Array.from({ length: 380 }, (_, i) => `busy${i}`);
    await query('INSERT INTO books (book_id, name, author) VALUES ?', [ids.map((id) => [id, `Title ${id}`, 'Ann Author'])]);
    const at = (day, i) => `2026-04-${day} 10:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`;
    await query('INSERT INTO reviews (user_id, book_id, rating, written_review, created_at) VALUES ?', [
        ids.map((id, i) => (i < 330 ? [annId, id, 4, null, at('20', i)] : [annId, id, 4, 'Good', at(i < 365 ? '19' : '18', i - 330)])),
    ]);

    const pages = [await getFeed(ben)];
    while (pages.at(-1).next) pages.push(await getFeed(ben, pages.at(-1).next));
    assert.deepEqual(pages.map(({ entries }) => entries.length), [20, 20, 11]);
    assert.equal(pages[0].entries[0].books.length, 330);
    const seen = pages.flatMap(({ entries }) => entries.flatMap(({ books }) => books.map(({ bookId }) => bookId)));
    assert.equal(seen.length, 380);
    assert.equal(new Set(seen).size, 380);
});

test('home page cards show the newest entry from up to 3 friends, grouped like Activity, from the last 30 days', async () => {
    const getCards = async (params = {}) => (await ben.get('/api/friends/recent').query(params).expect(200).expect('Cache-Control', 'private, no-store')).body.cards;
    const getCount = async () => (await ben.get('/api/users/userid').expect(200)).body.friendCards;
    const shorten = (cards) => cards.map(({ username, type, bookCount, book }) => `${username} ${type} ${bookCount} ${book.bookId}`);
    const at = (days, seconds = 0) => new Date(new Date().setUTCHours(0, 0, 0, 0) - days * 86400000 + seconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const [{ user_id: benId }] = await query("SELECT user_id FROM users WHERE user_name = 'ben'");

    await newClient().get('/api/friends/recent').expect(401);
    await rate('one', at(1));
    assert.deepEqual([await getCards(), await getCount()], [[], 0]);
    await accept();
    await query('UPDATE reviews SET created_at = ?', [at(31)]);
    assert.deepEqual([await getCards(), await getCount()], [[], 0]);
    await query('UPDATE reviews SET created_at = ?, is_imported = TRUE', [at(1)]);
    assert.deepEqual([await getCards(), await getCount()], [[], 0]);

    const ids = Array.from({ length: 320 }, (_, i) => `card${i}`);
    await query('INSERT INTO books (book_id, name, author) VALUES ?', [ids.map((id) => [id, `Title ${id}`, 'Ann Author'])]);
    await query('INSERT INTO reviews (user_id, book_id, rating, created_at) VALUES ?', [ids.map((id, i) => [annId, id, 4, at(1, i)])]);
    assert.deepEqual(await getCards(), [{ username: 'ann', type: 'rated', happenedAt: `${at(1, 319).replace(' ', 'T')}.000Z`, bookCount: 320, book: { bookId: 'card319', title: 'Title card319', author: 'Ann Author', imageLink: null, rating: 4 } }]);

    for (const [i, name] of ['fay', 'gus', 'hal'].entries()) {
        const { userId } = await createUser(name);
        await query("INSERT INTO friendships (user_low_id, user_high_id, requested_by, status, accepted_at) VALUES (?, ?, ?, 'accepted', NOW())", [benId, userId, benId]);
        await query('INSERT INTO reviews (user_id, book_id, rating, written_review, created_at) VALUES (?, ?, 5, ?, ?), (?, ?, 5, ?, ?)', [userId, 'two', 'Good', at(2 + i), userId, 'three', 'Great', at(2 + i, 60)]);
    }
    assert.deepEqual(shorten(await getCards({ timeZone: 'UTC' })), ['ann rated 320 card319', 'fay reviewed 1 three', 'gus reviewed 1 three']);
    assert.equal(await getCount(), 3);
    assert.ok(!JSON.stringify(await getCards()).includes('Great'));
});
