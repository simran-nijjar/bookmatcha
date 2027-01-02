const { beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, createUser, logIn, createBook, getShelf } = require('./helpers');

const NOT_FOUND = { message: 'No reader found with that username.' };
let ann;
let ben;
let cat;
let annId;
let benId;

setUp(async () => {
    annId = (await createUser('ann')).userId;
    benId = (await createUser('ben')).userId;
    await createUser('cat');
    const { userId } = await createUser('newcomer');
    await query('UPDATE users SET is_verified = FALSE WHERE user_id = ?', [userId]);
    [ann, ben, cat] = [await logIn('ann'), await logIn('ben'), await logIn('cat')];
});

beforeEach(async () => {
    await query('DELETE FROM friendships');
    await query('DELETE FROM user_blocks');
});

const send = (client, username) => client.post('/api/friends/requests').send({ username });
const block = (client, username) => client.post('/api/blocks').send({ username });
const getNames = async (client) => {
    const { body } = await client.get('/api/friends').expect(200);
    return Object.fromEntries(Object.entries(body).map(([list, people]) => [list, people.map(({ username }) => username)]));
};
const NOBODY = { friends: [], received: [], sent: [], newFriends: [] };

test('a request can be sent, seen by both people, and accepted by the person who received it', async () => {
    assert.deepEqual((await send(ann, 'ben').expect(201)).body, { username: 'ben', status: 'pending' });
    assert.deepEqual(await getNames(ann), { ...NOBODY, sent: ['ben'] });
    assert.deepEqual(await getNames(ben), { ...NOBODY, received: ['ann'] });
    assert.deepEqual(await getNames(cat), NOBODY);

    await ann.put('/api/friends/requests/ben').expect(404);
    await cat.put('/api/friends/requests/ann').expect(404);
    await cat.delete('/api/friends/requests/ann').expect(404);
    await ann.delete('/api/friends/ben').expect(404);

    await ben.put('/api/friends/requests/ann').expect(200);
    await ben.put('/api/friends/requests/ann').expect(404);
    assert.deepEqual(await getNames(ann), { ...NOBODY, friends: ['ben'] });
    assert.deepEqual(await getNames(ben), { ...NOBODY, friends: ['ann'] });
});

test('the friends list only contains usernames and dates', async () => {
    await send(ann, 'ben');
    await send(cat, 'ann');
    await ben.put('/api/friends/requests/ann').expect(200);
    const { friends, received } = (await ann.get('/api/friends').expect(200)).body;
    assert.deepEqual(friends.map(Object.keys), [['username', 'acceptedAt', 'picture']]);
    assert.deepEqual(received.map(Object.keys), [['username', 'createdAt', 'picture']]);
    assert.ok(Math.abs(Date.now() - new Date(friends[0].acceptedAt)) < 60000);
});

test('a request can be declined or cancelled, and a friend can be removed by either person', async () => {
    await send(ann, 'ben').expect(201);
    await ben.delete('/api/friends/requests/ann').expect(204);
    assert.deepEqual(await getNames(ann), NOBODY);

    await send(ann, 'ben').expect(201);
    await ann.delete('/api/friends/requests/ben').expect(204);
    assert.deepEqual(await getNames(ben), NOBODY);

    for (const [client, other] of [[ann, 'ben'], [ben, 'ann']]) {
        await send(ann, 'ben').expect(201);
        await ben.put('/api/friends/requests/ann').expect(200);
        await ann.delete('/api/friends/requests/ben').expect(404);
        await client.delete(`/api/friends/${other}`).expect(204);
        assert.deepEqual([await getNames(ann), await getNames(ben)], [NOBODY, NOBODY]);
    }
});

test('requesting someone who already asked you makes you friends', async () => {
    await send(ann, 'ben').expect(201);
    assert.deepEqual((await send(ben, 'ann').expect(200)).body, { username: 'ann', status: 'accepted' });
    assert.deepEqual(await getNames(ann), { ...NOBODY, friends: ['ben'] });
});

test('two requests at the same moment make one friendship', async () => {
    for (let i = 0; i < 5; i++) {
        await query('DELETE FROM friendships');
        const responses = await Promise.all([send(ann, 'ben'), send(ben, 'ann')]);
        assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 201]);
        assert.deepEqual((await query('SELECT status FROM friendships')).map(({ status }) => status), ['accepted']);
    }
});

test('a request and a block at the same moment never leave a request behind', async () => {
    for (let i = 0; i < 5; i++) {
        await query('DELETE FROM user_blocks');
        const [, blocked] = await Promise.all([send(ben, 'ann'), block(ann, 'ben')]);
        assert.equal(blocked.status, 200);
        assert.deepEqual(await query('SELECT * FROM friendships'), []);
    }
});

