const REQUIRED_SETTINGS = [
    'FRONT_END_URL',
    'MYSQLHOST',
    'MYSQLUSER',
    'MYSQLPASSWORD',
    'MYSQLDATABASE',
    'ACCESS_SECRET',
    'REFRESH_SECRET',
    'EMAIL_USER',
    'EMAIL_API_KEY',
    'GOOGLE_BOOKS_API_KEY',
    'DATA_KEK',
    'EMAIL_INDEX_KEY',
];

const getMissingSettings = (env) => REQUIRED_SETTINGS.filter((name) => !env[name]?.trim());

module.exports = { getMissingSettings };
