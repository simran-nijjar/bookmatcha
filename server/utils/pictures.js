const crypto = require('crypto');
const { run } = require('./friends');
const { unwrapDataKey, encryptField, decryptBytes } = require('./encryption');

const FIELD = 'picture';

const getPictureId = async (userId) => {
    const [picture] = await run('SELECT picture_id AS pictureId FROM profile_pictures WHERE user_id = ?', [userId]);
    return picture?.pictureId ?? null;
};

const getPicture = async (userId) => {
    const [row] = await run('SELECT p.image, u.data_key AS dataKey FROM profile_pictures p INNER JOIN users u ON u.user_id = p.user_id WHERE p.user_id = ?', [userId]);
    return row ? decryptBytes(unwrapDataKey(row.dataKey, userId), userId, FIELD, row.image) : null;
};

const savePicture = async (userId, image) => {
    const [user] = await run('SELECT data_key AS dataKey FROM users WHERE user_id = ?', [userId]);
    if (!user) return null;

    const pictureId = crypto.randomBytes(8).toString('hex');
    await run(
        'INSERT INTO profile_pictures (user_id, picture_id, image) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE picture_id = VALUES(picture_id), image = VALUES(image), updated_at = CURRENT_TIMESTAMP',
        [userId, pictureId, encryptField(unwrapDataKey(user.dataKey, userId), userId, FIELD, image)]
    );
    return pictureId;
};

const deletePicture = (userId) => run('DELETE FROM profile_pictures WHERE user_id = ?', [userId]);

const sendPicture = (res, image) => {
    if (!image) {
        return res.status(404).json({ message: 'Picture not found.' });
    }
    return res.status(200).set({
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=86400',
        'Cross-Origin-Resource-Policy': 'same-site',
    }).send(image);
};

module.exports = { getPictureId, getPicture, savePicture, deletePicture, sendPicture };
