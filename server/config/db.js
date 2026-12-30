const mysql = require('mysql2');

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
            dateStrings: ['DATE']
        }
);

// Test the connection on startup
pool.getConnection((err, connection) => {
    if (err) {
        console.error('Database connection failed:', err.code, err.message, err);
    } else {
        console.log('Connected to MySQL');
        connection.release();
    }
});

const connection = pool;
module.exports = connection;
