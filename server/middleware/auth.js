const jwt = require('jsonwebtoken');
require('dotenv').config();
const { isSessionActive } = require('../utils/sessions');

const ACCESS_SECRET = process.env.ACCESS_SECRET;

module.exports = function (req, res, next) {
    let token;

    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.split(' ')[1];
    } else if (req.cookies?.token) {
        token = req.cookies.token;
    }

    if (!token) {
        return res.status(401).json({ message: "Not authenticated" });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, ACCESS_SECRET);
    } catch (error) {
        return res.status(401).json({ message: "Access token expired or invalid" });
    }

    isSessionActive(decoded.sessionId, decoded.userId, (err, isActive) => {
        if (err) {
            return res.status(500).json({ message: "Error checking session" });
        }
        if (!isActive) {
            return res.status(401).json({ message: "Session has ended" });
        }
        req.user = { userId: decoded.userId, sessionId: decoded.sessionId };
        return next();
    });
};

module.exports.skipVisitors = (req, res, next) => {
    const hasLogin = req.headers['authorization'] || req.cookies?.token || req.cookies?.refreshToken;
    return req.query.optional && !hasLogin ? res.status(200).json(null) : next();
};
