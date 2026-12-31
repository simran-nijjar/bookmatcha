const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, randomPassword, setUp, emails, query, newClient, createUser, logIn, createBook, getLoginCode } = require('./helpers');
const { addStrikes, getBanSeconds } = require('../utils/banList');

setUp();

const captureLogs = (t) => {
    const lines = [];
    process.env.LOGGING = 'on';
    for (const method of ['log', 'warn', 'error']) {
        t.mock.method(console, method, (line) => lines.push(line));
    }
    t.after(() => { process.env.LOGGING = 'off'; });
    return { text: () => lines.join('\n'), find: (event) => lines.filter((line) => line.startsWith('{')).map((line) => JSON.parse(line)).filter((line) => line.event === event) };
};

test('bans start at 30 points, get longer each time, and end', () => {
    const minute = 60 * 1000;
    assert.equal(addStrikes('a', 29, 0), 0);
    assert.equal(addStrikes('a', 29, 16 * minute), 0);
    assert.equal(addStrikes('a', 1, 17 * minute), 3600);
    assert.equal(getBanSeconds('a', 18 * minute), 59 * 60);
    assert.equal(getBanSeconds('a', 78 * minute), 0);
    assert.equal(addStrikes('a', 30, 80 * minute), 4 * 3600);
    assert.equal(addStrikes('a', 30, 400 * minute), 24 * 3600);
    assert.equal(addStrikes('a', 30, 100000 * minute), 3600);
    assert.equal(getBanSeconds('b', 0), 0);
});

test('looking for secret files gets an address banned, and only that address', async (t) => {
    const logs = captureLogs(t);
    const scanner = newClient();
    for (const path of ['/.env', '/wp-login.php', '/api/../.git/config']) {
        await scanner.get(path).expect(404);
    }
    const blocked = await scanner.get('/api/books/top-rated').expect(429);
    assert.equal(blocked.headers['retry-after'], '3600');
    assert.equal(blocked.headers['access-control-allow-origin'], process.env.FRONT_END_URL);
    await scanner.get('/').expect(200);
    await newClient().get('/api/books/top-rated').expect(200);
    assert.equal(logs.find('ip.banned').length, 1);

    const tricked = newClient().set('Sec-Fetch-Site', 'cross-site');
    for (let i = 0; i < 4; i++) await tricked.get('/.env').expect(404);
    await tricked.get('/api/books/top-rated').expect(200);
});

test('someone who keeps guessing passwords is limited, then banned everywhere', async () => {
    const guesser = newClient();
    const guess = () => guesser.post('/api/users/login').send({ username: 'nobody', password: 'Wrong1!pass' });
    for (let i = 0; i < 10; i++) await guess().expect(401);
    await guess().expect(429);
    await guesser.get('/api/books/top-rated').expect(200);
    for (let i = 0; i < 19; i++) await guess().expect(429);
    await guesser.get('/api/books/top-rated').expect(429);
});

test('logs say what happened without private details', async (t) => {
    const user = await createUser('logged');
    const logs = captureLogs(t);
    const client = newClient();
    const typo = 'MyOther1!Password';
    await client.post('/api/users/login').send({ username: 'logged', password: typo }).expect(401);
    await client.post('/api/users/login').send({ username: user.email, password: PASSWORD }).expect(200);
    const code = getLoginCode();
    await client.post('/api/users/login/verify').send({ code: code === '000000' ? '111111' : '000000' }).expect(400);
    await client.post('/api/users/login/verify').send({ code }).expect(200);
    await client.get('/api/google-books/search?query=secretsearch').expect(200);
    await client.post('/api/users/login').set('Content-Type', 'application/json').send(`{"password": ${PASSWORD}`).expect(400);

    assert.deepEqual([logs.find('login.failed')[0].reason, logs.find('login.failed')[0].userId], ['wrong password', user.userId]);
    assert.equal(logs.find('login.wrong_code').length, 1);
    assert.equal(logs.find('login.success')[0].userId, user.userId);
    const search = logs.find('request').find((line) => line.path === '/api/google-books/search');
    assert.deepEqual([search.method, search.status], ['GET', 200]);
    for (const secret of [PASSWORD, typo, user.email, code, 'secretsearch', 'token=']) {
        assert.ok(!logs.text().includes(secret), `the logs contain ${secret}`);
    }
});

test('database errors are logged without the values', async (t) => {
    const client = await (await createUser('dberror'), logIn('dberror'));
    const logs = captureLogs(t);
    await client.post('/api/reviews').send({ bookId: 'missing-book', rating: 4, writtenReview: 'private words' }).expect(500);
    assert.equal(logs.find('database.error').length, 1);
    assert.doesNotMatch(logs.text(), /private words|missing-book/);
});

test('changes sent from other websites are refused', async () => {
    await createUser('visited');
    await createBook('origin');
    const client = await logIn('visited');
    const review = (origin) => client.post('/api/reviews').set('Origin', origin).send({ bookId: 'origin', rating: 4 });
    await review('https://evil.example').expect(403);
    await review('null').expect(403);
    await review(process.env.FRONT_END_URL).expect(201);
});

test('large, broken and unknown requests get short answers', async () => {
    const client = newClient();
    assert.deepEqual((await client.post('/api/users/login').send({ username: 'x'.repeat(30000) }).expect(413)).body, { message: 'Request is too large' });
    assert.deepEqual((await client.post('/api/users/login').set('Content-Type', 'application/json').send('{bad').expect(400)).body, { message: 'Invalid request' });
    assert.deepEqual((await client.get('/api/nothing').expect(404)).body, { message: 'Not found' });
    await client.get('/api/books/average-rating?bookIds=a&bookIds=b').expect(400);
    await client.get(`/api/books/average-rating?bookIds=${Array(101).fill('a').join(',')}`).expect(400);
});

test('saving too quickly is limited, but reading still works', async () => {
    const client = newClient();
    for (let i = 0; i < 60; i++) await client.post('/api/reviews').send({}).expect(401);
    await client.post('/api/reviews').send({}).expect(429);
    await client.get('/api/reviews?bookId=origin').expect(200);
});

test('unknown accounts take as long to refuse as real ones', async () => {
    await createUser('timed');
    await query('UPDATE users SET password = ? WHERE user_name = ?', [await require('bcryptjs').hash(PASSWORD, 12), 'timed']);
    const time = async (username) => {
        const client = newClient();
        const times = [];
        for (let i = 0; i < 5; i++) {
            const start = performance.now();
            await client.post('/api/users/login').send({ username, password: 'Wrong1!pass' }).expect(401);
            times.push(performance.now() - start);
        }
        return times.sort((a, b) => a - b)[2];
    };
    const [real, unknown] = [await time('timed'), await time('notthere')];
    assert.ok(unknown > real * 0.5 && unknown < real * 2, `${real} ms and ${unknown} ms`);
});

test('changing a password sends an email about it', async () => {
    const user = await createUser('changer');
    const client = await logIn('changer');
    await client.put('/api/users/password').send({ currentPassword: PASSWORD, newPassword: randomPassword() }).expect(200);
    assert.deepEqual([emails.at(-1).to, emails.at(-1).subject], [user.email, 'Your Bookmatcha password was changed']);
});
