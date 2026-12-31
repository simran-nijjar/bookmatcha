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
    assert.deepEqual([books[0].title, books[0].reason, books[0].averageRating, books[0].ratingCount], ['Hidden Gem', 'Readers who liked Shared also liked this', 4, 2]);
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
