const mysql = require('mysql2');
const { logError } = require('../utils/log');

const pool = mysql.createPool(
    process.env.NODE_ENV === 'production'
        ? {
            host: process.env.MYSQLHOST,
            user: process.env.MYSQLUSER,
            password: process.env.MYSQLPASSWORD,
            database: process.env.MYSQLDATABASE,
            port: process.env.MYSQLPORT,
            connectionLimit: 10,
            dateStrings: ['DATE'],
            timezone: 'Z',
            ssl: process.env.MYSQL_SSL === 'false'
                ? undefined
                : { minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true },
          }
        : 
        {
            host: process.env.MYSQLHOST,
            user: process.env.MYSQLUSER,
            password: process.env.MYSQLPASSWORD,
            database: process.env.MYSQLDATABASE,
            port: process.env.MYSQLPORT || 3306,
            allowPublicKeyRetrieval: true,
            dateStrings: ['DATE'],
            timezone: 'Z'
        }
);

pool.on('connection', (newConnection) => {
    newConnection.query("SET time_zone = '+00:00'", (err) => {
        if (err) logError('database.time_zone_failed', { code: err.code });
    });
});

// Test the connection on startup
pool.getConnection((err, connection) => {
    if (err) {
        console.error('Database connection failed:', err.code, err.message, err);
    } else {
        console.log('Connected to MySQL');
        connection.release();
    }
});

const runQuery = pool.query.bind(pool);
pool.query = (...args) => {
    const callback = args.at(-1);
    if (typeof callback === 'function') {
        args[args.length - 1] = (err, ...results) => {
            if (err && err.code !== 'ER_DUP_ENTRY') {
                logError('database.error', { code: err.code, query: String(args[0]?.sql || args[0]).replace(/\s+/g, ' ').trim().slice(0, 200) });
            }
            callback(err, ...results);
        };
    }
    return runQuery(...args);
};

const connection = pool;
module.exports = connection;
