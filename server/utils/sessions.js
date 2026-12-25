const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const connection = require('../config/db');

const SESSION_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;

const createSession = (userId, callback) => {
    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_LENGTH_MS);

    const query = 'INSERT INTO sessions (session_id, user_id, expires_at) VALUES (?, ?, ?)';
    connection.query(query, [sessionId, userId, expiresAt], (err) => callback(err, sessionId));
};

const isSessionActive = (sessionId, userId, callback) => {
    const query = 'SELECT session_id FROM sessions WHERE session_id = ? AND user_id = ? AND expires_at > ?';
    connection.query(query, [sessionId, userId, new Date()], (err, results) => callback(err, !err && results.length > 0));
};

const deleteSession = (sessionId, callback) => {
    connection.query('DELETE FROM sessions WHERE session_id = ?', [sessionId], callback);
};

const deleteUserSessions = (userId, sessionIdToKeep, callback) => {
    const query = 'DELETE FROM sessions WHERE user_id = ? AND session_id != ?';
    connection.query(query, [userId, sessionIdToKeep || ''], callback);
};

const getSessionId = (req) => {
    try {
        return jwt.verify(req.cookies.refreshToken, process.env.REFRESH_SECRET).sessionId || null;
    } catch {
        return null;
    }
};

module.exports = { createSession, isSessionActive, deleteSession, deleteUserSessions, getSessionId };
