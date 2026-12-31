const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, randomPassword, setUp, emails, query, newClient, createUser, logIn, createBook, getShelf, getEmailToken, waitForEmail } = require('./helpers');

let ann;

setUp(async () => {
    await createUser('ann');
    ann = await logIn('ann');
    await createBook('one');
});

const copySession = (client) => {
    const cookies = ['token', 'refreshToken'].map((name) => `${name}=${client.jar.getCookie(name, { path: '/', domain: '127.0.0.1', secure: false, script: false }).value}`);
    return (path) => newClient().get(path).set('Cookie', cookies.join('; '));
};

test('logging out ends the session straight away, even for a copied cookie', async () => {
    await createUser('leaver');
    const [client, other] = [await logIn('leaver'), await logIn('leaver')];
    const copied = copySession(client);
    await copied('/api/users/userid').expect(200);
    await client.post('/api/users/logout').expect(200);
    await copied('/api/users/userid').expect(401);
    await other.get('/api/users/userid').expect(200);
});

test('changing a password ends other sessions straight away and cancels reset links', async () => {
    const { email } = await createUser('changer');
    const [client, other] = [await logIn('changer'), await logIn('changer')];
    const sent = emails.length;
    await newClient().post('/api/users/request-password-reset').send({ email }).expect(200);
    const token = getEmailToken(await waitForEmail(sent + 1));

    await client.put('/api/users/password').send({ currentPassword: PASSWORD, newPassword: randomPassword() }).expect(200);
    await client.get('/api/users/userid').expect(200);
    await other.get('/api/users/userid').expect(401);
    await newClient().post('/api/users/reset-password').send({ token, newPassword: randomPassword() }).expect(400);
});

test('a deleted account loses access straight away', async () => {
    const { userId } = await createUser('deleted');
    const client = await logIn('deleted');
    await query('DELETE FROM users WHERE user_id = ?', [userId]);
    await client.get('/api/friends').expect(401);
});

test('IDs and dates of the wrong type are refused', async () => {
    const { shelf_id: shelfId } = await getShelf(ann, 'read');
    for (const bad of [{ book_id: 1 }, { toString: 1 }, ['one'], ['one', 'two'], 5, true, 'a b']) {
        const label = JSON.stringify(bad);
        const requests = [
            ['post', 'user-books', { bookId: bad, shelfId }],
            ['post', 'reviews', { bookId: bad, rating: 5 }],
            ['put', 'reviews', { bookId: bad, rating: 5 }],
            ['post', 'reading-sessions', { bookId: bad }],
            ['post', 'reading-sessions', { bookId: 'one', startDate: bad }],
            ...(bad === 5 ? [] : [['post', 'user-books', { bookId: 'one', shelfId: bad }]]),
        ];
        for (const [method, path, body] of requests) {
            assert.equal((await ann[method](`/api/${path}`).send(body)).status, 400, `${method} ${path} ${label}`);
        }
    }
    for (const path of ['reviews?bookId=a&bookId=b', 'reviews?bookId[a]=1', 'reviews/books/user?bookId[a]=1']) {
        await ann.get(`/api/${path}`).expect(400);
    }
    assert.deepEqual(await query('SELECT * FROM user_books'), []);
});

test('editing a review that does not exist fails, and adding one twice is a clear error', async () => {
    await ann.put('/api/reviews').send({ bookId: 'one', rating: 5 }).expect(404);
    assert.deepEqual(await query('SELECT * FROM user_books'), []);
    await ann.post('/api/reviews').send({ bookId: 'one', rating: 5 }).expect(201);
    await ann.post('/api/reviews').send({ bookId: 'one', rating: 1 }).expect(409);
});

test('verifying an email adds any missing shelves', async () => {
    const sent = emails.length;
    await newClient().post('/api/users').send({ username: 'fresh', email: 'fresh@example.com', password: PASSWORD }).expect(201);
    const token = getEmailToken(await waitForEmail(sent + 1));
    await query("DELETE s FROM shelves s INNER JOIN users u ON u.user_id = s.user_id WHERE u.user_name = 'fresh'");
    await newClient().post('/api/users/verify-email').send({ token }).expect(200);
    assert.equal((await (await logIn('fresh')).get('/api/shelves').expect(200)).body.length, 4);
});

test('a username that looks like a website is not a link in emails', async () => {
    const sent = emails.length;
    await newClient().post('/api/users').send({ username: 'win.prizes.com', email: 'target@example.com', password: PASSWORD }).expect(201);
    const { html } = await waitForEmail(sent + 1);
    assert.ok(!html.includes('prizes.com'));
});
