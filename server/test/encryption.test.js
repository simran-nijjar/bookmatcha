const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { PASSWORD, setUp, emails, query, newClient, createUser, logIn } = require('./helpers');

setUp();

const getRow = async (userId) => (await query('SELECT * FROM users WHERE user_id = ?', [userId]))[0];

test('emails and names are unreadable in the database but normal in the app', async () => {
    const { userId, email } = await createUser('private');
    const client = await logIn('private');
    await client.put('/api/users/userid').send({ firstName: 'Zoë', lastName: "O'Neil-李" }).expect(200);
    await client.put('/api/users/userid').send({ firstName: 'x'.repeat(101) }).expect(400);

    const { body } = await client.get('/api/users/userid').expect(200);
    assert.deepEqual([body.email, body.firstName, body.lastName], [email, 'Zoë', "O'Neil-李"]);

    const saved = JSON.stringify(await getRow(userId));
    for (const text of [email, 'example.com', 'Zoë', 'Neil']) assert.ok(!saved.includes(text), text);

    await client.put('/api/users/userid').send({ firstName: 'Zoë', lastName: '' }).expect(200);
    const cleared = await client.get('/api/users/userid').expect(200);
    assert.deepEqual([cleared.body.firstName, cleared.body.lastName], ['Zoë', null]);
});

test('an email works with any capitals, and cannot be used twice', async () => {
    const { email } = await createUser('casey');
    await newClient().post('/api/users/login').send({ username: email.toUpperCase(), password: PASSWORD }).expect(200);
    await newClient().post('/api/users').send({ username: 'casey2', email: 'Casey@Example.com', password: PASSWORD }).expect(201);
    assert.match(emails.at(-1).subject, /already have/);
    assert.deepEqual(await query("SELECT * FROM users WHERE user_name = 'casey2'"), []);
});

test('every user has their own key, and encrypted data cannot be moved between users', async () => {
    const victim = await createUser('victim');
    const attacker = await createUser('attacker');
    const [before, other] = [await getRow(victim.userId), await getRow(attacker.userId)];
    assert.notEqual(before.data_key, other.data_key);

    await query('UPDATE users SET email = ?, data_key = ? WHERE user_id = ?', [other.email, other.data_key, victim.userId]);
    const sent = emails.length;
    await newClient().post('/api/users/request-password-reset').send({ email: victim.email }).expect(500);
    assert.equal(emails.length, sent);
    await query('UPDATE users SET email = ?, data_key = ? WHERE user_id = ?', [before.email, before.data_key, victim.userId]);
});

test('older readable accounts are encrypted at startup and keep working', async () => {
    const { secureUsers } = require('../utils/users');
    const { userId } = await createUser('older');
    await query("UPDATE users SET email = 'older@example.com', first_name = 'Old', email_index = NULL, data_key = NULL WHERE user_id = ?", [userId]);

    assert.equal(await secureUsers(), 1);
    assert.equal(await secureUsers(), 0);
    assert.ok(!JSON.stringify(await getRow(userId)).includes('older@'));
    const { body } = await (await logIn('older@example.com')).get('/api/users/userid').expect(200);
    assert.deepEqual([body.email, body.firstName], ['older@example.com', 'Old']);
});

test('the main key can be replaced, and a wrong key is refused', async () => {
    const { secureUsers } = require('../utils/users');
    const { userId, email } = await createUser('rotated');
    const before = await getRow(userId);
    const oldKey = process.env.DATA_KEK;
    const indexKey = process.env.EMAIL_INDEX_KEY;

    process.env.DATA_KEK = crypto.randomBytes(32).toString('hex');
    await assert.rejects(secureUsers(), /DATA_KEK does not match/);
    assert.deepEqual(await getRow(userId), before);

    process.env.DATA_KEK_OLD = oldKey;
    assert.ok(await secureUsers() > 0);
    delete process.env.DATA_KEK_OLD;

    const after = await getRow(userId);
    assert.equal(after.email, before.email);
    assert.notEqual(after.data_key, before.data_key);
    assert.equal((await (await logIn('rotated')).get('/api/users/userid').expect(200)).body.email, email);

    process.env.EMAIL_INDEX_KEY = crypto.randomBytes(32).toString('hex');
    await assert.rejects(secureUsers(), /EMAIL_INDEX_KEY does not match/);
    process.env.EMAIL_INDEX_KEY = indexKey;
});
