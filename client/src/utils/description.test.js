import { getSynopsis } from './description';

const RED_RISING = '<b><i>NEW YORK TIMES</i> BESTSELLER • <b>Pierce Brown’s debut channels <i>The Hunger Games</i> by Suzanne Collins.</b></b> <br><br><b>ONE OF THE BEST BOOKS OF THE YEAR—</b><i><b>Entertainment Weekly</b><br></i><br><i>“I live for you,” I say sadly.<br> Eo kisses my cheek.</i><br><br>Darrow is a Red, a member of the lowest caste in the color-coded society of the future.<br><br> But Darrow and his kind have been betrayed.<br><br><b>Praise for <i>Red Rising</i></b><br><br>“[A] spectacular adventure . . . evokes <i>The Hunger Games, Lord of the Flies, </i>and<i> Ender’s Game</i>.”<b>—<i>Entertainment Weekly<br></i></b><br><b>Don’t miss any of the Red Rising Saga:</b>';
const LONG = 'A story about a town by the sea where nobody has ever seen the tide go out, until the morning that it does.';

test('keeps only the synopsis of a book with taglines, an excerpt and praise', () => {
    expect(getSynopsis(RED_RISING)).toEqual([
        'Darrow is a Red, a member of the lowest caste in the color-coded society of the future.',
        'But Darrow and his kind have been betrayed.',
    ]);
});

test('italics inside a paragraph stay in the sentence', () => {
    expect(getSynopsis(`${LONG} For fans of <i>The Hunger Games</i> and <em>Ender’s Game</em>.`))
        .toEqual([`${LONG} For fans of The Hunger Games and Ender’s Game.`]);
});

test('a fully styled synopsis is kept, without the praise after it', () => {
    expect(getSynopsis(`<b>${LONG}</b><br><br><i>Out now.</i><p><b>Praise for the author</b></p><p>“Good.”</p>`)).toEqual([LONG, 'Out now.']);
});

test('one break is a space, and two or more make a paragraph, even across tags and spaces', () => {
    expect(getSynopsis(`${LONG}<br>Two<br> <br/>Three<b><br></b><i> </i><br><br>Four<p> </p><p>&nbsp;</p><p>Five</p>`))
        .toEqual([`${LONG} Two`, 'Three', 'Four', 'Five']);
});

test.each(['Praise for Dune', '<strong>ACCLAIM FOR</strong> <i>Dune</i>', 'Don\'t miss the sequel!', '<b>Look for</b> these books, all by the same author.', '<b>Other Tor books by Ann</b>', 'Also by Ann:'])('everything from "%s" on is dropped', (heading) => {
    expect(getSynopsis(`<p>${LONG}</p><p>${heading}</p><p>More text</p>`)).toEqual([LONG]);
    expect(getSynopsis(`${LONG}<br>${heading}<br>More text`)).toEqual([LONG]);
});

test('sentences that only sound like headings are kept', () => {
    const sentence = 'Look for the lighthouse, her mother said, and when the storm came in from the west that night she finally did.';
    expect(getSynopsis(`<p>${LONG}</p><p>${sentence}</p>`)).toEqual([LONG, sentence]);
});

test('a heading at the very top does not hide the synopsis', () => {
    expect(getSynopsis(`<b>Don’t miss the new series!</b><br><br>${LONG}`)).toEqual([LONG]);
});

test('plain text keeps its paragraphs and symbols', () => {
    expect(getSynopsis(`${LONG}\r\n\r\nTom &amp; Ann\n3 < 4`)).toEqual([LONG, 'Tom & Ann 3 < 4']);
    expect(getSynopsis('Short.')).toEqual(['Short.']);
});

test.each([undefined, null, '', '   ', '<p><br></p>', '____', 7])('%j gives nothing', (html) => {
    expect(getSynopsis(html)).toEqual([]);
});

test('scripts and styles are never text', () => {
    expect(getSynopsis(`${LONG}<script>alert(1)</script><style>p{}</style><img src=x onerror=alert(1)>`)).toEqual([LONG]);
});
