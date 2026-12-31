const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setUp, query, newClient, createUser, logIn, createBook } = require('./helpers');
const { cleanJpeg } = require('../utils/jpeg');

const segment = (marker, data) => {
    const header = Buffer.from([0xFF, marker, 0, 0]);
    header.writeUInt16BE(data.length + 2, 2);
    return Buffer.concat([header, data]);
};
const frame = (width, height) => {
    const data = Buffer.alloc(15);
    data[0] = 8;
    data.writeUInt16BE(height, 1);
    data.writeUInt16BE(width, 3);
    return segment(0xC0, data);
};
const START = Buffer.from([0xFF, 0xD8]);
const JFIF = segment(0xE0, Buffer.from('JFIF'));
const SCAN = Buffer.concat([segment(0xDA, Buffer.alloc(10)), Buffer.alloc(200, 7), Buffer.from([0xFF, 0xD9])]);
const jpeg = (...parts) => Buffer.concat([START, JFIF, ...parts, SCAN]);
const PICTURE = jpeg(frame(256, 256));

let ann;
let ben;
let annId;

setUp(async () => {
    annId = (await createUser('ann')).userId;
    await createUser('ben');
    [ann, ben] = [await logIn('ann'), await logIn('ben')];
});

const upload = (client, data, type = 'image/jpeg') => client.put('/api/users/picture').set('Content-Type', type).send(data);
const getMyPictureId = async (client) => (await client.get('/api/users/userid').expect(200)).body.picture;

test('hidden details are removed, and anything that is not a small JPEG is refused', () => {
    const details = [segment(0xE1, Buffer.from('Exif GPS 49.28')), segment(0xE2, Buffer.from('profile')), segment(0xFE, Buffer.from('comment'))];
    assert.deepEqual(cleanJpeg(jpeg(...details, frame(256, 256))), PICTURE);

    const refused = {
        empty: Buffer.alloc(0),
        parsed: {},
        html: Buffer.from('<script>alert(1)</script>'),
        png: Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'),
        'too wide': jpeg(frame(513, 256)),
        'too tall': jpeg(frame(256, 65535)),
        'no height': jpeg(frame(256, 0)),
        'no frame': jpeg(),
        'two frames': jpeg(frame(256, 256), frame(256, 256)),
        'cut off': PICTURE.subarray(0, 12),
        'bad length': Buffer.concat([START, Buffer.from([0xFF, 0xE0, 0, 0, 0, 0])]),
        'length past the end': Buffer.concat([START, Buffer.from([0xFF, 0xE0, 0xFF, 0xFF, 0, 0])]),
    };
    for (const [name, data] of Object.entries(refused)) assert.equal(cleanJpeg(data), null, name);
});

test('a picture can be added, replaced and removed, and is unreadable in the database', async () => {
    assert.equal(await getMyPictureId(ann), null);
    await ann.get('/api/users/picture').expect(404);

    const { body } = await upload(ann, PICTURE).expect(200);
    assert.equal(await getMyPictureId(ann), body.picture);
    const saved = await ann.get('/api/users/picture').expect(200).expect('Content-Type', 'image/jpeg').expect('X-Content-Type-Options', 'nosniff').expect('Cross-Origin-Resource-Policy', 'same-site').expect('Cache-Control', /private/);
    assert.deepEqual(saved.body, PICTURE);
    const [row] = await query('SELECT image FROM profile_pictures WHERE user_id = ?', [annId]);
    assert.match(row.image, /^v1:/);
    assert.ok(!row.image.includes(PICTURE.toString('base64url').slice(0, 20)));

    const replaced = await upload(ann, jpeg(frame(100, 100))).expect(200);
    assert.notEqual(replaced.body.picture, body.picture);
    assert.equal((await query('SELECT * FROM profile_pictures')).length, 1);

    await ann.delete('/api/users/picture').expect(204);
    assert.equal(await getMyPictureId(ann), null);
    await ann.get('/api/users/picture').expect(404);
});

test('other files and large files are refused', async () => {
    await upload(ann, Buffer.from('<svg/>')).expect(400);
    await upload(ann, PICTURE, 'image/png').expect(400);
    await ann.put('/api/users/picture').send({ picture: 'x' }).expect(400);
    await upload(ann, Buffer.concat([PICTURE, Buffer.alloc(100 * 1024)])).expect(413);
    const large = Buffer.concat([PICTURE, Buffer.alloc(99 * 1024)]);
    await upload(ann, large).expect(200);
    assert.deepEqual((await ann.get('/api/users/picture').expect(200)).body, large);
});

test('anyone can see a picture, but only friends can open the profile', async () => {
    const visitor = newClient();
    await ann.delete('/api/users/picture').expect(204);
    await visitor.get('/api/readers/ann/picture').expect(404);
    await visitor.get('/api/readers/nobody/picture').expect(404);

    await upload(ann, PICTURE).expect(200);
    const picture = await getMyPictureId(ann);
    for (const client of [visitor, ben]) {
        assert.deepEqual((await client.get('/api/readers/ann/picture').expect(200).expect('Content-Type', 'image/jpeg')).body, PICTURE);
    }
    await visitor.get('/api/readers/ann').expect(401);
    await ben.get('/api/readers/ann').expect(404);

    await createBook('book1');
    await ann.post('/api/reviews').send({ bookId: 'book1', rating: 4, writtenReview: 'Good' }).expect(201);
    await ben.post('/api/reviews').send({ bookId: 'book1', rating: 3, writtenReview: 'Fine' }).expect(201);
    const reviews = (await visitor.get('/api/reviews?bookId=book1').expect(200)).body;
    assert.deepEqual(Object.fromEntries(reviews.map((review) => [review.user_name, review.picture])), { ann: picture, ben: null });

    await ann.post('/api/friends/requests').send({ username: 'ben' }).expect(201);
    assert.equal((await ben.get('/api/friends').expect(200)).body.received[0].picture, picture);
    await ben.put('/api/friends/requests/ann').expect(200);
    assert.deepEqual((await ben.get('/api/readers/ann').expect(200)).body, { username: 'ann', picture });
    assert.equal((await ben.get('/api/friends').expect(200)).body.friends[0].picture, picture);
});

test('a picture is deleted with its account', async () => {
    const { userId } = await createUser('leaving');
    await upload(await logIn('leaving'), PICTURE).expect(200);
    await query('DELETE FROM users WHERE user_id = ?', [userId]);
    assert.deepEqual(await query('SELECT * FROM profile_pictures WHERE user_id = ?', [userId]), []);
});
