const PASSWORD_REGEX = /^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])(?=.*\W)(?!.* ).{8,72}$/;
const MAX_PASSWORD_BYTES = 72;
const USERNAME_REGEX = /^[a-z0-9._]{3,20}$/;
const BOOK_ID_REGEX = /^[A-Za-z0-9_-]{1,50}$/;

const isValidPassword = (password) => (
    typeof password === 'string'
    && PASSWORD_REGEX.test(password)
    && Buffer.byteLength(password) <= MAX_PASSWORD_BYTES
);

const isValidUsername = (username) => typeof username === 'string' && USERNAME_REGEX.test(username);

const isValidBookId = (bookId) => typeof bookId === 'string' && BOOK_ID_REGEX.test(bookId);

const isValidId = (id) => (typeof id === 'number' || typeof id === 'string') && /^[1-9][0-9]{0,9}$/.test(String(id));

const isValidDay = (day) => (
    typeof day === 'string'
    && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)
    && !Number.isNaN(Date.parse(day))
    && new Date(day).toISOString().startsWith(day)
);

const isValidRating = (rating) => {
    if (typeof rating !== 'number' && typeof rating !== 'string') {
        return false;
    }
    const value = Number(rating);
    return value >= 0.5 && value <= 5 && Number.isInteger(value * 2);
};

module.exports = { isValidPassword, isValidUsername, isValidBookId, isValidId, isValidDay, isValidRating };
