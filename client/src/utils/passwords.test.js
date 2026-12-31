import { getPasswordError } from './passwords';

const random = crypto.randomUUID().replaceAll('-', '');
const good = `Aa1!${random}`;

test.each([
    ['empty', '', '', 'fill out all fields'],
    ['different', good, `${good}x`, 'do not match'],
    ['spaced', `${good} x`, `${good} x`, 'spaces'],
    ['too short', good.slice(0, 7), good.slice(0, 7), 'requirements'],
    ['no capital', good.toLowerCase(), good.toLowerCase(), 'requirements'],
    ['no lowercase', good.toUpperCase(), good.toUpperCase(), 'requirements'],
    ['no special character', `Aa1${random}`, `Aa1${random}`, 'requirements'],
    ['no number', good.replace(/\d/g, 'x'), good.replace(/\d/g, 'x'), 'requirements'],
    ['too long', good + random + random, good + random + random, '72'],
])('%s passwords are refused', (_, password, confirmation, reason) => {
    expect(getPasswordError(password, confirmation)).toContain(reason);
});

test('a good password is accepted', () => {
    expect(getPasswordError(good, good)).toBe('');
});
