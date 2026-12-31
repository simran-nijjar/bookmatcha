const { run, getPair, findReader, handleErrors } = require('../utils/friends');
const { inTransaction } = require('../utils/inTransaction');

const READER_NOT_FOUND = 'No reader found with that username.';
const REQUEST_NOT_FOUND = 'Friend request not found.';

const FRIENDSHIPS_QUERY = `
    SELECT u.user_name AS username, f.status, f.requested_by AS requestedBy, f.created_at AS createdAt, f.accepted_at AS acceptedAt, p.picture_id AS picture
    FROM friendships f
    INNER JOIN users u ON u.user_id = IF(f.user_low_id = ?, f.user_high_id, f.user_low_id)
    LEFT JOIN profile_pictures p ON p.user_id = u.user_id AND f.status = 'accepted'
    WHERE f.user_low_id = ? OR f.user_high_id = ?
    ORDER BY u.user_name
`;

const lockPair = async (db, pair) => {
    const rows = await run('SELECT user_id FROM users WHERE user_id IN (?) ORDER BY user_id FOR UPDATE', [pair], db);
    return rows.length === pair.length;
};

const requestFriend = (userId, readerId) => inTransaction(async (db) => {
    const pair = getPair(userId, readerId);
    if (!await lockPair(db, pair)) return 'not_found';

    const blocks = await run(
        'SELECT blocker_id AS blockerId FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) FOR UPDATE',
        [userId, readerId, readerId, userId],
        db
    );
    if (blocks.some(({ blockerId }) => blockerId === readerId)) return 'not_found';
    if (blocks.length > 0) return 'blocked';

    const [friendship] = await run('SELECT status, requested_by AS requestedBy FROM friendships WHERE user_low_id = ? AND user_high_id = ? FOR UPDATE', pair, db);
    if (!friendship) {
        await run('INSERT INTO friendships (user_low_id, user_high_id, requested_by) VALUES (?, ?, ?)', [...pair, userId], db);
        return 'pending';
    }
    if (friendship.status === 'accepted') return 'already_friends';
    if (friendship.requestedBy === userId) return 'already_sent';

    await run("UPDATE friendships SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE user_low_id = ? AND user_high_id = ?", pair, db);
    return 'accepted';
});

const REQUEST_ERRORS = {
    not_found: [404, READER_NOT_FOUND],
    blocked: [409, 'You’ve blocked this reader. Unblock them to send a request.'],
    already_friends: [409, 'You’re already friends.'],
    already_sent: [409, 'You’ve already sent this reader a request.'],
};

exports.getFriends = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const rows = await run(FRIENDSHIPS_QUERY, [userId, userId, userId]);
    const pending = rows.filter(({ status }) => status === 'pending');
    const toRequest = ({ username, createdAt }) => ({ username, createdAt });

    return res.status(200).json({
        friends: rows.filter(({ status }) => status === 'accepted').map(({ username, acceptedAt, picture }) => ({ username, acceptedAt, picture })),
        received: pending.filter(({ requestedBy }) => requestedBy !== userId).map(toRequest),
        sent: pending.filter(({ requestedBy }) => requestedBy === userId).map(toRequest),
    });
});

exports.sendRequest = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const reader = await findReader(req.body.username);
    if (!reader) {
        return res.status(404).json({ message: READER_NOT_FOUND });
    }
    if (reader.userId === userId) {
        return res.status(400).json({ message: 'You can’t add yourself as a friend.' });
    }

    const result = await requestFriend(userId, reader.userId);
    if (REQUEST_ERRORS[result]) {
        const [status, message] = REQUEST_ERRORS[result];
        return res.status(status).json({ message });
    }
    return res.status(result === 'pending' ? 201 : 200).json({ username: reader.username, status: result });
});

exports.acceptRequest = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const reader = await findReader(req.params.username);
    const { affectedRows } = reader ? await run(
        "UPDATE friendships SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP WHERE user_low_id = ? AND user_high_id = ? AND status = 'pending' AND requested_by = ?",
        [...getPair(userId, reader.userId), reader.userId]
    ) : { affectedRows: 0 };

    if (affectedRows === 0) {
        return res.status(404).json({ message: REQUEST_NOT_FOUND });
    }
    return res.status(200).json({ username: reader.username, status: 'accepted' });
});

const removeFriendship = (status, notFoundMessage) => handleErrors(async (req, res) => {
    const reader = await findReader(req.params.username);
    const { affectedRows } = reader ? await run(
        'DELETE FROM friendships WHERE user_low_id = ? AND user_high_id = ? AND status = ?',
        [...getPair(req.user.userId, reader.userId), status]
    ) : { affectedRows: 0 };

    if (affectedRows === 0) {
        return res.status(404).json({ message: notFoundMessage });
    }
    return res.status(204).end();
});

exports.removeRequest = removeFriendship('pending', REQUEST_NOT_FOUND);
exports.removeFriend = removeFriendship('accepted', 'Friend not found.');

exports.getBlocks = handleErrors(async (req, res) => {
    const blocks = await run(
        'SELECT u.user_name AS username, b.created_at AS createdAt FROM user_blocks b INNER JOIN users u ON u.user_id = b.blocked_id WHERE b.blocker_id = ? ORDER BY u.user_name',
        [req.user.userId]
    );
    return res.status(200).json(blocks);
});

exports.addBlock = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const reader = await findReader(req.body.username);
    if (!reader) {
        return res.status(404).json({ message: READER_NOT_FOUND });
    }
    if (reader.userId === userId) {
        return res.status(400).json({ message: 'You can’t block yourself.' });
    }

    const isBlocked = await inTransaction(async (db) => {
        const pair = getPair(userId, reader.userId);
        if (!await lockPair(db, pair)) return false;
        await run('DELETE FROM friendships WHERE user_low_id = ? AND user_high_id = ?', pair, db);
        await run('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE blocker_id = blocker_id', [userId, reader.userId], db);
        return true;
    });
    if (!isBlocked) {
        return res.status(404).json({ message: READER_NOT_FOUND });
    }
    return res.status(200).json({ username: reader.username });
});

exports.removeBlock = handleErrors(async (req, res) => {
    const reader = await findReader(req.params.username);
    const { affectedRows } = reader
        ? await run('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?', [req.user.userId, reader.userId])
        : { affectedRows: 0 };

    if (affectedRows === 0) {
        return res.status(404).json({ message: 'You haven’t blocked this reader.' });
    }
    return res.status(204).end();
});
