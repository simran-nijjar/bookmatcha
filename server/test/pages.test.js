const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { setUp, query, newClient, createUser, logIn } = require('./helpers');
const { groupEditions } = require('../utils/relatedBooks');

const volumes = {};
const searches = {};
let failure = null;
let headers = {};

const addVolume = (id, title, author, extra = {}) => {
    volumes[id] = { id, volumeInfo: { title, authors: [author], language: 'en', imageLinks: { thumbnail: `http://img/${id}` }, ...extra }, accessInfo: { viewability: 'PARTIAL' } };
};
const addBook = async (id, title, author, genre = 'Unknown') => {
    addVolume(id, title, author);
    await query('INSERT INTO books (book_id, name, author, image_link, genre, sub_genre) VALUES (?, ?, ?, ?, ?, ?)', [id, title, author, `https://img/${id}`, genre, 'Unknown']);
};
const rate = ({ userId }, bookId, rating, review = '') => query('INSERT INTO reviews (user_id, book_id, rating, written_review) VALUES (?, ?, ?, ?)', [userId, bookId, rating, review]);
const getPage = async (path, status = 200) => (await newClient().get(`/api/pages/${path}`).expect(status)).body;
const ids = (books) => books.map((book) => book.bookId);

let amy;
let ben;

setUp(async () => {
    axios.get = async (url, { params }) => {
        if (failure) throw Object.assign(new Error('Google failed'), { response: { status: failure } });
        if (url.endsWith('/volumes')) return { data: { items: searches[params.q] ?? [] }, headers: {} };
        const volume = volumes[url.split('/').pop()];
        if (!volume) throw Object.assign(new Error('Missing'), { response: { status: 404 } });
        return { data: volume, headers };
    };
    addVolume('children0001', 'Children of Dune', 'Frank Herbert');
    searches['inauthor:"Frank Herbert"'] = ['duneMovie001', 'children0001', 'messiah00001'].map((id) => volumes[id] ?? { id, volumeInfo: { title: { duneMovie001: 'Dune (Movie Tie-In)', messiah00001: 'Dune Messiah' }[id], authors: ['Frank Herbert'] } });
    [amy, ben] = [await createUser('amy'), await createUser('ben')];
    await addBook('duneMain0001', 'Dune', 'Frank Herbert', 'Science Fiction');
    await addBook('duneMovie001', 'Dune (Movie Tie-In)', 'Frank Herbert', 'Science Fiction');
    await addBook('messiah00001', 'Dune Messiah', 'Frank Herbert', 'Science Fiction');
    await addBook('unrated00001', 'Unrated', 'Quiet Writer', 'Science Fiction');
    await rate(amy, 'duneMain0001', 5, 'Great worms');
    await rate(ben, 'duneMain0001', 4);
    await rate(amy, 'duneMovie001', 3);
    await rate(amy, 'messiah00001', 4);
    addVolume('duneMain0001', 'Dune', 'Frank Herbert', {
        description: '<p>A desert planet and the family sent to rule it, until everything they were promised is taken from them in one night.</p><p><b>Praise for Dune</b></p><p>Wow</p>',
        industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780441172719' }],
    });
});

test('a book page has everything public in one reply, and nothing private', async () => {
    const client = await logIn('amy');
    const [shelf] = await query("SELECT shelf_id FROM shelves WHERE user_id = ? AND slug = 'read'", [amy.userId]);
    await client.put('/api/users/userid').send({ firstName: 'Secretname', lastName: '' }).expect(200);
    await client.post('/api/user-books').send({ bookId: 'duneMain0001', shelfId: shelf.shelf_id, startDate: '2020-02-03', finishedDate: '2020-02-04' }).expect(200);
    const page = await getPage('books/duneMain0001');
    assert.deepEqual(page.book, {
        bookId: 'duneMain0001', title: 'Dune', authors: ['Frank Herbert'],
        synopsis: ['A desert planet and the family sent to rule it, until everything they were promised is taken from them in one night.'],
        imageLink: 'https://img/duneMain0001', isbn: '9780441172719', viewability: 'PARTIAL',
    });
    assert.deepEqual(page.reviews.map(({ user_name, rating, written_review }) => [user_name, Number(rating), written_review]).sort(), [[undefined, 4, undefined], ['amy', 5, 'Great worms']].sort());
    assert.deepEqual(Object.keys(page.reviews.find((review) => review.user_name)).sort(), ['BookReviewID', 'created_at', 'picture', 'rating', 'user_name', 'written_review']);
    assert.doesNotMatch(JSON.stringify(page), /@|2020-02|shelf|Secretname|user_id|userId/i);
});

test('crawlers never search Google for related books, and leave requests for readers', async () => {
    const { DAILY_LIMITS, resetGoogleRequests } = require('../utils/googleBudget');
    const original = axios.get;
    let asked = [];
    axios.get = (url, options) => {
        asked.push(options.params.q ?? url.split('/').pop());
        return original(url, options);
    };
    const visit = async (path, status) => {
        asked = [];
        return getPage(path, status);
    };
    try {
        const page = await visit('books/messiah00001?crawler=1');
        assert.ok(page.moreByAuthor.length > 0);
        assert.deepEqual(asked, ['messiah00001']);

        resetGoogleRequests(DAILY_LIMITS.crawler);
        assert.equal((await visit('books/messiah00001?crawler=1')).book.title, 'Dune Messiah');
        await visit('books/children0001?crawler=1', 503);
        assert.deepEqual(asked, []);

        resetGoogleRequests(DAILY_LIMITS.extra);
        await visit('books/children0001');
        assert.deepEqual(asked, ['children0001']);
    } finally {
        axios.get = original;
        resetGoogleRequests();
    }
});

