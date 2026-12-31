const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { sendCode, checkCode } = require('../utils/twoFactor');
const { startSession } = require('../utils/sessions');
const { reportAbuse } = require('../middleware/security');
const { logInfo } = require('../utils/log');
const { decryptUser, findUserById } = require('../utils/users');

const PENDING_COOKIE = 'pendingLogin';
const PENDING_LENGTH_MS = 30 * 60 * 1000;

const CODE_ERRORS = {
    wrong: 'That code is not correct. Please try again.',
    expired: 'That code no longer works. Please request a new one.',
};
const LIMIT_MESSAGE = 'Too many codes requested. Please try again in an hour.';
const LOGIN_AGAIN_MESSAGE = 'Your login took too long. Please log in again.';

const getPendingSecret = () => `${process.env.REFRESH_SECRET}:pending-login`;

const getPasswordMark = (user) => crypto.createHmac('sha256', getPendingSecret()).update(user.password).digest('hex');

const getCookieOptions = () => {
    const isProduction = process.env.NODE_ENV === 'production';
    return { httpOnly: true, secure: isProduction, sameSite: isProduction ? 'Strict' : 'Lax', path: '/api/users/login' };
};

const getPendingUser = async (req) => {
    let pending;
    try {
        pending = jwt.verify(req.cookies[PENDING_COOKIE], getPendingSecret());
    } catch {
        return null;
    }
    const user = await findUserById(pending.pendingUserId);
    return user && getPasswordMark(user) === pending.passwordMark ? user : null;
};

const handleErrors = (handler) => async (req, res) => {
    try {
        await handler(req, res);
    } catch (error) {
        console.error('Two-factor error:', error.message);
        res.status(500).json({ message: 'Something went wrong. Please try again later.' });
    }
};

exports.startTwoFactorLogin = handleErrors(async (req, res) => {
    const user = decryptUser(req.loginUser);
    const { status, resendIn, email } = await sendCode(user, 'login');

    if (status === 'limit') {
        return res.status(429).json({ message: LIMIT_MESSAGE });
    }

    const token = jwt.sign({ pendingUserId: user.user_id, passwordMark: getPasswordMark(user) }, getPendingSecret(), { expiresIn: PENDING_LENGTH_MS / 1000 });
    res.cookie(PENDING_COOKIE, token, { ...getCookieOptions(), maxAge: PENDING_LENGTH_MS });
    return res.status(200).json({ email, resendIn });
});

exports.resendLoginCode = handleErrors(async (req, res) => {
    const user = await getPendingUser(req);
    if (!user) {
        return res.status(401).json({ message: LOGIN_AGAIN_MESSAGE });
    }

    const { status, resendIn } = await sendCode(user, 'login');
    if (status === 'limit') {
        return res.status(429).json({ message: LIMIT_MESSAGE });
    }
    if (status === 'wait') {
        return res.status(429).json({ message: `Please wait ${resendIn} seconds before requesting another code.`, resendIn });
    }
    return res.status(200).json({ resendIn });
});

exports.verifyLoginCode = handleErrors(async (req, res) => {
    const user = await getPendingUser(req);
    if (!user) {
        return res.status(401).json({ message: LOGIN_AGAIN_MESSAGE });
    }

    const result = await checkCode(user.user_id, 'login', req.body.code);
    if (result !== 'correct') {
        reportAbuse(req, 'login.wrong_code', { userId: user.user_id });
        return res.status(400).json({ message: CODE_ERRORS[result] });
    }

    await startSession(res, user.user_id);
    logInfo('login.success', { ip: req.ip, userId: user.user_id });
    res.clearCookie(PENDING_COOKIE, getCookieOptions());
    return res.status(200).json({ message: 'Logged in successfully' });
});
