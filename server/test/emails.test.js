const { test } = require('node:test');
const assert = require('node:assert/strict');
const templates = require('../utils/emailTemplates');

process.env.FRONT_END_URL = 'https://bookmatcha.com';

const name = '<img src=x onerror=alert(1)> & "Sim"';
const emails = {
    verify: templates.verifyEmail({ name, token: 'abc123' }),
    code: templates.loginCodeEmail({ code: '012345', minutes: 10 }),
    reset: templates.resetPasswordEmail({ name, token: 'abc123' }),
    changed: templates.passwordChangedEmail({ name, time: new Date('2026-12-30T22:14:00Z') }),
    existing: templates.existingAccountEmail({ name }),
};

test('names cannot add anything to an email', () => {
    for (const { html } of Object.values(emails)) {
        assert.doesNotMatch(html, /<img/);
    }
    assert.match(emails.reset.html, /Hi &lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;Sim&quot;,/);
});

test('emails have the right subjects, links and details', () => {
    assert.deepEqual(Object.values(emails).map((email) => email.subject), [
        'Verify your email', 'Your login code', 'Reset your password', 'Your password was changed', 'You already have an account',
    ]);
    const links = Object.fromEntries(Object.entries(emails).map(([key, { html }]) => [key, [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]))]]));
    const site = 'https://bookmatcha.com';
    assert.deepEqual(links, {
        verify: [`${site}/verify-email?token=abc123`],
        code: [`${site}/forgot-password`],
        reset: [`${site}/reset-password?token=abc123`],
        changed: [`${site}/forgot-password`],
        existing: [`${site}/login`, `${site}/forgot-password`],
    });
    assert.match(emails.code.html, />012345</);
    assert.match(emails.changed.html, /December 30, 2026 at 10:14\sPM UTC/);
    for (const { html } of Object.values(emails)) {
        assert.doesNotMatch(html, /because of activity|undefined|\[YOUR|\[token/);
    }
});