test('missing books are 404, but an outage is not', async () => {
    assert.equal((await getPage('books/notInGoogle1', 404)).code, 'page_not_found');
    await getPage('books/bad%20id!', 404);
    await newClient().get('/api/google-books/books/notInGoogle1').expect(404);
    try {
        failure = 503;
        await getPage('books/notInGoogle1', 503);
        await getPage('books/tooShort', 404);
        failure = 429;
        await getPage('books/tooShort', 503);
        await newClient().get('/api/google-books/books/notInGoogle1').expect(500);
        const saved = await getPage('books/messiah00001');
        assert.deepEqual([saved.book.title, saved.book.authors, saved.book.synopsis, saved.cacheSeconds], ['Dune Messiah', ['Frank Herbert'], null, 0]);
    } finally {
        failure = null;
    }
});

test('a saved book that Google removed keeps its page', async () => {
    const volume = volumes.messiah00001;
    delete volumes.messiah00001;
    const page = await getPage('books/messiah00001');
    assert.deepEqual([page.book.title, page.book.synopsis], ['Dune Messiah', []]);
    volumes.messiah00001 = volume;
});

test('duplicate editions point to the one with the most ratings', async () => {
    addVolume('duneNew00001', 'Dune [Deluxe]', 'Frank Herbert');
    for (const id of ['duneMain0001', 'duneMovie001', 'duneNew00001']) {
        assert.equal((await getPage(`books/${id}`)).mainBookId, 'duneMain0001', id);
    }
    addVolume('brandNew0001', 'Brand New', 'Nobody Yet');
    assert.equal((await getPage('books/brandNew0001')).mainBookId, 'brandNew0001');
});

test('volumes in a series are different books, and editions never form a chain', () => {
    const book = (bookId, title, author) => ({ bookId, title, author });
    const { findMain, mains } = groupEditions([
        book('v1', 'Saga (Vol. 1)', 'Ann'), book('v2', 'Saga (Vol. 2)', 'Ann'),
        book('a', 'Good', 'Xi'), book('b', 'Good', 'Xi, Yu'), book('c', 'Good', 'Yu'),
        book('u1', 'Same', 'Unknown'), book('u2', 'Same', 'Unknown'),
    ]);
    assert.deepEqual(mains.map((main) => main.bookId), ['v1', 'v2', 'a', 'u1', 'u2']);
    assert.equal(findMain({ bookId: 'b' }).bookId, 'a');
    assert.equal(findMain({ bookId: 'c' }).bookId, 'a');
});

test('more by this author starts with rated books, then fills up from Google', async () => {
    const page = await getPage('books/duneMovie001');
    assert.deepEqual(ids(page.moreByAuthor), ['messiah00001', 'children0001']);
    assert.deepEqual([page.moreByAuthor[0].averageRating, page.moreByAuthor[1].averageRating], [4, null]);
});

test('a Books like page only exists with enough good matches', async () => {
    await getPage('books/duneMain0001/similar', 404);
    for (let i = 1; i <= 4; i++) {
        await addBook(`scifi000000${i}`, `Space ${i}`, `Writer ${i}`, 'Science Fiction');
        await rate(ben, `scifi000000${i}`, i === 4 ? 3 : 4);
    }
    await addBook('romance00001', 'Love', 'Writer 9', 'Romance');
    await rate(ben, 'romance00001', 5);
    await addBook('badscifi0001', 'Bad Space', 'Writer 8', 'Science Fiction');
    await rate(ben, 'badscifi0001', 1);

    const page = await getPage('books/duneMain0001/similar');
    assert.deepEqual(ids(page.books), ['scifi0000001', 'scifi0000002', 'scifi0000003', 'scifi0000004']);
    assert.equal((await getPage('books/duneMain0001')).hasSimilarPage, true);
    assert.equal((await getPage('books/duneMovie001/similar')).mainBookId, 'duneMain0001');
    assert.equal((await getPage('books/unrated00001')).hasSimilarPage, false);
    await getPage('books/unrated00001/similar', 404);
    await getPage('books/romance00001/similar', 404);

    await rate(amy, 'romance00001', 5);
    assert.deepEqual(ids((await getPage('books/duneMain0001/similar')).books)[0], 'romance00001');
});

test('the sitemap lists rated books once per edition', async () => {
    const { books } = await getPage('sitemap');
    assert.ok(ids(books).includes('duneMain0001'));
    assert.ok(!ids(books).includes('duneMovie001'));
    assert.ok(!ids(books).includes('unrated00001'));
    assert.equal(books.find((book) => book.bookId === 'duneMain0001').hasSimilarPage, true);
    assert.ok(books.every((book) => !Number.isNaN(Date.parse(book.lastModified))));
});

test('pages may only be stored by others when Google allows it', async () => {
    const getSeconds = async (id, cacheControl) => {
        addVolume(id, id, 'Someone');
        headers = { 'cache-control': cacheControl };
        return (await getPage(`books/${id}`)).cacheSeconds;
    };
    assert.ok(await getSeconds('publicBook01', 'public, max-age=600') > 590);
    assert.equal(await getSeconds('privateBook1', 'private, max-age=600'), 0);
    assert.equal(await getSeconds('noHeaderBook', undefined), 0);
    headers = {};
});

test('visitors asking who they are get an empty answer instead of an error', async () => {
    const { body } = await newClient().get('/api/users/userid?optional=1').expect(200);
    assert.equal(body, null);
    await newClient().get('/api/users/userid?optional=1').set('Cookie', 'refreshToken=old').expect(401);
    assert.equal((await (await logIn('ben')).get('/api/users/userid?optional=1').expect(200)).body.username, 'ben');
});
