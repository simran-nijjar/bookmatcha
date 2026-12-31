const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { setUp, query, newClient, createUser, logIn, getShelf } = require('./helpers');

let searches = {};
let asked = [];

const volume = (id, title, author, extra = {}) => ({
    id,
    volumeInfo: { title, authors: [author], language: 'en', imageLinks: { thumbnail: `http://img/${id}` }, ...extra },
});

setUp(() => {
    axios.get = async (url, { params }) => {
        asked.push(params.q);
        if (searches[params.q] === 'fail') throw new Error('Google is down');
        return { data: { items: searches[params.q] || [] } };
    };
});

beforeEach(() => {
    searches = {};
    asked = [];
});

const addBook = (id, title, author, genre = 'Unknown', subGenre = 'Unknown') => query(
    'INSERT INTO books (book_id, name, author, genre, sub_genre, image_link) VALUES (?, ?, ?, ?, ?, ?)',
    [id, title, author, genre, subGenre, `https://img/${id}`]
);
const rate = ({ userId }, bookId, rating) => query('INSERT INTO reviews (user_id, book_id, rating) VALUES (?, ?, ?)', [userId, bookId, rating]);
const recommend = async (client) => (await client.get('/api/recommendations').expect(200)).body;
const titles = ({ books }) => books.map((book) => book.title);

test('recommendations need a login', async () => {
    await newClient().get('/api/recommendations').expect(401);
});

test('favourite authors and genres are searched, and owned, foreign and study-guide books are left out', async () => {
    const user = await createUser('scifi');
    await addBook('dune', 'Dune', 'Frank Herbert, Jr.', 'Science Fiction', 'General');
    await addBook('dull', 'Dull', 'Bad Writer', 'Romance');
    await rate(user, 'dune', 5);
    await rate(user, 'dull', 1);
    searches['inauthor:"Frank Herbert"'] = [
        volume('dune', 'Dune', 'Frank Herbert'),
        volume('tiein', 'Dune (Movie Tie-In)', 'Frank Herbert'),
        volume('coauthor', 'Dune', 'Someone Else', { authors: ['Someone Else', 'Frank Herbert'] }),
        volume('novels', 'The Novels of Frank Herbert', 'Frank Herbert'),
        volume('messiah', 'Dune Messiah', 'Frank Herbert'),
        volume('messiah2', 'Dune Messiah', 'Frank Herbert'),
        volume('swedish', 'Dune Svenska', 'Frank Herbert', { language: 'sv' }),
        volume('guide', 'Study Guide: Dune', 'Frank Herbert'),
        volume('other', 'Not His', 'Herbert Frank'),
    ];
    searches['subject:"Science Fiction"'] = [
        volume('hyperion', 'Hyperion', 'Dan Simmons'),
        volume('worse', 'More Dullness', 'Bad Writer'),
        volume('coverless', 'No Cover', 'Someone', { imageLinks: undefined }),
    ];

    const result = await recommend(await logIn('scifi'));
    assert.deepEqual(titles(result), ['Dune Messiah', 'Hyperion']);
    assert.deepEqual(result.books.map((book) => book.reason), ['Because you liked Dune', 'Similar to Dune']);
    assert.equal(result.books[0].imageLink, 'https://img/messiah');
    assert.equal(result.personalized, true);
    assert.deepEqual(asked.sort(), ['inauthor:"Frank Herbert"', 'subject:"Science Fiction"']);

    asked = [];
    await recommend(await logIn('scifi'));
    assert.deepEqual(asked, []);
});

test('books liked by readers with the same taste come first, with their rating', async () => {
    const [user, twin, twin2, opposite] = [await createUser('me'), await createUser('twin'), await createUser('twin2'), await createUser('opposite')];
    await addBook('shared', 'Shared', 'Author One');
    await addBook('gem', 'Hidden Gem', 'Author Two');
    await addBook('wrong', 'Wrong Crowd', 'Author Three');
    await rate(user, 'shared', 4.5);
    for (const reader of [twin, twin2]) {
        await rate(reader, 'shared', 5);
        await rate(reader, 'gem', 4);
    }
    await rate(opposite, 'shared', 1);
    await rate(opposite, 'wrong', 5);

    const { books } = await recommend(await logIn('me'));
    assert.deepEqual([books[0].title, books[0].reason, books[0].averageRating, books[0].ratingCount], ['Hidden Gem', 'Popular with readers who liked Shared', 4, 2]);
    assert.equal(books.find((book) => book.title === 'Wrong Crowd').reason, 'Popular with bookmatcha readers');
    assert.ok(!titles({ books }).includes('Shared'));
});

test('shelved books count, and one author does not fill the top', async () => {
    await createUser('shelver');
    const client = await logIn('shelver');
    await addBook('want', 'Wanted', 'Prolific Pen', 'Mystery');
    const shelf = await getShelf(client, 'want_to_read');
    await client.post('/api/user-books').send({ bookId: 'want', shelfId: shelf.shelf_id }).expect(200);
    searches['inauthor:"Prolific Pen"'] = Array.from({ length: 10 }, (_, i) => volume(`p${i}`, `Pen ${i}`, 'Prolific Pen'));
    searches['subject:"Mystery"'] = Array.from({ length: 5 }, (_, i) => volume(`m${i}`, `Case ${i}`, `Writer ${i}`));

    const { books } = await recommend(client);
    assert.equal(books[0].reason, 'Because you added Wanted');
    const top = books.slice(0, 8).filter((book) => book.author === 'Prolific Pen');
    assert.ok(top.length >= 1 && top.length <= 4, `${top.length} of the top 8`);
    assert.ok(!titles({ books }).includes('Wanted'));
});

