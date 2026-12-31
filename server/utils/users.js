const connection = require('../config/db');
const { inTransaction } = require('./inTransaction');
const { createDataKey, getCurrentKeyPrefix, wrapDataKey, unwrapDataKey, encryptField, decryptField, getEmailIndex } = require('./encryption');

const PRIVATE_FIELDS = ['email', 'first_name', 'last_name'];

const decryptUser = (row) => {
    const dataKey = unwrapDataKey(row.data_key, row.user_id);
    const user = { ...row };
    for (const field of PRIVATE_FIELDS) {
        user[field] = decryptField(dataKey, row.user_id, field, row[field]);
    }
    return user;
};

const findUserByEmail = async (email) => {
    const [rows] = await connection.promise().query('SELECT * FROM users WHERE email_index = ?', [getEmailIndex(email)]);
    return rows.length > 0 ? decryptUser(rows[0]) : null;
};

const findUserById = async (userId) => {
    const [rows] = await connection.promise().query('SELECT * FROM users WHERE user_id = ?', [userId]);
    return rows.length > 0 ? decryptUser(rows[0]) : null;
};

const createUser = ({ username, email, hashedPassword, inviteCode = null }) => inTransaction(async (db) => {
    const [{ insertId: userId }] = await db.query(
        'INSERT INTO users (user_name, email_index, password) VALUES (?, ?, ?)',
        [username, getEmailIndex(email), hashedPassword]
    );
    const dataKey = createDataKey();
    await db.query(
        'UPDATE users SET email = ?, data_key = ? WHERE user_id = ?',
        [encryptField(dataKey, userId, 'email', email), wrapDataKey(dataKey, userId), userId]
    );
    if (inviteCode) {
        await db.query('INSERT INTO pending_invites (user_id, code) VALUES (?, ?)', [userId, inviteCode]);
    }
    return userId;
});

const updateNames = async (userId, { firstName, lastName }) => {
    const [rows] = await connection.promise().query('SELECT data_key FROM users WHERE user_id = ?', [userId]);
    if (rows.length === 0) return false;

    const dataKey = unwrapDataKey(rows[0].data_key, userId);
    const changes = { updated_at: new Date() };
    if (firstName !== undefined) changes.first_name = firstName ? encryptField(dataKey, userId, 'first_name', firstName) : null;
    if (lastName !== undefined) changes.last_name = lastName ? encryptField(dataKey, userId, 'last_name', lastName) : null;

    await connection.promise().query('UPDATE users SET ? WHERE user_id = ?', [changes, userId]);
    return true;
};

const encryptExistingUser = (row) => {
    const dataKey = createDataKey();
    const changes = { data_key: wrapDataKey(dataKey, row.user_id), email_index: row.email ? getEmailIndex(row.email) : null };
    for (const field of PRIVATE_FIELDS) {
        changes[field] = encryptField(dataKey, row.user_id, field, row[field]);
    }
    return changes;
};

const secureUsers = async () => {
    const db = connection.promise();
    const [rows] = await db.query('SELECT * FROM users WHERE data_key IS NULL OR data_key NOT LIKE ?', [`${getCurrentKeyPrefix()}%`]);

    for (const row of rows) {
        const changes = row.data_key
            ? { data_key: wrapDataKey(unwrapDataKey(row.data_key, row.user_id), row.user_id) }
            : encryptExistingUser(row);
        await db.query('UPDATE users SET ? WHERE user_id = ? AND data_key <=> ?', [changes, row.user_id, row.data_key]);
    }

    const [[sample]] = await db.query('SELECT * FROM users WHERE email_index IS NOT NULL LIMIT 1');
    if (sample && getEmailIndex(decryptUser(sample).email) !== sample.email_index) {
        throw new Error('EMAIL_INDEX_KEY does not match the key used for the saved emails');
    }
    return rows.length;
};

module.exports = { decryptUser, findUserByEmail, findUserById, createUser, updateNames, secureUsers };
