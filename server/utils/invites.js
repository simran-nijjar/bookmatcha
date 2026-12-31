const crypto = require('crypto');
const { run, getPair, lockPair, getBlockers } = require('./friends');
const { inTransaction } = require('./inTransaction');

const CODE_LENGTH = 12;
const CODE_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CODE_PATTERN = new RegExp(`^[A-Za-z0-9]{${CODE_LENGTH}}$`);

const INVITER_QUERY = `
    SELECT u.user_id AS userId, u.user_name AS username, p.picture_id AS picture
    FROM invites i
    INNER JOIN users u ON u.user_id = i.user_id
    LEFT JOIN profile_pictures p ON p.user_id = u.user_id
    WHERE i.code = ? AND u.is_verified = TRUE
`;

const createCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_CHARACTERS[crypto.randomInt(CODE_CHARACTERS.length)]).join('');

const isInviteCode = (code) => typeof code === 'string' && CODE_PATTERN.test(code);

const saveCode = (userId, onExisting) => inTransaction(async (db) => {
    const [user] = await run('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [userId], db);
    if (!user) return null;
    await run(`INSERT INTO invites (user_id, code) VALUES (?, ?) ON DUPLICATE KEY UPDATE ${onExisting}`, [userId, createCode()], db);
    const [invite] = await run('SELECT code FROM invites WHERE user_id = ? FOR UPDATE', [userId], db);
    return invite.code;
});

const getCode = async (userId) => {
    const [invite] = await run('SELECT code FROM invites WHERE user_id = ?', [userId]);
    return invite?.code ?? saveCode(userId, 'user_id = user_id');
};

const resetCode = (userId) => saveCode(userId, 'code = VALUES(code), created_at = CURRENT_TIMESTAMP');

const findInviter = async (code) => {
    if (!isInviteCode(code)) return null;
    const [inviter] = await run(INVITER_QUERY, [code]);
    return inviter ?? null;
};

const acceptInvite = async (userId, code) => {
    const inviter = await findInviter(code);
    if (!inviter) return { status: 'not_found' };
    if (inviter.userId === userId) return { status: 'yours' };

    const status = await inTransaction(async (db) => {
        const pair = getPair(userId, inviter.userId);
        if (!await lockPair(db, pair)) return 'not_found';

        const [invite] = await run('SELECT user_id FROM invites WHERE user_id = ? AND code = ? FOR UPDATE', [inviter.userId, code], db);
        if (!invite || (await getBlockers(db, userId, inviter.userId)).length > 0) return 'not_found';

        const [friendship] = await run('SELECT status FROM friendships WHERE user_low_id = ? AND user_high_id = ? FOR UPDATE', pair, db);
        if (friendship?.status === 'accepted') return 'friends';

        await run(
            `INSERT INTO friendships (user_low_id, user_high_id, requested_by, status, accepted_at, unseen_by)
             VALUES (?, ?, ?, 'accepted', CURRENT_TIMESTAMP, ?)
             ON DUPLICATE KEY UPDATE status = 'accepted', accepted_at = CURRENT_TIMESTAMP, unseen_by = VALUES(unseen_by)`,
            [...pair, userId, inviter.userId],
            db
        );
        return 'accepted';
    });
    return { status, inviter };
};

const acceptPendingInvite = async (userId) => {
    const [pending] = await run('SELECT code FROM pending_invites WHERE user_id = ?', [userId]);
    if (!pending) return null;

    const { status, inviter } = await acceptInvite(userId, pending.code);
    await run('DELETE FROM pending_invites WHERE user_id = ?', [userId]);
    const isAdded = ['accepted', 'friends'].includes(status);
    return { isAdded, username: isAdded ? inviter.username : null };
};

module.exports = { isInviteCode, getCode, resetCode, findInviter, acceptInvite, acceptPendingInvite };