test('requests to yourself, repeats and existing friends are refused', async () => {
    await send(ann, 'ann').expect(400);
    await block(ann, 'ann').expect(400);
    await send(ann, 'ben').expect(201);
    await send(ann, 'ben').expect(409);
    await ben.put('/api/friends/requests/ann').expect(200);
    await send(ann, 'ben').expect(409);
    await send(ben, 'ann').expect(409);
});

test('blocking removes the friendship, and looks the same as a username that does not exist', async () => {
    await send(ann, 'ben').expect(201);
    await ben.put('/api/friends/requests/ann').expect(200);
    await block(ann, 'ben').expect(200);
    await block(ann, 'ben').expect(200);
    assert.deepEqual([await getNames(ann), await getNames(ben)], [NOBODY, NOBODY]);
    assert.deepEqual((await ann.get('/api/blocks').expect(200)).body.map(({ username }) => username), ['ben']);
    assert.deepEqual((await ben.get('/api/blocks').expect(200)).body, []);

    for (const username of ['ann', 'nobody', 'newcomer', '', undefined, { user_name: 'cat' }, ['cat'], "x' OR '1'='1"]) {
        assert.deepEqual((await send(ben, username).expect(404)).body, NOT_FOUND);
    }
    await send(ann, 'ben').expect(409);

    await ben.delete('/api/blocks/ann').expect(404);
    await ann.delete('/api/blocks/ben').expect(204);
    await send(ben, 'ann').expect(201);
});

test('too many requests in an hour are refused, without slowing down anyone else', async () => {
    await createUser('eager');
    const eager = await logIn('eager');
    for (let i = 0; i < 30; i++) await send(eager, 'nobody').expect(404);
    await send(eager, 'ann').expect(429);
    await eager.get('/api/friends').expect(200);
    await send(cat, 'ann').expect(201);
});

test('two people can only have one friendship, and deleting an account removes it and its blocks', async () => {
    const pair = [annId, benId].sort((a, b) => a - b);
    const addFriendship = (requestedBy) => query('INSERT INTO friendships (user_low_id, user_high_id, requested_by) VALUES (?, ?, ?)', [...pair, requestedBy]);

    await addFriendship(annId);
    await assert.rejects(addFriendship(benId), { code: 'ER_DUP_ENTRY' });
    await query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?), (?, ?)', [annId, benId, benId, annId]);

    await query('DELETE FROM users WHERE user_id = ?', [benId]);
    assert.deepEqual(await query('SELECT * FROM friendships'), []);
    assert.deepEqual(await query('SELECT * FROM user_blocks'), []);
});

test('the friends page list is searched, sorted and split into pages on the server', async () => {
    const names = Array.from({ length: 30 }, (_, i) => `pal${String(i).padStart(2, '0')}`);
    const ids = [];
    for (const name of names) ids.push((await createUser(name)).userId);
    await query("INSERT INTO friendships (user_low_id, user_high_id, requested_by, status, accepted_at) VALUES ?", [ids.map((id) => [annId, id, annId, 'accepted', new Date()])]);
    await createUser('pending');
    await send(ann, 'pending').expect(201);
    await createBook('dune');
    const reader = await logIn('pal27');
    const { shelf_id: shelfId } = await getShelf(reader, 'reading');
    await reader.post('/api/user-books').send({ bookId: 'dune', shelfId }).expect(200);

    const list = async (params) => (await ann.get('/api/friends/list').query(params).expect(200)).body;
    const getList = async (params) => (await list(params)).friends.map(({ username }) => username);
    const first = await list({});
    assert.equal(first.total, 30);
    assert.equal(first.friends.length, 24);
    assert.deepEqual(first.friends[0], { username: 'pal27', picture: null, reading: { title: 'Title dune', author: 'Ann Author', imageLink: null } });
    assert.deepEqual(first.friends[1], { username: 'pal00', picture: null, reading: null });
    assert.deepEqual([...await getList({}), ...await getList({ offset: 24 })].sort(), names);
    assert.deepEqual(await getList({ sort: 'name', offset: 12, limit: 12 }), names.slice(12, 24));
    assert.equal((await getList({ limit: 5000 })).length, 24);
    assert.deepEqual(await list({ search: ' PAL29 ' }), { total: 1, friends: [{ username: 'pal29', picture: null, reading: null }] });
    for (const search of ['pending', '%', 'nobody']) assert.deepEqual(await list({ search }), { total: 0, friends: [] });
    assert.deepEqual((await cat.get('/api/friends/list').expect(200)).body, { total: 0, friends: [] });

    const { friendCount, friends, sent } = (await ann.get('/api/friends?summary=1').expect(200)).body;
    assert.deepEqual([friendCount, friends, sent.length], [30, undefined, 1]);
});
