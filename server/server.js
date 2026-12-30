require('dotenv').config();
const app = require('./app');
const connection = require('./config/db');

// Cleanup job - delete unverified accounts older than their verification token expiry date, runs once a day
setInterval(() => {
    const query = 'DELETE FROM users WHERE is_verified = FALSE AND verification_token_expiry < NOW()';
    connection.query(query, (err) => {
        if (err) console.error('Cleanup job failed:', err);
        else console.log('Expired unverified accounts cleaned up');
    });

    connection.query('DELETE FROM sessions WHERE expires_at < ?', [new Date()], (err) => {
        if (err) console.error('Session cleanup failed:', err);
    });
}, 24 * 60 * 60 * 1000);

const PORT = process.env.PORT;

console.log("PORT ENV VALUE:", process.env.PORT);

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  process.exit(1);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
