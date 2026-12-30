const { rateLimit } = require('express-rate-limit');

const MINUTE = 60 * 1000;

const createLimiter = (options) => rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please try again later.' },
    ...options,
});

const loginLimiter = createLimiter({ windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true });
const passwordLimiter = createLimiter({ windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true });
const emailLimiter = createLimiter({ windowMs: 60 * MINUTE, limit: 5 });
const registerLimiter = createLimiter({ windowMs: 60 * MINUTE, limit: 10 });
const codeLimiter = createLimiter({ windowMs: 15 * MINUTE, limit: 10, skipSuccessfulRequests: true });
const codeEmailLimiter = createLimiter({ windowMs: 60 * MINUTE, limit: 20 });
const searchLimiter = createLimiter({ windowMs: MINUTE, limit: 60 });

module.exports = { loginLimiter, passwordLimiter, emailLimiter, registerLimiter, codeLimiter, codeEmailLimiter, searchLimiter };
