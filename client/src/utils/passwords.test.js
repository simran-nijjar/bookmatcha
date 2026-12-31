import { getPasswordError } from './passwords';

test.each([
    ['', '', 'fill out all fields'],
    ['Abcdef1!', 'Abcdef1?', 'do not match'],
    ['Abc def1!', 'Abc def1!', 'spaces'],
    ['abcdef1!', 'abcdef1!', 'requirements'],
    ['ABCDEF1!', 'ABCDEF1!', 'requirements'],
    ['Abcdefg1', 'Abcdefg1', 'requirements'],
    [`Ab1!${'x'.repeat(69)}`, `Ab1!${'x'.repeat(69)}`, '72'],
])('%s is refused', (password, confirmation, reason) => {
    expect(getPasswordError(password, confirmation)).toContain(reason);
});

test('a good password is accepted', () => {
    expect(getPasswordError('Abcdef1!', 'Abcdef1!')).toBe('');
});
