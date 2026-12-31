require('dotenv').config();
const { getMissingSettings } = require('./utils/checkSettings');

const missingSettings = getMissingSettings(process.env);
if (missingSettings.length > 0) {
    console.error(`Missing settings: ${missingSettings.join(', ')}`);
    if (process.env.NODE_ENV === 'production') {
        process.exit(1);
    }
}

const app = require('./app');
const connection = require('./config/db');
const { secureUsers } = require('./utils/users');
const { wakeImports } = require('./utils/importWorker');

// Cleanup job - delete unverified accounts older than their verification token expiry date, runs at startup and once a day
const runCleanup = () => {
    const query = 'DELETE FROM users WHERE is_verified = FALSE AND verification_token_expiry < ?';
    connection.query(query, [new Date()], (err) => {
        if (err) console.error('Cleanup job failed:', err);
        else console.log('Expired unverified accounts cleaned up');
    });

    connection.query('DELETE FROM sessions WHERE expires_at < ?', [new Date()], (err) => {
        if (err) console.error('Session cleanup failed:', err);
    });

    connection.query('DELETE FROM two_factor_codes WHERE window_started_at < ?', [new Date(Date.now() - 24 * 60 * 60 * 1000)], (err) => {
        if (err) console.error('Code cleanup failed:', err);
    });

    connection.query("DELETE FROM imports WHERE status <> 'running' AND finished_at < ?", [new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)], (err) => {
        if (err) console.error('Import cleanup failed:', err);
    });
};

runCleanup();
setInterval(runCleanup, 24 * 60 * 60 * 1000);

const PORT = process.env.PORT || 8080;

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  process.exit(1);
});

const start = async () => {
    try {
        const updated = await secureUsers();
        console.log(`User data is encrypted (${updated} updated)`);
    } catch (error) {
        console.error('Could not check the encrypted user data:', error.message);
        if (process.env.NODE_ENV === 'production') {
            process.exit(1);
        }
    }

    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server running on port ${PORT}`);
        wakeImports();
    });
};

start();
