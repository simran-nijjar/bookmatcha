const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, createUser } = require('./helpers');

let ann;
let ben;

setUp(async () => {
    ann = await createUser('ann');
    ben = await createUser('ben');
});

test('two people can only have one friendship, and deleting an account removes it and its blocks', async () => {
    const pair = [ann.userId, ben.userId].sort((a, b) => a - b);
    const addFriendship = (requestedBy) => query('INSERT INTO friendships (user_low_id, user_high_id, requested_by) VALUES (?, ?, ?)', [...pair, requestedBy]);

    await addFriendship(ann.userId);
    await assert.rejects(addFriendship(ben.userId), { code: 'ER_DUP_ENTRY' });
    await query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?), (?, ?)', [ann.userId, ben.userId, ben.userId, ann.userId]);

    await query('DELETE FROM users WHERE user_id = ?', [ben.userId]);
    assert.deepEqual(await query('SELECT * FROM friendships'), []);
    assert.deepEqual(await query('SELECT * FROM user_blocks'), []);
});
