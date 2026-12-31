import { chooseBooks, parseCsv, readLibrary, readLibraryFile } from './libraryFile';

const COLUMNS = ['Book Id', 'Title', 'Author', 'ISBN', 'ISBN13', 'My Rating', 'Date Read', 'Date Added', 'Bookshelves', 'Exclusive Shelf', 'My Review', 'Spoiler', 'Private Notes'];
const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
const toFile = (rows, end = '\n') => [COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((name) => quote(row[name] ?? '')).join(','))].join(end);
const read = (row) => readLibrary(toFile([{ Title: 'Dune', Author: 'Frank Herbert', 'My Rating': '0', 'Exclusive Shelf': 'read', ...row }]));

test('quotes, commas, line breaks and Windows files are read correctly', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\n,\r\n')).toEqual([['a', 'b'], ['x, "y"', '1\n2'], ['', '']]);
    expect(parseCsv('a,="978"')).toEqual([['a', '="978"']]);
    expect(parseCsv('')).toEqual([]);
});

test('a Goodreads row becomes a book, without private notes', () => {
    const library = read({
        Title: 'Dune  (Dune, #1)', Author: 'Frank   Herbert', ISBN: '="0441172717"', ISBN13: '="9780441172719"', 'My Rating': '4', 'Date Read': '2020/02/03',
        'Date Added': '2019/01/02', 'My Review': 'Great &amp; <b>odd</b><br/><br/>Loved it', 'Private Notes': 'my secret',
    });
    expect(library).toEqual({
        books: [{ title: 'Dune (Dune, #1)', author: 'Frank Herbert', isbn: '9780441172719', shelf: 'read', rating: 4, review: 'Great & odd\n\nLoved it', finishedDate: '2020-02-03', addedDate: '2019-01-02' }],
        otherShelves: 0,
        unratedReviews: 0,
    });
    expect(JSON.stringify(library)).not.toContain('secret');
});

test.each([
    ['read', '', 'read'],
    ['currently-reading', 'dnf', 'reading'],
    ['to-read', '', 'want_to_read'],
    ['did-not-finish', '', 'dnf'],
    ['read', 'favorites, dnf', 'dnf'],
])('the %s shelf with "%s" becomes %s', (exclusive, shelves, expected) => {
    expect(read({ 'Exclusive Shelf': exclusive, Bookshelves: shelves }).books[0].shelf).toBe(expected);
});

test('unknown shelves and reviews without a rating are counted, not guessed', () => {
    expect(read({ 'Exclusive Shelf': 'owned' })).toEqual({ books: [], otherShelves: 1, unratedReviews: 0 });
    const { books, unratedReviews } = read({ 'My Review': 'Nice' });
    expect([books[0].rating, books[0].review, unratedReviews]).toEqual([null, null, 1]);
});

test('missing or impossible values are left out', () => {
    const [book] = read({ ISBN: '=""', ISBN13: '=""', 'Date Read': '2020/02/31', 'Date Added': '0001/01/01' }).books;
    expect([book.isbn, book.finishedDate, book.addedDate]).toEqual([null, null, null]);
    expect(read({ 'Exclusive Shelf': 'to-read', 'Date Read': '2020/01/01' }).books[0].finishedDate).toBeNull();
});

test('reviews marked as spoilers say so', () => {
    expect(read({ 'My Rating': '3', 'My Review': 'He <spoiler>dies</spoiler>' }).books[0].review).toBe('(Contains spoilers) He dies');
    expect(read({ 'My Rating': '3', 'My Review': 'He dies', Spoiler: 'true' }).books[0].review).toBe('(Contains spoilers) He dies');
});

test('only what was ticked is sent', () => {
    const books = [{ title: 'A', shelf: 'read', rating: 4, review: 'x'.repeat(2500) }, { title: 'B', shelf: 'dnf', rating: 2, review: null }];
    const choose = (choices) => chooseBooks(books, { shelves: ['read'], ratings: true, reviews: false, ...choices });
    expect(choose()).toEqual([{ title: 'A', shelf: 'read', rating: 4, review: null }]);
    expect(choose({ reviews: true })[0].review).toHaveLength(2000);
    expect(choose({ ratings: false, reviews: true })[0]).toMatchObject({ rating: null, review: null });
});

test('other files are turned away', async () => {
    const open = (text) => readLibraryFile(new File([text], 'file.csv'));
    expect(await open('%PDF-1.4 \u0000')).toBeNull();
    expect(await open('Name,Price\nTea,4')).toBeNull();
    expect(await open(toFile([]))).toBeNull();
    expect((await open(toFile([{ Title: 'É', Author: 'Ü', 'Exclusive Shelf': 'read' }], '\r\n'))).books[0]).toMatchObject({ title: 'É', author: 'Ü' });
});
