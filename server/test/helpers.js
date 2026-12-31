const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { after, before } = require('node:test');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const axios = require('axios');
const request = require('supertest');

const randomPassword = () => `Aa1!${crypto.randomBytes(8).toString('hex')}`;
const PASSWORD = randomPassword();
const DATABASE = `bookmatcha_test_${crypto.randomBytes(6).toString('hex')}`;

const mysqlSettings = {
    host: process.env.TEST_MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.TEST_MYSQL_PORT || 3306),
    user: process.env.TEST_MYSQL_USER || 'root',
    password: process.env.TEST_MYSQL_PASSWORD || '',
};

Object.assign(process.env, {
    NODE_ENV: 'test',
    LOGGING: 'off',
    MYSQLHOST: mysqlSettings.host,
    MYSQLPORT: String(mysqlSettings.port),
    MYSQLUSER: mysqlSettings.user,
    MYSQLPASSWORD: mysqlSettings.password,
    MYSQLDATABASE: DATABASE,
    ACCESS_SECRET: crypto.randomBytes(32).toString('hex'),
    REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
    DATA_KEK: crypto.randomBytes(32).toString('hex'),
    EMAIL_INDEX_KEY: crypto.randomBytes(32).toString('hex'),
    FRONT_END_URL: 'http://localhost:3000',
    GOOGLE_BOOKS_API_KEY: 'test-key',
    EMAIL_API_KEY: 'test',
    EMAIL_USER: 'test@example.com',
});

const emails = [];
const sendEmailPath = require.resolve('../utils/sendEmail');
require.cache[sendEmailPath] = {
    id: sendEmailPath,
    filename: sendEmailPath,
    loaded: true,
    exports: async (email) => { emails.push(email); },
};

const googleVolume = (id) => ({
    id,
    volumeInfo: { title: `Title ${id}`, authors: ['Ann Author'], industryIdentifiers: [{ type: 'ISBN_13', identifier: '9780000000001' }] },
});

axios.get = async (url) => {
    const isSearch = url.endsWith('/volumes');
    return { data: isSearch ? { items: [googleVolume('found')] } : googleVolume(url.split('/').pop()) };
};

let app;
let db;
let pool;
let clientCount = 0;

const connect = async () => {
    try {
        db = await mysql.createConnection({ ...mysqlSettings, multipleStatements: true, allowPublicKeyRetrieval: true });
    } catch (error) {
        throw new Error(`The tests need a running MySQL server at ${mysqlSettings.host}:${mysqlSettings.port} (${error.code})`);
    }

    const script = fs.readFileSync(path.join(__dirname, '../SQL Scripts/CreateDB.sql'), 'utf8')
        .replace(/^CREATE DATABASE .*;$/m, '')
        .replace(/^USE .*;$/m, '');
    await db.query(`CREATE DATABASE ${DATABASE}; USE ${DATABASE};`);
    await db.query(script);

    app = require('../app');
    app.set('trust proxy', 1);
    pool = require('../config/db');
};

const setUp = (prepare) => before(async () => {
    await connect();
    await prepare?.();
});

after(async () => {
    if (pool) {
        await pool.promise().end();
    }
    if (db) {
        await db.query(`DROP DATABASE IF EXISTS ${DATABASE}`);
        await db.end();
    }
});

const query = async (sql, values) => (await db.query(sql, values))[0];

const newClient = () => {
    clientCount += 1;
    return request.agent(app).set('X-Forwarded-For', `10.0.${Math.floor(clientCount / 250)}.${clientCount % 250 + 1}`);
};

const createUser = async (username) => {
    const email = `${username}@example.com`;
    const userId = await require('../utils/users').createUser({ username, email, hashedPassword: await bcrypt.hash(PASSWORD, 4) });
    await query('UPDATE users SET is_verified = TRUE WHERE user_id = ?', [userId]);
    await new Promise((resolve, reject) => {
        require('../controllers/shelfController').createSystemShelves(userId, (err) => (err ? reject(err) : resolve()));
    });
    return { userId, username, email };
};

const getLoginCode = () => emails.at(-1).html.match(/>([0-9]{6})</)[1];

const logIn = async (username, password = PASSWORD) => {
    const client = newClient();
    await client.post('/api/users/login').send({ username, password }).expect(200);
    await client.post('/api/users/login/verify').send({ code: getLoginCode() }).expect(200);
    return client;
};

const createBook = (bookId) => query('INSERT INTO books (book_id, name, author) VALUES (?, ?, ?)', [bookId, `Title ${bookId}`, 'Ann Author']);

const getShelf = async (client, slug) => (await client.get('/api/shelves').expect(200)).body.find((shelf) => shelf.slug === slug);

const waitForEmail = async (count) => {
    for (let i = 0; i < 100 && emails.length < count; i++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (emails.length < count) throw new Error('The email was not sent');
    return emails[count - 1];
};

const getEmailToken = (email) => email.html.match(/token=([0-9a-f]+)/)[1];

module.exports = { PASSWORD, randomPassword, setUp, emails, query, newClient, createUser, logIn, createBook, getShelf, getEmailToken, getLoginCode, waitForEmail };
