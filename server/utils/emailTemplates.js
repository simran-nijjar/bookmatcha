const SANS = 'Helvetica, Arial, sans-serif';
const SERIF = "Georgia, 'Times New Roman', serif";
const GREEN = '#3B5741';
const TEXT = '#1C2620';
const MUTED = '#56635A';
const LINE = '#E1E7DF';
const BACKGROUND = '#F2F5F0';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (character) => ESCAPES[character]);

const getUrl = (path) => escapeHtml(`${process.env.FRONT_END_URL}${path}`);

const paragraph = (content) => `<p style="margin: 0 0 22px; font-size: 16px; line-height: 1.6; color: ${TEXT}">${content}</p>`;

const greeting = (name) => paragraph(`Hi ${escapeHtml(name).replace(/\./g, '.&#8203;')},`);

const link = (path, label) => `<a href="${getUrl(path)}" style="color: ${GREEN}; font-weight: 700">${label}</a>`;

const button = (path, label) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 22px">
<tr><td bgcolor="${GREEN}" style="border-radius: 8px; background: ${GREEN}"><a href="${getUrl(path)}" style="display: inline-block; padding: 14px 26px; font-family: ${SANS}; font-size: 16px; line-height: 20px; font-weight: 700; color: #FFFFFF; text-decoration: none">${label}</a></td></tr>
</table>
<p style="margin: 0 0 22px; font-size: 14px; line-height: 1.6; color: ${MUTED}; overflow-wrap: anywhere; word-break: break-word">Button not working? Paste this into your browser:<br><a href="${getUrl(path)}" style="color: ${MUTED}; text-decoration: none">${getUrl(path)}</a></p>`;

const codeBox = (code) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 22px">
<tr><td align="center" bgcolor="${BACKGROUND}" style="padding: 22px 12px; border-radius: 8px; background: ${BACKGROUND}; font-family: ${SANS}; font-size: 36px; line-height: 1.1; font-weight: 700; letter-spacing: 0.18em; text-indent: 0.18em; color: ${TEXT}">${escapeHtml(code)}</td></tr>
</table>`;

const layout = ({ title, preview, body, note }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<meta name="format-detection" content="telephone=no">
<title>${title}</title>
<style>
@media (max-width: 520px) { .card { padding-left: 27px !important; padding-right: 27px !important; } }
</style>
</head>
<body style="margin: 0; padding: 0; background: ${BACKGROUND}">
<div style="display: none; max-height: 0; overflow: hidden; opacity: 0">${preview}${'&#847;&zwnj;&nbsp;'.repeat(80)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BACKGROUND}" style="background: ${BACKGROUND}">
<tr><td align="center" style="padding: 40px 16px">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px; border-collapse: separate">
<tr><td class="card" align="left" bgcolor="#FFFFFF" style="padding: 36px 44px 40px; border: 1px solid ${LINE}; border-radius: 10px; background: #FFFFFF; font-family: ${SANS}">
<div style="margin: 0 0 32px; font-family: ${SERIF}; font-size: 21px; font-weight: 700; line-height: 1.2; color: ${GREEN}">bookmatcha</div>
<h1 style="margin: 0 0 22px; font-family: ${SERIF}; font-size: 30px; font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; color: ${TEXT}">${title}</h1>
${body}
<p style="margin: 28px 0 0; padding-top: 22px; border-top: 1px solid ${LINE}; font-size: 14px; line-height: 1.6; color: ${MUTED}">${note}</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;

const createEmail = (content) => ({ subject: content.title, html: layout(content) });

const formatTime = (time) => {
    const options = { timeZone: 'UTC' };
    const day = time.toLocaleDateString('en-US', { ...options, year: 'numeric', month: 'long', day: 'numeric' });
    const clock = time.toLocaleTimeString('en-US', { ...options, hour: 'numeric', minute: '2-digit' });
    return `${day} at ${clock} UTC`;
};

const verifyEmail = ({ name, token }) => createEmail({
    title: 'Verify your email',
    preview: 'Confirm your address to start getting matcha-ed with books.',
    body: greeting(name)
        + paragraph('Thanks for signing up. Confirm your email address to start getting matcha-ed with books.')
        + button(`/verify-email?token=${token}`, 'Verify email'),
    note: 'This link expires in 24 hours. If you didn’t create an account, you can ignore this email.',
});

const loginCodeEmail = ({ code, minutes }) => createEmail({
    title: 'Your login code',
    preview: `Use it within ${minutes} minutes. Never share it with anyone.`,
    body: paragraph('Use this code to finish logging in to bookmatcha.')
        + codeBox(code)
        + paragraph(`It works once and expires in ${minutes} minutes. Never share it with anyone.`),
    note: `Didn’t ask for this code? Someone may know your password. ${link('/forgot-password', 'Reset it now')}`,
});

const resetPasswordEmail = ({ name, token }) => createEmail({
    title: 'Reset your password',
    preview: 'Choose a new password for your bookmatcha account.',
    body: greeting(name)
        + paragraph('We got a request to reset your bookmatcha password. Choose a new one below.')
        + button(`/reset-password?token=${token}`, 'Choose a new password'),
    note: 'This link expires in 1 hour. If you didn’t ask for a reset, you can ignore this email and your password will stay the same.',
});

const passwordChangedEmail = ({ name, time }) => createEmail({
    title: 'Your password was changed',
    preview: 'If this wasn’t you, reset your password now.',
    body: greeting(name)
        + paragraph(`The password for your bookmatcha account was changed on ${formatTime(time)}.`)
        + paragraph('If this was you, there’s nothing else to do.'),
    note: `Wasn’t you? ${link('/forgot-password', 'Reset your password now')} to lock out anyone else.`,
});

const existingAccountEmail = ({ name }) => createEmail({
    title: 'You already have an account',
    preview: 'Someone tried to sign up with your email address.',
    body: greeting(name)
        + paragraph('Someone tried to sign up for bookmatcha with this email address, but it already has an account.')
        + paragraph(`If this was you, ${link('/login', 'log in')} or ${link('/forgot-password', 'reset your password')}.`),
    note: 'If this wasn’t you, you can ignore this email. Your account hasn’t been changed.',
});

module.exports = { verifyEmail, loginCodeEmail, resetPasswordEmail, passwordChangedEmail, existingAccountEmail };
