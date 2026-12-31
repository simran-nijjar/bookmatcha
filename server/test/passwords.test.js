const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, randomPassword, setUp, emails, query, newClient, createUser, logIn, getEmailToken, waitForEmail } = require('./helpers');

setUp();

const NEW_PASSWORD = randomPassword();

test('a reset link works once and logs out every device', async () => {
    const user = await createUser('forgetful');
    const device = await logIn('forgetful');
    const client = newClient();

    const sent = emails.length;
    await client.post('/api/users/request-password-reset').send({ email: user.email }).expect(200);
    const email = await waitForEmail(sent + 1);
    const token = getEmailToken(email);
    const [saved] = await query('SELECT reset_token FROM users WHERE user_id = ?', [user.userId]);
    assert.notEqual(saved.reset_token, token);

    await client.post('/api/users/reset-password').send({ token: saved.reset_token, newPassword: NEW_PASSWORD }).expect(400);
    await client.post('/api/users/reset-password').send({ token, newPassword: 'weak' }).expect(400);
    await client.post('/api/users/reset-password').send({ token, newPassword: NEW_PASSWORD }).expect(200);
    await client.post('/api/users/reset-password').send({ token, newPassword: PASSWORD }).expect(400);

    await device.post('/api/users/refresh-token').expect(403);
    await client.post('/api/users/login').send({ username: 'forgetful', password: PASSWORD }).expect(401);
    await logIn('forgetful', NEW_PASSWORD);
});

test('an expired reset link is refused', async () => {
    const user = await createUser('toolate');
    const client = newClient();
    const sent = emails.length;
    await client.post('/api/users/request-password-reset').send({ email: user.email }).expect(200);
    const email = await waitForEmail(sent + 1);
    await query("UPDATE users SET reset_token_expiry = '2020-01-01' WHERE user_id = ?", [user.userId]);
    await client.post('/api/users/reset-password').send({ token: getEmailToken(email), newPassword: NEW_PASSWORD }).expect(400);
});

test('reset links only go to the saved address, not a lookalike', async () => {
    const user = await createUser('lookalike');
    const sentBefore = emails.length;
    await newClient().post('/api/users/request-password-reset').send({ email: 'lookalike@examplé.com' }).expect(200);
    await newClient().post('/api/users/request-password-reset').send({ email: { email: user.email } }).expect(400);
    assert.deepEqual(emails.slice(sentBefore).filter((email) => email.to !== user.email), []);
});

test('reset requests look the same for unknown emails, and are limited', async () => {
    const client = newClient();
    const sentBefore = emails.length;
    for (let i = 0; i < 5; i++) {
        await client.post('/api/users/request-password-reset').send({ email: 'nobody@example.com' }).expect(200);
    }
    await client.post('/api/users/request-password-reset').send({ email: 'nobody@example.com' }).expect(429);
    assert.equal(emails.length, sentBefore);
});

test('changing a password needs the current one and logs out other devices', async () => {
    await createUser('changer');
    const thisDevice = await logIn('changer');
    const otherDevice = await logIn('changer');

    await thisDevice.put('/api/users/password').send({ newPassword: NEW_PASSWORD }).expect(400);
    await thisDevice.put('/api/users/password').send({ currentPassword: 'wrong', newPassword: NEW_PASSWORD }).expect(400);
    await thisDevice.put('/api/users/password').send({ currentPassword: PASSWORD, newPassword: 'weak' }).expect(400);
    await logIn('changer');

    await thisDevice.put('/api/users/password').send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD }).expect(200);
    await thisDevice.post('/api/users/refresh-token').expect(200);
    await otherDevice.post('/api/users/refresh-token').expect(403);
    await logIn('changer', NEW_PASSWORD);
});
