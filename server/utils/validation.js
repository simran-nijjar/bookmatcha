const PASSWORD_REGEX = /^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])(?=.*\W)(?!.* ).{8,72}$/;
const MAX_PASSWORD_BYTES = 72;
const BOOK_ID_REGEX = /^[A-Za-z0-9_-]{1,50}$/;

const isValidPassword = (password) => (
    typeof password === 'string'
    && PASSWORD_REGEX.test(password)
    && Buffer.byteLength(password) <= MAX_PASSWORD_BYTES
);

const isValidBookId = (bookId) => typeof bookId === 'string' && BOOK_ID_REGEX.test(bookId);

const isValidRating = (rating) => {
    if (typeof rating !== 'number' && typeof rating !== 'string') {
        return false;
    }
    const value = Number(rating);
    return value >= 0.5 && value <= 5 && Number.isInteger(value * 2);
};

module.exports = { isValidPassword, isValidBookId, isValidRating };
