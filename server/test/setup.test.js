const { test } = require('node:test');
const assert = require('node:assert/strict');
const sendEmail = require('../utils/sendEmail');
const { getMissingSettings } = require('../utils/checkSettings');

const email = { to: 'reader@example.com', subject: 'Hello', html: '<p>Hi</p>' };

test('emails are sent through Resend, and failures are reported', async (t) => {
    process.env.EMAIL_API_KEY = 'test';
    process.env.EMAIL_USER = 'noreply@example.com';
    t.mock.method(console, 'error', () => {});

    const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: '1' }));
    await sendEmail(email);
    const [url, options] = fetchMock.mock.calls[0].arguments;
    assert.equal(String(url), 'https://api.resend.com/emails');
    assert.deepEqual(JSON.parse(options.body), { ...email, from: 'bookmatcha <noreply@example.com>' });

    fetchMock.mock.mockImplementation(async () => Response.json({ name: 'validation_error', message: 'Domain is not verified' }, { status: 403 }));
    await assert.rejects(sendEmail(email));
});

test('missing settings are listed by name', () => {
    const missing = getMissingSettings({ MYSQLHOST: 'localhost', MYSQLUSER: ' ' });
    assert.ok(!missing.includes('MYSQLHOST'));
    assert.ok(missing.includes('MYSQLUSER') && missing.includes('ACCESS_SECRET'));
});
