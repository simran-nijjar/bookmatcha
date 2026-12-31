const fs = require('fs');
const path = require('path');
const { beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD, setUp, emails, query, newClient, createUser, logIn, getEmailToken, getLoginCode } = require('./helpers');

const GONE = { code: 'page_not_found', message: 'This invite link doesn’t work anymore.' };
const ids = {};
let ann;
let ben;
let signUps = 0;

setUp(async () => {
    for (const name of ['ann', 'ben', 'cat']) ids[name] = (await createUser(name)).userId;
    [ann, ben] = [await logIn('ann'), await logIn('ben')];
});

beforeEach(async () => {
    for (const table of ['friendships', 'user_blocks', 'pending_invites', 'invites', 'profile_pictures']) await query(`DELETE FROM ${table}`);
});

const getCode = async (client) => (await client.get('/api/invites/mine').expect(200)).body.code;
const reset = async (client) => (await client.post('/api/invites/mine/reset').expect(200)).body.code;
const look = (client, code, status = 200) => client.get(`/api/invites/${code}`).expect(status);
const lookPublic = (code, status = 200) => newClient().get(`/api/pages/invites/${code}`).expect(status);
const accept = (client, code, status = 200) => client.post(`/api/invites/${code}/accept`).expect(status);
const getFriends = async (client) => {
    const { body } = await client.get('/api/friends').expect(200);
    return Object.fromEntries(Object.entries(body).map(([list, people]) => [list, people.map(({ username }) => username)]));
};
const NOBODY = { friends: [], received: [], sent: [], newFriends: [] };
const signUp = async (inviteCode, email) => {
    signUps += 1;
    const username = `new${signUps}`;
    const count = emails.length;
    const { body } = await newClient().post('/api/users').send({ username, email: email ?? `${username}@example.com`, password: PASSWORD, inviteCode }).expect(201);
    return { username, body, email: emails[count] };
};
const verify = async (email, status = 200) => (await newClient().post('/api/users/verify-email').send({ token: getEmailToken(email) }).expect(status)).body;

test('each reader has one random code that stays the same until it is reset', async () => {
    const [code, again, other] = [await getCode(ann), await getCode(ann), await getCode(ben)];
    assert.match(code, /^[A-Za-z0-9]{12}$/);
    assert.equal(again, code);
    assert.notEqual(other, code);
    await newClient().get('/api/invites/mine').expect(401);
    await newClient().post('/api/invites/mine/reset').expect(401);
});

test('opening several pages at once still gives one code', async () => {
    const codes = await Promise.all(Array.from({ length: 6 }, () => getCode(ann)));
    assert.equal(new Set(codes).size, 1);
});

test('resetting stops the old link immediately, everywhere', async () => {
    const old = await getCode(ann);
    const code = await reset(ann);
    assert.notEqual(code, old);
    assert.equal(await getCode(ann), code);
    assert.deepEqual((await lookPublic(old, 404)).body, GONE);
    assert.deepEqual((await look(ben, old, 404)).body, GONE);
    assert.deepEqual((await accept(ben, old, 404)).body, GONE);
    assert.deepEqual(await getFriends(ben), NOBODY);
    await lookPublic(code);
});

test('a visitor only sees the username and picture', async () => {
    const code = await getCode(ann);
    assert.deepEqual((await lookPublic(code)).body, { username: 'ann', picture: null });
    await query("INSERT INTO profile_pictures (user_id, picture_id, image) VALUES (?, 'abcdabcdabcdabcd', 'x')", [ids.ann]);
    assert.deepEqual((await lookPublic(code)).body, { username: 'ann', picture: 'abcdabcdabcdabcd' });
});

test('codes that are wrong in any way are refused, including the wrong case', async () => {
    const code = await getCode(ann);
    const swapped = code.replace(/[a-z]/i, (letter) => (letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase()));
    if (swapped !== code) assert.deepEqual((await lookPublic(swapped, 404)).body, GONE);
    for (const wrong of ['x', 'AAAAAAAAAAAA', `${code}a`, "' OR 1=1 --", '%25', '%00']) {
        assert.deepEqual((await lookPublic(encodeURIComponent(wrong), 404)).body, GONE);
    }
});

