const connection = require('../config/db');
const { isValidUsername } = require('./validation');
const { logError } = require('./log');

const run = async (sql, values, db = connection.promise()) => (await db.query(sql, values))[0];

const getPair = (userId, otherId) => (userId < otherId ? [userId, otherId] : [otherId, userId]);

const lockPair = async (db, pair) => {
    const rows = await run('SELECT user_id FROM users WHERE user_id IN (?) ORDER BY user_id FOR UPDATE', [pair], db);
    return rows.length === pair.length;
};

const getBlockers = async (db, userId, otherId) => {
    const rows = await run(
        'SELECT blocker_id AS blockerId FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) FOR UPDATE',
        [userId, otherId, otherId, userId],
        db
    );
    return rows.map(({ blockerId }) => blockerId);
};

const findReader = async (username) => {
    if (!isValidUsername(username)) return null;
    const [reader] = await run('SELECT user_id AS userId, user_name AS username FROM users WHERE user_name = ? AND is_verified = TRUE', [username]);
    return reader ?? null;
};

const areFriends = async (userId, otherId) => {
    const rows = await run(
        "SELECT 1 FROM friendships WHERE user_low_id = ? AND user_high_id = ? AND status = 'accepted'",
        getPair(userId, otherId)
    );
    return rows.length > 0;
};

const handleErrors = (handler) => async (req, res) => {
    try {
        await handler(req, res);
    } catch (error) {
        logError('friends.failed', { code: error.code, message: error.message });
        res.status(500).json({ message: 'Something went wrong. Please try again later.' });
    }
};

module.exports = { run, getPair, lockPair, getBlockers, findReader, areFriends, handleErrors };
