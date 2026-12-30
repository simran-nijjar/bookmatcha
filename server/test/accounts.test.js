const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, randomPassword, setUp, emails, query, newClient, createUser, logIn, getEmailToken, getLoginCode } = require('./helpers');

setUp();

test('a new user can sign up, verify their email, log in and log out', async () => {
    const client = newClient();
    await client.post('/api/users').send({ username: 'newuser', email: 'newuser@example.online', password: PASSWORD }).expect(201);
    await client.post('/api/users/login').send({ username: 'newuser', password: PASSWORD }).expect(403);

    const token = getEmailToken(emails.at(-1));
    const [saved] = await query("SELECT verification_token FROM users WHERE user_name = 'newuser'");
    assert.notEqual(saved.verification_token, token);

    await client.post('/api/users/verify-email').send({ token: saved.verification_token }).expect(400);
    await client.post('/api/users/verify-email').send({ token }).expect(200);
    await client.post('/api/users/login').send({ username: 'newuser@example.online', password: PASSWORD }).expect(200);
    await client.get('/api/users/userid').expect(401);
    await client.post('/api/users/login/verify').send({ code: getLoginCode() }).expect(200);

    const me = await client.get('/api/users/userid').expect(200);
    assert.equal(me.body.username, 'newuser');
    assert.equal(me.body.password, undefined);

    await client.post('/api/users/logout').expect(200);
    await client.get('/api/users/userid').expect(401);
});

test('signing up with a registered email looks the same and changes nothing', async () => {
    const user = await createUser('existing');
    const before = await query('SELECT * FROM users ORDER BY user_id');

    const taken = await newClient().post('/api/users').send({ username: 'someone', email: user.email, password: randomPassword() }).expect(201);
    assert.deepEqual(await query('SELECT * FROM users ORDER BY user_id'), before);
    assert.equal(emails.at(-1).to, user.email);
    assert.doesNotMatch(emails.at(-1).html, /token=/);

    const fresh = await newClient().post('/api/users').send({ username: 'fresh', email: 'fresh@example.com', password: PASSWORD }).expect(201);
    assert.deepEqual(taken.body, fresh.body);
});

test('weak, too long and non-text sign-up details are refused', async () => {
    const client = newClient();
    const details = { username: 'refused', email: 'refused@example.com', password: PASSWORD };
    for (const change of [{ password: 'weak' }, { password: `Aa1!${'x'.repeat(69)}` }, { password: { a: 1 } }, { email: 'nope' }, { username: 'a b' }]) {
        await client.post('/api/users').send({ ...details, ...change }).expect(400);
    }
    assert.deepEqual(await query("SELECT * FROM users WHERE user_name = 'refused'"), []);
});

test('repeated wrong passwords are blocked, but only for that connection', async () => {
    await createUser('guessed');
    const guesser = newClient();
    for (let i = 0; i < 10; i++) {
        await guesser.post('/api/users/login').send({ username: 'guessed', password: 'wrong' }).expect(401);
    }
    await guesser.post('/api/users/login').send({ username: 'guessed', password: PASSWORD }).expect(429);
    await logIn('guessed');
});

test('a login with a password that is not text is refused without crashing', async () => {
    await createUser('sturdy');
    await newClient().post('/api/users/login').send({ username: 'sturdy', password: { a: 1 } }).expect(400);
    await logIn('sturdy');
});

test('logging out ends the session, even for a copied refresh cookie', async () => {
    await createUser('leaver');
    const client = newClient();
    await client.post('/api/users/login').send({ username: 'leaver', password: PASSWORD }).expect(200);
    const login = await client.post('/api/users/login/verify').send({ code: getLoginCode() }).expect(200);
    const copied = login.headers['set-cookie'].find((cookie) => cookie.startsWith('refreshToken=')).split(';')[0];

    await newClient().post('/api/users/refresh-token').set('Cookie', copied).expect(200);
    await client.post('/api/users/logout').expect(200);
    await newClient().post('/api/users/refresh-token').set('Cookie', copied).expect(403);
});
