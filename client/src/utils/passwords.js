export const PASSWORD_RULES = [
    { text: 'At least 8 characters', test: (password) => password.length >= 8 },
    { text: 'A special character', test: (password) => /\W/.test(password.replace(/ /g, '')) },
    { text: 'A number', test: (password) => /[0-9]/.test(password) },
    { text: 'A capital and a lowercase letter', test: (password) => /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { text: 'Passwords match', test: (password, confirmation) => password !== '' && password === confirmation },
];

export const getPasswordError = (password, confirmation) => {
    if (!password || !confirmation) return 'Please fill out all fields.';
    if (password !== confirmation) return 'The passwords do not match.';
    if (password.includes(' ')) return 'Passwords cannot contain spaces.';
    if (password.length > 72) return 'Passwords cannot be longer than 72 characters.';
    if (!PASSWORD_RULES.every((rule) => rule.test(password, confirmation))) return 'That password does not meet the requirements.';
    return '';
};
