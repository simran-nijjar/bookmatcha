const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';

const readKey = (name) => {
    const value = process.env[name]?.trim() || '';
    if (!/^[0-9a-f]{64}$/i.test(value)) {
        throw new Error(`${name} must be 64 hexadecimal characters`);
    }
    return Buffer.from(value, 'hex');
};

const getKeyId = (key) => crypto.createHash('sha256').update('kek-id:').update(key).digest('hex').slice(0, 8);

const seal = (key, data, context) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
    cipher.setAAD(Buffer.from(context));
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join(':');
};

const open = (key, sealed, context) => {
    const [iv, tag, encrypted] = sealed.split(':').map((part) => Buffer.from(part, 'base64url'));
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(context));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
};

const createDataKey = () => crypto.randomBytes(32);

const getCurrentKeyPrefix = () => `${VERSION}:${getKeyId(readKey('DATA_KEK'))}:`;

const wrapDataKey = (dataKey, userId) => getCurrentKeyPrefix() + seal(readKey('DATA_KEK'), dataKey, `user:${userId}:data-key`);

const unwrapDataKey = (wrapped, userId) => {
    const [version, keyId, ...sealed] = String(wrapped).split(':');
    const keys = [readKey('DATA_KEK')];
    if (process.env.DATA_KEK_OLD) {
        keys.push(readKey('DATA_KEK_OLD'));
    }
    const key = version === VERSION && keys.find((candidate) => getKeyId(candidate) === keyId);
    if (!key) {
        throw new Error('DATA_KEK does not match the key used to encrypt the user data');
    }
    return open(key, sealed.join(':'), `user:${userId}:data-key`);
};

const encryptField = (dataKey, userId, field, value) => (
    value ? `${VERSION}:${seal(dataKey, Buffer.from(value), `user:${userId}:${field}`)}` : null
);

const decryptBytes = (dataKey, userId, field, value) => {
    if (!value) return null;
    if (!value.startsWith(`${VERSION}:`)) {
        throw new Error(`The saved ${field} is not encrypted`);
    }
    return open(dataKey, value.slice(VERSION.length + 1), `user:${userId}:${field}`);
};

const decryptField = (...args) => decryptBytes(...args)?.toString() ?? null;

const getEmailIndex = (email) => crypto.createHmac('sha256', readKey('EMAIL_INDEX_KEY')).update(email.toLowerCase()).digest('hex');

module.exports = { createDataKey, getCurrentKeyPrefix, wrapDataKey, unwrapDataKey, encryptField, decryptBytes, decryptField, getEmailIndex };
