import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { ImportNotice } from '../components/ImportNotice';
import { isActive, useBookImport } from '../components/useBookImport';
import { ImportBooks } from './ImportBooks';
import { UserBooks } from './UserBooks';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

let current;
let shelfBooks;
const HEADER = 'Title,Author,ISBN13,My Rating,Date Read,Exclusive Shelf,My Review,Private Notes';
const CSV = [
    HEADER,
    'Dune,Frank Herbert,"=""9780441172719""",5,2020/01/02,read,Loved it,secret',
    'Emma,Jane Austen,,4,,read,,',
    'Circe,Madeline Miller,,0,,to-read,,',
].join('\n');
const makeImport = (changes) => ({ id: 7, status: 'running', isSeen: false, total: 3, processed: 1, added: 1, existing: 0, now: 'Emma', missing: [], ...changes });

const Site = () => {
    const bookImport = useBookImport(true);
    return (
        <>
            <ImportNotice {...bookImport} />
            <Routes>
                <Route path="/import" element={<ImportBooks {...bookImport} />} />
                <Route path="/shelf/:shelfSlug?" element={<UserBooks isImporting={isActive(bookImport.bookImport)} />} />
            </Routes>
        </>
    );
};
const open = (path = '/import') => render(<MemoryRouter initialEntries={[path]}><Site /></MemoryRouter>);
const title = (name) => screen.findByRole('heading', { level: 1, name });
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const chooseFile = (text = CSV, name = 'goodreads_library_export.csv') => fireEvent.change(screen.getByLabelText('Goodreads file'), { target: { files: [new File([text], name)] } });
const review = async (text) => {
    open();
    await title('Import from Goodreads');
    await screen.findByRole('button', { name: 'Choose file' });
    chooseFile(text);
    await title(/^We found/);
};

beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    current = null;
    shelfBooks = [];
    api.get.mockImplementation(async (url) => ({
        data: {
            'imports/current': current,
            shelves: [{ shelf_id: 1, slug: 'read', name: 'Read', shelf_type: 'system' }, { shelf_id: 2, slug: 'dnf', name: 'Did Not Finish', shelf_type: 'system' }],
            'user-books': shelfBooks,
            'google-books/search': { items: [{ id: 'right', volumeInfo: { title: 'Night Ferry', authors: ['Bo Li'] } }] },
        }[url],
    }));
    api.post.mockResolvedValue({ data: {} });
});

afterEach(() => vi.useRealTimers());

test('the wrong file is explained, and the right one still works', async () => {
    open();
    await screen.findByRole('button', { name: 'Choose file' });
    chooseFile('%PDF', 'books.pdf');
    expect(await screen.findByText('We couldn’t read books.pdf.')).toBeInTheDocument();
    fireEvent.drop(screen.getByText('Drop your file here, or').parentElement, { dataTransfer: { files: [new File([CSV], 'a.csv')] } });
    expect(await title('We found 3 books')).toHaveFocus();
    expect(api.post).not.toHaveBeenCalled();
});

test('reviews start unticked, and only what is ticked is sent', async () => {
    await review();
    expect(screen.getByRole('checkbox', { name: /^2 ratings/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /^1 review/ })).not.toBeChecked();
    expect(screen.queryByRole('checkbox', { name: /Did not finish/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Want to read/ }));
    api.post.mockResolvedValue({ data: makeImport({ total: 2 }) });
    press('Import 2 books');

    await title('Adding your books');
    const [url, body, options] = api.post.mock.calls[0];
    expect([url, options.headers['Content-Type']]).toEqual(['imports', 'application/vnd.bookmatcha.import+json']);
    expect(JSON.parse(body).books.map((book) => [book.title, book.rating, book.review])).toEqual([['Dune', 5, null], ['Emma', 4, null]]);
    expect(body).not.toContain('secret');
});

test('reviews are sent when ticked, but never without their ratings', async () => {
    await review();
    fireEvent.click(screen.getByRole('checkbox', { name: /^1 review/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^2 ratings/ }));
    expect(screen.getByRole('checkbox', { name: /^1 review/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /^2 ratings/ }));
    api.post.mockResolvedValue({ data: makeImport() });
    press('Import 3 books');
    await title('Adding your books');
    expect(JSON.parse(api.post.mock.calls[0][1]).books[0].review).toBe('Loved it');
});

test('nothing can be imported without a shelf, and problems are shown', async () => {
    await review();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Read/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Want to read/ }));
    expect(screen.getByRole('button', { name: 'Choose a shelf' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Read/ }));
    api.post.mockRejectedValue({ response: { status: 400, data: { message: 'Nope.' } } });
    press('Import 2 books');
    expect(await screen.findByText('Nope.')).toBeInTheDocument();
    press('Use a different file');
    expect(await screen.findByRole('button', { name: 'Choose file' })).toBeInTheDocument();
});