test('opening a link never adds anyone; only the button does, and the inviter is told', async () => {
    const code = await getCode(ann);
    await lookPublic(code);
    assert.deepEqual((await look(ben, code)).body, { username: 'ann', picture: null, status: 'open' });
    await ben.get(`/api/invites/${code}/accept`).expect(404);
    assert.deepEqual(await getFriends(ben), NOBODY);

    assert.deepEqual((await accept(ben, code)).body, { username: 'ann', picture: null, status: 'friends' });
    assert.deepEqual(await getFriends(ben), { ...NOBODY, friends: ['ann'] });
    assert.deepEqual(await getFriends(ann), { ...NOBODY, friends: ['ben'], newFriends: ['ben'] });
    await ben.get('/api/readers/ann').expect(200);

    await ben.post('/api/friends/seen').send({ usernames: ['ann'] }).expect(204);
    assert.deepEqual((await getFriends(ann)).newFriends, ['ben']);
    await ann.post('/api/friends/seen').send({ usernames: ['ben'] }).expect(204);
    assert.deepEqual(await getFriends(ann), { ...NOBODY, friends: ['ben'] });
    for (const usernames of [undefined, [], 'ben', [{ a: 1 }]]) await ann.post('/api/friends/seen').send({ usernames }).expect(400);
});

test('accepting needs a login, and does not work from another website', async () => {
    const code = await getCode(ann);
    await accept(newClient(), code, 401);
    await ben.post(`/api/invites/${code}/accept`).set('Origin', 'https://evil.example').expect(403);
    await ann.post('/api/invites/mine/reset').set('Origin', 'https://evil.example').expect(403);
    assert.equal(await getCode(ann), code);
    assert.deepEqual(await getFriends(ben), NOBODY);
});

test('people who are already friends are told so, and nobody is notified again', async () => {
    const code = await getCode(ann);
    await accept(ben, code);
    await ann.post('/api/friends/seen').send({ usernames: ['ben'] }).expect(204);
    assert.equal((await look(ben, code)).body.status, 'friends');
    assert.equal((await accept(ben, code)).body.status, 'friends');
    assert.deepEqual(await getFriends(ann), { ...NOBODY, friends: ['ben'] });
});

test('your own link does nothing', async () => {
    const code = await getCode(ann);
    assert.equal((await look(ann, code)).body.status, 'yours');
    await accept(ann, code, 400);
    assert.deepEqual(await getFriends(ann), NOBODY);
});

for (const [name, sender, receiver] of [['the inviter', () => ann, 'ben'], ['the visitor', () => ben, 'ann']]) {
    test(`a request already sent by ${name} is accepted`, async () => {
        const code = await getCode(ann);
        await sender().post('/api/friends/requests').send({ username: receiver }).expect(201);
        assert.equal((await look(ben, code)).body.status, 'open');
        await accept(ben, code);
        assert.deepEqual(await getFriends(ben), { ...NOBODY, friends: ['ann'] });
        assert.deepEqual(await getFriends(ann), { ...NOBODY, friends: ['ben'], newFriends: ['ben'] });
    });
}

for (const [name, blocker, blocked] of [['the inviter', () => ann, 'ben'], ['the visitor', () => ben, 'ann']]) {
    test(`a block by ${name} looks exactly like a link that no longer works`, async () => {
        const code = await getCode(ann);
        await blocker().post('/api/blocks').send({ username: blocked }).expect(200);
        const unknown = await look(ben, 'AAAAAAAAAAAA', 404);
        assert.deepEqual((await look(ben, code, 404)).body, unknown.body);
        assert.deepEqual((await accept(ben, code, 404)).body, unknown.body);
        assert.deepEqual(await getFriends(ben), NOBODY);
    });
}

test('pressing the button many times, or both people at once, makes one friendship', async () => {
    const [annCode, benCode] = [await getCode(ann), await getCode(ben)];
    await Promise.all([accept(ben, annCode), accept(ann, benCode), accept(ben, annCode), accept(ann, benCode)]);
    assert.equal((await query('SELECT * FROM friendships')).length, 1);
});

test('signing up from an invite adds the friend once the email is verified on any device', async () => {
    const { username, email } = await signUp(await getCode(ann));
    assert.deepEqual(await getFriends(ann), NOBODY);

    assert.deepEqual((await verify(email)).invite, { isAdded: true, username: 'ann' });
    assert.deepEqual(await getFriends(ann), { ...NOBODY, friends: [username], newFriends: [username] });
    assert.deepEqual(await query('SELECT * FROM pending_invites'), []);
    assert.deepEqual(await getFriends(await logIn(username)), { ...NOBODY, friends: ['ann'] });
    await verify(email, 400);
});

test('the invite is kept when a new verification email is sent', async () => {
    const { username } = await signUp(await getCode(ann));
    const count = emails.length;
    await newClient().post('/api/users/resend-verification').send({ email: `${username}@example.com` }).expect(200);
    for (let i = 0; i < 100 && emails.length === count; i++) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal((await verify(emails[count])).invite.isAdded, true);
});

test('a link that was reset before the email was verified adds nobody, but the account still works', async () => {
    const { username, email } = await signUp(await getCode(ann));
    await reset(ann);
    assert.deepEqual((await verify(email)).invite, { isAdded: false, username: null });
    assert.deepEqual(await getFriends(await logIn(username)), NOBODY);
});

