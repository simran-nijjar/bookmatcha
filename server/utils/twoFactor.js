const crypto = require('crypto');
const connection = require('../config/db');
const sendEmail = require('./sendEmail');

const CODE_LENGTH_MS = 10 * 60 * 1000;
const RESEND_WAIT_MS = 60 * 1000;
const SEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;
const MAX_ATTEMPTS = 5;

const EMAIL_INTROS = {
    login: 'Use this code to finish logging in to Bookmatcha:',
};

const hashCode = (userId, purpose, code) => (
    crypto.createHmac('sha256', process.env.ACCESS_SECRET).update(`two-factor:${userId}:${purpose}:${code}`).digest('hex')
);

const maskEmail = (email) => email.replace(/^(.).*@/, '$1***@');

const secondsUntil = (time) => Math.max(0, Math.ceil((time - Date.now()) / 1000));

const inTransaction = async (work) => {
    const db = await connection.promise().getConnection();
    try {
        await db.beginTransaction();
        const result = await work(db);
        await db.commit();
        return result;
    } catch (error) {
        await db.rollback().catch(() => {});
        throw error;
    } finally {
        db.release();
    }
};

const reserveCode = (userId, purpose, code) => inTransaction(async (db) => {
    await db.query(
        'INSERT INTO two_factor_codes (user_id, purpose) VALUES (?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)',
        [userId, purpose]
    );
    const [[row]] = await db.query('SELECT * FROM two_factor_codes WHERE user_id = ? AND purpose = ? FOR UPDATE', [userId, purpose]);

    const now = Date.now();
    const canResendAt = row.sent_at ? row.sent_at.getTime() + RESEND_WAIT_MS : 0;
    if (canResendAt > now) {
        return { status: 'wait', resendIn: secondsUntil(canResendAt) };
    }

    const isSameWindow = row.window_started_at && row.window_started_at.getTime() + SEND_WINDOW_MS > now;
    if (isSameWindow && row.send_count >= MAX_SENDS_PER_WINDOW) {
        return { status: 'limit' };
    }

    await db.query(
        `UPDATE two_factor_codes
         SET code_hash = ?, expires_at = ?, sent_at = ?, attempts = 0, send_count = ?, window_started_at = ?
         WHERE user_id = ? AND purpose = ?`,
        [
            hashCode(userId, purpose, code),
            new Date(now + CODE_LENGTH_MS),
            new Date(now),
            isSameWindow ? row.send_count + 1 : 1,
            isSameWindow ? row.window_started_at : new Date(now),
            userId,
            purpose,
        ]
    );
    return { status: 'sent', resendIn: RESEND_WAIT_MS / 1000 };
});

const sendCode = async (user, purpose) => {
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const result = await reserveCode(user.user_id, purpose, code);

    if (result.status === 'sent') {
        try {
            await sendEmail({
                to: user.email,
                subject: 'Your Bookmatcha code',
                html: `
                    <h2>Your Bookmatcha code</h2>
                    <p>${EMAIL_INTROS[purpose]}</p>
                    <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px;">${code}</p>
                    <p>It works once and expires in ${CODE_LENGTH_MS / 60000} minutes. Never share it with anyone.</p>
                    <p>If you did not ask for this code, someone may know your password. <a href="${process.env.FRONT_END_URL}/forgot-password">Reset it now</a>.</p>
                `,
            });
        } catch (error) {
            await connection.promise().query(
                'UPDATE two_factor_codes SET code_hash = NULL, sent_at = NULL WHERE user_id = ? AND purpose = ? AND code_hash = ?',
                [user.user_id, purpose, hashCode(user.user_id, purpose, code)]
            );
            throw error;
        }
    }

    return { ...result, email: maskEmail(user.email) };
};

const checkCode = async (userId, purpose, code) => {
    const cleanCode = typeof code === 'string' ? code.replace(/\s/g, '') : '';
    if (!/^[0-9]{6}$/.test(cleanCode)) {
        return 'wrong';
    }

    return inTransaction(async (db) => {
        const [[row]] = await db.query('SELECT * FROM two_factor_codes WHERE user_id = ? AND purpose = ? FOR UPDATE', [userId, purpose]);

        if (!row?.code_hash || row.expires_at.getTime() <= Date.now() || row.attempts >= MAX_ATTEMPTS) {
            return 'expired';
        }

        const isMatch = crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hashCode(userId, purpose, cleanCode)));
        if (!isMatch) {
            await db.query('UPDATE two_factor_codes SET attempts = attempts + 1 WHERE user_id = ? AND purpose = ?', [userId, purpose]);
            return row.attempts + 1 >= MAX_ATTEMPTS ? 'expired' : 'wrong';
        }

        await db.query('DELETE FROM two_factor_codes WHERE user_id = ? AND purpose = ?', [userId, purpose]);
        return 'correct';
    });
};

module.exports = { sendCode, checkCode };
