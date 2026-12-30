const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, setUp, emails, query, newClient, createUser, getLoginCode } = require('./helpers');

setUp();

const otherCode = (code) => (code === '000000' ? '000001' : '000000');
const rewind = (userId, seconds) => query(
    `UPDATE two_factor_codes SET
        sent_at = DATE_SUB(sent_at, INTERVAL ? SECOND),
        expires_at = DATE_SUB(expires_at, INTERVAL ? SECOND),
        window_started_at = DATE_SUB(window_started_at, INTERVAL ? SECOND)
     WHERE user_id = ?`,
    [seconds, seconds, seconds, userId]
);

const enterPassword = async (username) => {
    const client = newClient();
    const { body } = await client.post('/api/users/login').send({ username, password: PASSWORD }).expect(200);
    assert.equal(body.email, `${username[0]}***@example.com`);
    return client;
};

const verify = (client, code) => client.post('/api/users/login/verify').send({ code });

test('a password alone does not log in, and a code works once', async () => {
    const { userId } = await createUser('guarded');
    const client = await enterPassword('guarded');
    const code = getLoginCode();

    await client.get('/api/users/userid').expect(401);
    await client.post('/api/users/refresh-token').expect(401);
    const [saved] = await query('SELECT code_hash FROM two_factor_codes WHERE user_id = ?', [userId]);
    assert.ok(!saved.code_hash.includes(code));

    await verify(newClient(), code).expect(401);
    await verify(client, otherCode(code)).expect(400);
    await verify(client, { a: 1 }).expect(400);

    const results = await Promise.all([verify(client, code), verify(client, code)]);
    assert.deepEqual(results.map(({ status }) => status).sort(), [200, 400]);
    await client.get('/api/users/userid').expect(200);
});

test('the waiting-for-code cookie cannot be used as a login', async () => {
    await createUser('sneaky');
    const login = await newClient().post('/api/users/login').send({ username: 'sneaky', password: PASSWORD }).expect(200);
    const cookies = login.headers['set-cookie'];
    assert.equal(cookies.length, 1);
    const value = cookies[0].split(';')[0].split('=')[1];

    await newClient().get('/api/users/userid').set('Cookie', `token=${value}`).expect(401);
    await newClient().get('/api/users/userid').set('Authorization', `Bearer ${value}`).expect(401);
    await newClient().post('/api/users/refresh-token').set('Cookie', `refreshToken=${value}`).expect(403);
});

test('a code lasts 10 minutes', async () => {
    const { userId } = await createUser('slow');
    const client = await enterPassword('slow');
    await rewind(userId, 9 * 60 + 50);
    await verify(client, otherCode(getLoginCode())).expect(400, { message: 'That code is not correct. Please try again.' });
    await rewind(userId, 11);
    await verify(client, getLoginCode()).expect(400, { message: 'That code no longer works. Please request a new one.' });
});

test('a new code can be sent after 60 seconds and replaces the old one', async () => {
    const { userId } = await createUser('resender');
    const client = await enterPassword('resender');
    const firstCode = getLoginCode();
    const sent = emails.length;

    const early = await client.post('/api/users/login/resend').expect(429);
    assert.ok(early.body.resendIn > 50 && early.body.resendIn <= 60);
    await enterPassword('resender');
    assert.equal(emails.length, sent);

    await rewind(userId, 60);
    await client.post('/api/users/login/resend').expect(200, { resendIn: 60 });
    assert.equal(emails.length, sent + 1);
    if (getLoginCode() !== firstCode) await verify(client, firstCode).expect(400);
    await verify(client, getLoginCode()).expect(200);
});

test('five wrong tries end a code, from any connection', async () => {
    await createUser('target');
    const client = await enterPassword('target');
    const code = getLoginCode();
    const results = await Promise.all([...Array(5)].map(() => verify(client, otherCode(code))));
    assert.ok(results.every(({ status }) => status === 400));
    const otherConnection = await enterPassword('target');
    await verify(otherConnection, code).expect(400);
});

test('an account gets at most 5 codes an hour', async () => {
    const { userId } = await createUser('flooded');
    const client = await enterPassword('flooded');
    for (let i = 0; i < 4; i++) {
        await rewind(userId, 61);
        await client.post('/api/users/login/resend').expect(200);
    }
    await rewind(userId, 61);
    await client.post('/api/users/login/resend').expect(429);
    await newClient().post('/api/users/login').send({ username: 'flooded', password: PASSWORD }).expect(429);
    await rewind(userId, 3600);
    await client.post('/api/users/login/resend').expect(200);
});

test('changing the password cancels a login that is waiting for a code', async () => {
    const { userId } = await createUser('changer');
    const client = await enterPassword('changer');
    const [{ password }] = await query("SELECT password FROM users WHERE user_name = 'guarded'");
    await query('UPDATE users SET password = ? WHERE user_id = ?', [password, userId]);
    await verify(client, getLoginCode()).expect(401);
    await client.post('/api/users/login/resend').expect(401);
});