test('someone blocked before verifying their email is not added', async () => {
    const { username, email } = await signUp(await getCode(ann));
    const [{ user_id: newId }] = await query('SELECT user_id FROM users WHERE user_name = ?', [username]);
    await query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)', [ids.ann, newId]);
    assert.deepEqual((await verify(email)).invite, { isAdded: false, username: null });
    assert.deepEqual(await getFriends(ann), NOBODY);
});

test('signing up without an invite, or with a strange one, works as usual', async () => {
    for (const code of [undefined, '', { a: 1 }, 'x'.repeat(500)]) {
        assert.equal((await verify((await signUp(code)).email)).invite, null);
    }
    assert.equal((await verify((await signUp('AAAAAAAAAAAA')).email)).invite.isAdded, false);
});

test('signing up again with an email that has an account changes nothing and looks the same', async () => {
    const code = await getCode(ann);
    const known = await signUp(code, 'ben@example.com');
    const fresh = await signUp(code);
    assert.deepEqual(known.body, fresh.body);
    assert.doesNotMatch(known.email.html, /token=/);
    assert.equal((await query('SELECT * FROM pending_invites')).length, 1);
    assert.deepEqual(await getFriends(ben), NOBODY);
});

test('an expired account that signs up again uses the new invite', async () => {
    const email = 'returning@example.com';
    await signUp(await getCode(ben), email);
    await query("UPDATE users SET verification_token_expiry = '2020-01-01' WHERE user_name = ?", [`new${signUps}`]);
    const again = await signUp(await getCode(ann), email);
    assert.deepEqual((await verify(again.email)).invite, { isAdded: true, username: 'ann' });
    assert.deepEqual(await getFriends(ben), NOBODY);
});

test('an existing reader can log in and then use the link', async () => {
    const code = await getCode(ann);
    const cat = newClient();
    await cat.post('/api/users/login').send({ username: 'cat', password: PASSWORD }).expect(200);
    await accept(cat, code, 401);
    await cat.post('/api/users/login/verify').send({ code: getLoginCode() }).expect(200);
    await accept(cat, code);
    assert.deepEqual(await getFriends(cat), { ...NOBODY, friends: ['ann'] });
});

test('guessing codes is stopped for that connection only, without a ban', async () => {
    const code = await getCode(ann);
    const guesser = newClient();
    for (let i = 0; i < 25; i++) await guesser.get(`/api/pages/invites/${code}`).expect(200);
    for (let i = 0; i < 20; i++) await guesser.get(`/api/pages/invites/AAAAAAAAAA${String(i).padStart(2, '0')}`).expect(404);
    await guesser.get(`/api/pages/invites/${code}`).expect(429);
    await guesser.get('/api/pages/sitemap').expect(200);
    await lookPublic(code);

    const cat = await logIn('cat');
    for (let i = 0; i < 20; i++) await accept(cat, `BBBBBBBBBB${String(i).padStart(2, '0')}`, 404);
    await accept(cat, code, 429);
});

test('codes are left out of the logs', async (t) => {
    const lines = [];
    for (const method of ['log', 'warn']) t.mock.method(console, method, (line) => lines.push(String(line)));
    const code = await getCode(ann);
    process.env.LOGGING = 'on';
    try {
        await lookPublic(code);
        await accept(ben, code);
        await ben.post(`/api/invites/${code}/accept`).set('Origin', 'https://evil.example').expect(403);
        await getCode(ann);
    } finally {
        process.env.LOGGING = 'off';
    }
    const log = lines.join('\n');
    assert.ok(log.includes('/api/pages/invites/[code]') && log.includes('/api/invites/[code]/accept') && log.includes('/api/invites/mine'));
    assert.ok(!log.includes(code));
});

test('the one-time script brings an older database up to date', async () => {
    const getLayout = async () => {
        const layout = {};
        for (const table of ['invites', 'pending_invites', 'friendships']) {
            const rows = await query(`SHOW COLUMNS FROM ${table}`);
            layout[table] = rows.map(({ Field, Type, Null, Key }) => [Field, Type, Null, Key].join(' ')).sort();
        }
        return layout;
    };
    const script = path.join(__dirname, '../SQL Scripts/AddInvites.sql');
    if (!fs.existsSync(script)) return;
    const expected = await getLayout();
    await query('DROP TABLE invites; DROP TABLE pending_invites; ALTER TABLE friendships DROP COLUMN unseen_by;');
    await query(fs.readFileSync(script, 'utf8').replace(/^USE .*;$/m, ''));
    assert.deepEqual(await getLayout(), expected);
});
