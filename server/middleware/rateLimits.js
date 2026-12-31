const { rateLimit } = require('express-rate-limit');
const { reportAbuse } = require('./security');
const { logWarning } = require('../utils/log');

const MINUTE = 60 * 1000;

const createLimiter = ({ name, countsTowardBan = true, ...options }) => rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please try again later.' },
    handler: (req, res, next, { statusCode, message }) => {
        if (countsTowardBan) {
            reportAbuse(req, 'rate.limited', { limiter: name });
        } else {
            logWarning('rate.limited', { ip: req.ip, limiter: name });
        }
        res.status(statusCode).json(message);
    },
    ...options,
});

const loginLimiter = createLimiter({ name: 'login', windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true });
const passwordLimiter = createLimiter({ name: 'password', windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true });
const emailLimiter = createLimiter({ name: 'email', windowMs: 60 * MINUTE, limit: 5 });
const registerLimiter = createLimiter({ name: 'register', windowMs: 60 * MINUTE, limit: 10 });
const codeLimiter = createLimiter({ name: 'code', windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true });
const codeEmailLimiter = createLimiter({ name: 'codeEmail', windowMs: 60 * MINUTE, limit: 20 });
const searchLimiter = createLimiter({ name: 'search', windowMs: MINUTE, limit: 60, countsTowardBan: false });
const apiLimiter = createLimiter({ name: 'api', windowMs: MINUTE, limit: 300 });
const pageLimiter = createLimiter({ name: 'page', windowMs: MINUTE, limit: 120, countsTowardBan: false });
const writeLimiter = createLimiter({ name: 'write', windowMs: MINUTE, limit: 60, countsTowardBan: false, skip: (req) => req.method === 'GET' });
const friendRequestLimiter = createLimiter({ name: 'friendRequest', windowMs: 60 * MINUTE, limit: 30, countsTowardBan: false, keyGenerator: (req) => `user:${req.user.userId}` });
const pictureLimiter = createLimiter({ name: 'picture', windowMs: 60 * MINUTE, limit: 30, countsTowardBan: false, keyGenerator: (req) => `user:${req.user.userId}` });
const inviteLimiter = createLimiter({ name: 'invite', windowMs: 15 * MINUTE, limit: 20, countsTowardBan: false, skipSuccessfulRequests: true, requestWasSuccessful: (req, res) => res.statusCode !== 404 });
const inviteResetLimiter = createLimiter({ name: 'inviteReset', windowMs: 60 * MINUTE, limit: 20, countsTowardBan: false, keyGenerator: (req) => `user:${req.user.userId}` });
const importLimiter = createLimiter({ name: 'import', windowMs: 60 * MINUTE, limit: 10, countsTowardBan: false, keyGenerator: (req) => `user:${req.user.userId}` });

module.exports = { loginLimiter, passwordLimiter, emailLimiter, registerLimiter, codeLimiter, codeEmailLimiter, searchLimiter, apiLimiter, pageLimiter, writeLimiter, friendRequestLimiter, pictureLimiter, inviteLimiter, inviteResetLimiter, importLimiter };
