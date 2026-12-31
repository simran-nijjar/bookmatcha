const { ipKeyGenerator } = require('express-rate-limit');
const { addStrikes, getBanSeconds } = require('../utils/banList');
const { logInfo, logWarning, logError } = require('../utils/log');

const PROBE_POINTS = 10;
const PROBE_PATHS = /\/\.(?!well-known)|^\/(wp-|wordpress|phpmyadmin|cgi-bin|vendor\/|actuator|server-status)|\.(php\d?|aspx?|jsp|cgi|env|sql|bak|ini)$/i;
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const getIpKey = (req) => (req.ip ? ipKeyGenerator(req.ip) : 'unknown');
const INVITE_CODES = /(\/invites\/)(?!mine(?:\/|$))[^/]+/i;
const getPath = (req) => req.originalUrl.split('?')[0].replace(INVITE_CODES, '$1[code]').slice(0, 200);

const reportAbuse = (req, event, { points = 1, ...details } = {}) => {
    logWarning(event, { ip: req.ip, path: getPath(req), ...details });
    const banSeconds = addStrikes(getIpKey(req), points);
    if (banSeconds > 0) {
        logWarning('ip.banned', { ip: req.ip, minutes: banSeconds / 60 });
    }
};

const logRequests = (req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
        if (res.locals.isBanned || req.method === 'OPTIONS') return;
        const write = res.statusCode >= 500 ? logError : logInfo;
        write('request', {
            method: req.method,
            path: getPath(req),
            status: res.statusCode,
            ms: Number((process.hrtime.bigint() - start) / 1000000n),
            ip: req.ip,
            userId: req.user?.userId,
        });
    });
    next();
};

const blockBanned = (req, res, next) => {
    const seconds = getBanSeconds(getIpKey(req));
    if (seconds === 0) return next();
    res.locals.isBanned = true;
    return res.status(429).set('Retry-After', String(seconds)).json({ message: 'Too many attempts. Please try again later.' });
};

const checkOrigin = (req, res, next) => {
    const { origin } = req.headers;
    if (SAFE_METHODS.includes(req.method) || !origin || origin === process.env.FRONT_END_URL) return next();
    logWarning('origin.blocked', { ip: req.ip, path: getPath(req), origin: origin.slice(0, 200) });
    return res.status(403).json({ message: 'Requests from this site are not allowed' });
};

const handleNotFound = (req, res) => {
    if (PROBE_PATHS.test(req.path) && req.headers['sec-fetch-site'] !== 'cross-site') {
        reportAbuse(req, 'probe', { points: PROBE_POINTS });
    }
    return res.status(404).json({ message: 'Not found' });
};

const handleErrors = (error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.status || error.statusCode;
    if (status >= 400 && status < 500) {
        return res.status(status).json({ message: status === 413 ? 'Request is too large' : 'Invalid request' });
    }
    logError('unexpected.error', { path: getPath(req), stack: String(error.stack || error).slice(0, 2000) });
    return res.status(500).json({ message: 'Something went wrong. Please try again later.' });
};

module.exports = { reportAbuse, logRequests, blockBanned, checkOrigin, handleNotFound, handleErrors };
