const { run, areFriends, handleErrors } = require('../utils/friends');
const { getCode, resetCode, findInviter, acceptInvite } = require('../utils/invites');

const NOT_FOUND = { code: 'page_not_found', message: 'This invite link doesn’t work anymore.' };

const toPublicInviter = ({ username, picture }) => ({ username, picture });

const isBlocked = async (userId, otherId) => {
    const rows = await run(
        'SELECT 1 FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)',
        [userId, otherId, otherId, userId]
    );
    return rows.length > 0;
};

exports.getPublicInvite = handleErrors(async (req, res) => {
    const inviter = await findInviter(req.params.code);
    return inviter ? res.status(200).json(toPublicInviter(inviter)) : res.status(404).json(NOT_FOUND);
});

exports.getMyInvite = handleErrors(async (req, res) => res.status(200).json({ code: await getCode(req.user.userId) }));

exports.resetMyInvite = handleErrors(async (req, res) => res.status(200).json({ code: await resetCode(req.user.userId) }));

exports.getInvite = handleErrors(async (req, res) => {
    const { userId } = req.user;
    const inviter = await findInviter(req.params.code);
    if (!inviter || await isBlocked(userId, inviter.userId)) {
        return res.status(404).json(NOT_FOUND);
    }
    const status = inviter.userId === userId ? 'yours' : await areFriends(userId, inviter.userId) ? 'friends' : 'open';
    return res.status(200).json({ ...toPublicInviter(inviter), status });
});

exports.acceptInvite = handleErrors(async (req, res) => {
    const { status, inviter } = await acceptInvite(req.user.userId, req.params.code);
    if (status === 'not_found') {
        return res.status(404).json(NOT_FOUND);
    }
    if (status === 'yours') {
        return res.status(400).json({ message: 'This is your own invite link.' });
    }
    return res.status(200).json({ ...toPublicInviter(inviter), status: 'friends' });
});