test('new accounts get popular books, and a Google failure is not remembered', async () => {
    await createUser('newbie');
    const fresh = await recommend(await logIn('newbie'));
    assert.equal(fresh.personalized, false);
    assert.ok(fresh.books.length > 0 && fresh.books.every((book) => book.reason === 'Popular with bookmatcha readers'));
    assert.deepEqual(asked, []);

    await query('DELETE FROM reviews');
    const user = await createUser('unlucky');
    await addBook('lone', 'Lone', 'Only Author');
    await rate(user, 'lone', 5);
    const client = await logIn('unlucky');
    searches['inauthor:"Only Author"'] = 'fail';
    await client.get('/api/recommendations').expect(502);
    searches['inauthor:"Only Author"'] = [volume('second', 'Second', 'Only Author')];
    assert.deepEqual(titles(await recommend(client)), ['Second']);
});

test('a hidden book stays hidden, in every edition, until it is shown again', async () => {
    const user = await createUser('hider');
    const other = await createUser('other');
    await addBook('seed', 'Seed', 'Rosa Imber');
    await addBook('gone', 'Gone', 'Rosa Imber');
    await rate(user, 'seed', 5);
    await rate(other, 'seed', 5);
    searches['inauthor:"Rosa Imber"'] = [volume('gone', 'Gone', 'Rosa Imber'), volume('gone2', 'Gone (Reissue)', 'Rosa Imber'), volume('kept', 'Kept', 'Rosa Imber')];
    const getRosa = async (reader) => (await recommend(reader)).books.filter((book) => book.author === 'Rosa Imber').map((book) => book.title);
    const [client, otherClient] = [await logIn('hider'), await logIn('other')];

    await client.put('/api/recommendations/hidden/gone').send({}).expect(200);
    await client.put('/api/recommendations/hidden/gone').send({ reason: null }).expect(200);
    assert.deepEqual(await getRosa(client), ['Kept']);
    assert.ok(titles(await recommend(otherClient)).includes('Gone'));
    const { body } = await client.get('/api/recommendations/hidden').expect(200);
    assert.deepEqual(body, { books: [{ bookId: 'gone', title: 'Gone', author: 'Rosa Imber', imageLink: 'https://img/gone' }], authors: [] });
    assert.deepEqual((await otherClient.get('/api/recommendations/hidden').expect(200)).body, { books: [], authors: [] });

    await otherClient.delete('/api/recommendations/hidden/gone').expect(200);
    assert.deepEqual(await getRosa(client), ['Kept']);
    await client.delete('/api/recommendations/hidden/gone').expect(200);
    assert.ok(titles(await recommend(client)).includes('Gone'));
});

test('hiding an author hides everything they wrote, alone or with others', async () => {
    const user = await createUser('authorhider');
    await addBook('space', 'Space', 'Liked Writer', 'Space Opera');
    await addBook('no1', 'No One', 'Eli Marchetti, Helper');
    await addBook('no2', 'No Two', 'Eli Marchetti');
    await rate(user, 'space', 5);
    searches['subject:"Space Opera"'] = [
        volume('no3', 'No Three', 'Eli Marchetti'),
        volume('no4', 'No Four', 'X', { authors: ['Someone', 'Eli Marchetti'] }),
        volume('yes', 'Yes', 'Helper'),
    ];
    const client = await logIn('authorhider');
    assert.equal((await recommend(client)).books.find((book) => book.title === 'No Three').mainAuthor, 'Eli Marchetti');
    for (const id of ['no1', 'no2']) await client.put(`/api/recommendations/hidden/${id}`).send({ reason: 'author' }).expect(200);

    const shown = titles(await recommend(client));
    assert.ok(shown.includes('Yes') && !shown.some((title) => title.startsWith('No ')), shown.join());
    const { body } = await client.get('/api/recommendations/hidden').expect(200);
    assert.deepEqual([body.books, body.authors.map(({ name }) => name), body.authors[0].bookIds.sort()], [[], ['Eli Marchetti'], ['no1', 'no2']]);
});

test('books that are not your kind lower similar ones', async () => {
    const user = await createUser('picky');
    await addBook('mix', 'Mix', 'Mixed Writer', 'Westerns', 'Gothic');
    await addBook('nope', 'Nope', 'Cow Writer', 'Westerns');
    await rate(user, 'mix', 5);
    searches['subject:"Westerns"'] = [volume('w1', 'West', 'Writer W', { categories: ['Westerns'] })];
    searches['subject:"Gothic"'] = [volume('g1', 'Goth', 'Writer G', { categories: ['Gothic'] })];
    const client = await logIn('picky');
    assert.deepEqual(titles(await recommend(client)).slice(0, 2), ['West', 'Goth']);
    await client.put('/api/recommendations/hidden/nope').send({ reason: 'taste' }).expect(200);
    assert.deepEqual(titles(await recommend(client)).slice(0, 2), ['Goth', 'West']);
});

test('hiding needs a login, a real book and a known reason', async () => {
    await newClient().get('/api/recommendations/hidden').expect(401);
    await newClient().put('/api/recommendations/hidden/seed').send({}).expect(401);
    await newClient().delete('/api/recommendations/hidden/seed').expect(401);
    const client = await logIn('hider');
    await client.put('/api/recommendations/hidden/never').send({}).expect(404);
    await client.put('/api/recommendations/hidden/a%20b').send({}).expect(400);
    for (const reason of ['bored', 5, ['taste'], { a: 1 }]) {
        await client.put('/api/recommendations/hidden/seed').send({ reason }).expect(400);
    }
});
