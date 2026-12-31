const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getSynopsis } = require('../utils/synopsis');

const RED_RISING = '<b><i>NEW YORK TIMES</i> BESTSELLER • <b>Pierce Brown’s debut channels <i>The Hunger Games</i> by Suzanne Collins.</b></b> <br><br><b>ONE OF THE BEST BOOKS OF THE YEAR—</b><i><b>Entertainment Weekly</b><br></i><br><i>“I live for you,” I say sadly.<br> Eo kisses my cheek.</i><br><br>Darrow is a Red, a member of the lowest caste in the color-coded society of the future.<br><br> But Darrow and his kind have been betrayed.<br><br><b>Praise for <i>Red Rising</i></b><br><br>“[A] spectacular adventure . . . evokes <i>The Hunger Games, Lord of the Flies, </i>and<i> Ender’s Game</i>.”<b>—<i>Entertainment Weekly<br></i></b><br><b>Don’t miss any of the Red Rising Saga:</b>';
const LONG = 'A story about a town by the sea where nobody has ever seen the tide go out, until the morning that it does.';

test('keeps only the synopsis of a book with taglines, an excerpt and praise', () => {
    assert.deepEqual(getSynopsis(RED_RISING), [
        'Darrow is a Red, a member of the lowest caste in the color-coded society of the future.',
        'But Darrow and his kind have been betrayed.',
    ]);
});

test('italics inside a paragraph stay in the sentence', () => {
    assert.deepEqual(getSynopsis(`${LONG} For fans of <i>The Hunger Games</i> and <em>Ender’s Game</em>.`), [`${LONG} For fans of The Hunger Games and Ender’s Game.`]);
});

test('a fully styled synopsis is kept, without the praise after it', () => {
    assert.deepEqual(getSynopsis(`<b>${LONG}</b><br><br><i>Out now.</i><p><b>Praise for the author</b></p><p>“Good.”</p>`), [LONG, 'Out now.']);
});

test('one break is a space, and two or more make a paragraph, even across tags and spaces', () => {
    assert.deepEqual(getSynopsis(`${LONG}<br>Two<br> <br/>Three<b><br></b><i> </i><br><br>Four<p> </p><p>&nbsp;</p><p>Five</p>`), [`${LONG} Two`, 'Three', 'Four', 'Five']);
});

test('everything from a heading on is dropped', () => {
    for (const heading of ['Praise for Dune', '<strong>ACCLAIM FOR</strong> <i>Dune</i>', 'Don\'t miss the sequel!', '<b>Look for</b> these books, all by the same author.', '<b>Other Tor books by Ann</b>', 'Also by Ann:']) {
        assert.deepEqual(getSynopsis(`<p>${LONG}</p><p>${heading}</p><p>More text</p>`), [LONG]);
        assert.deepEqual(getSynopsis(`${LONG}<br>${heading}<br>More text`), [LONG]);
    }
});

test('sentences that only sound like headings are kept', () => {
    const sentence = 'Look for the lighthouse, her mother said, and when the storm came in from the west that night she finally did.';
    assert.deepEqual(getSynopsis(`<p>${LONG}</p><p>${sentence}</p>`), [LONG, sentence]);
});

test('a heading at the very top does not hide the synopsis', () => {
    assert.deepEqual(getSynopsis(`<b>Don’t miss the new series!</b><br><br>${LONG}`), [LONG]);
});

test('plain text keeps its paragraphs and symbols', () => {
    assert.deepEqual(getSynopsis(`${LONG}\r\n\r\nTom &amp; Ann\n3 < 4`), [LONG, 'Tom & Ann 3 < 4']);
    assert.deepEqual(getSynopsis('Short.'), ['Short.']);
});

test('empty descriptions give nothing', () => {
    for (const html of [undefined, null, '', '   ', '<p><br></p>', '____', 7]) {
        assert.deepEqual(getSynopsis(html), []);
    }
});

test('scripts and styles are never text', () => {
    assert.deepEqual(getSynopsis(`${LONG}<script>alert(1)</script><style>p{}</style><img src=x onerror=alert(1)>`), [LONG]);
});
