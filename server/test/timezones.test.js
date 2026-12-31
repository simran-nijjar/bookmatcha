process.env.TZ = 'America/Vancouver';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, createUser, logIn, createBook } = require('./helpers');

setUp();

const isAbout = (text, time) => Math.abs(new Date(`${text.replace(' ', 'T')}Z`) - time) < 60 * 1000;

test('times are saved and sent in UTC, wherever the server runs', async () => {
    assert.notEqual(new Date().getTimezoneOffset(), 0);
    const { userId } = await createUser('traveller');
    const client = await logIn('traveller');
    await createBook('trip');
    await client.post('/api/reviews').send({ bookId: 'trip', rating: 4 }).expect(201);
    await client.put('/api/reviews').send({ bookId: 'trip', rating: 5 }).expect(200);

    const [saved] = await query(`
        SELECT CAST(r.created_at AS CHAR) AS created, CAST(r.updated_at AS CHAR) AS updated, CAST(s.expires_at AS CHAR) AS expires
        FROM reviews r INNER JOIN sessions s ON s.user_id = r.user_id WHERE r.user_id = ?`, [userId]);
    assert.ok(isAbout(saved.created, Date.now()), saved.created);
    assert.ok(isAbout(saved.updated, Date.now()), saved.updated);
    assert.ok(isAbout(saved.expires, Date.now() + 7 * 24 * 60 * 60 * 1000), saved.expires);

    const [review] = (await client.get('/api/reviews/user').expect(200)).body;
    assert.match(review.created_at, /Z$/);
    assert.ok(Math.abs(new Date(review.created_at) - Date.now()) < 60 * 1000, review.created_at);
});