test('progress updates by itself until the import is finished', async () => {
    vi.useFakeTimers();
    current = makeImport();
    open();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '1 of 3 books');
    expect(screen.getByText('Adding Emma')).toBeInTheDocument();
    current = makeImport({ processed: 2, now: 'Circe' });
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByText('Adding Circe')).toBeInTheDocument();
    current = makeImport({ status: 'done', processed: 3, added: 2, existing: 1, now: null });
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your books are here');
    expect(screen.getByText('2 books added. 1 was already on your shelves.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('imports/7/seen');
    api.get.mockClear();
    await act(() => vi.advanceTimersByTimeAsync(120000));
    expect(api.get).not.toHaveBeenCalled();
});

test('after importing a file, finishing shows the result and not the choices again', async () => {
    await review();
    api.post.mockResolvedValue({ data: makeImport({ status: 'done', processed: 3, added: 3 }) });
    press('Import 3 books');
    await title('Your books are here');
    press('Import another file');
    await screen.findByRole('button', { name: 'Choose file' });
    chooseFile();
    expect(await title('We found 3 books')).toBeInTheDocument();
});

test('stopping goes back to the choices and says what was added', async () => {
    await review();
    api.post.mockResolvedValue({ data: makeImport() });
    press('Import 3 books');
    await title('Adding your books');
    api.post.mockResolvedValue({ data: makeImport({ status: 'stopped', total: 1 }) });
    press('Stop import');
    await title('We found 3 books');
    expect(api.post).toHaveBeenLastCalledWith('imports/7/stop');
    expect(screen.getByText('Your import was stopped. 1 book added.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo this import' })).toBeInTheDocument();
});

test('a paused import explains the wait', async () => {
    current = makeImport({ status: 'paused' });
    open();
    expect(await screen.findByText(/^Taking a break/)).toBeInTheDocument();
});

test('a missing book can be searched for and chosen', async () => {
    current = makeImport({ status: 'done', isSeen: true, added: 2, missing: [{ id: 31, title: 'Night Ferry (Boats, #2)', author: 'Bo Li' }] });
    open();
    await screen.findByRole('heading', { name: '1 book we couldn’t find' });
    press('Find Night Ferry (Boats, #2)');
    const box = screen.getByRole('searchbox');
    expect(box).toHaveValue('Night Ferry Bo Li');
    expect(box).toHaveFocus();
    fireEvent.submit(box.closest('form'));
    api.post.mockResolvedValue({ data: { status: 'added', title: 'Night Ferry' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Choose Night Ferry by Bo Li' }));
    expect(await screen.findByText('Night Ferry was added.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('imports/7/books/31', { bookId: 'right' });
    expect(screen.getByText('3 books added.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Find/ })).not.toBeInTheDocument();
});

test('undo asks first, then goes back to the start', async () => {
    current = makeImport({ status: 'done', isSeen: true });
    open();
    await title('Your books are here');
    press('Undo this import');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(api.post).not.toHaveBeenCalled();
    press('Undo this import');
    api.post.mockResolvedValue({ data: { removed: 1 } });
    press('Undo import');
    expect(await screen.findByText('Your import was undone. 1 book removed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();
});

test('a new bookshelf offers the import, and a finished one is announced elsewhere', async () => {
    current = makeImport({ status: 'done', added: 3 });
    open('/shelf');
    expect(await screen.findByRole('link', { name: 'Import from Goodreads' })).toHaveAttribute('href', '/import');
    expect(screen.queryByRole('link', { name: 'Import books' })).not.toBeInTheDocument();
    expect(screen.getByText('Your import is done. 3 books added.')).toBeInTheDocument();
    press('Dismiss');
    await waitFor(() => expect(screen.queryByText(/^Your import is done/)).not.toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith('imports/7/seen');
});

test('the bookshelf fills up when an import finishes while it is open', async () => {
    vi.useFakeTimers();
    current = makeImport();
    open('/shelf');
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('link', { name: 'Read 0' })).toBeInTheDocument();
    current = makeImport({ status: 'done' });
    shelfBooks = [{ book_id: 'b', shelf_id: 1, bookTitle: 'Dune', created_at: '2026-01-01T00:00:00Z' }];
    await act(() => vi.advanceTimersByTimeAsync(15000));
    expect(screen.getByRole('link', { name: 'Read 1' })).toBeInTheDocument();
});

test('a bookshelf with books has an import button, and empty shelves stay as they were', async () => {
    shelfBooks = [{ book_id: 'b', shelf_id: 1, bookTitle: 'Dune', created_at: '2026-01-01T00:00:00Z' }];
    open('/shelf/dnf');
    expect(await screen.findByRole('link', { name: 'Import books' })).toHaveAttribute('href', '/import');
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument();
});
