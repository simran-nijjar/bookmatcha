import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { BookRecommendations } from './BookRecommendations';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const SHELVES = [{ shelf_id: 1, slug: 'read' }, { shelf_id: 2, slug: 'want_to_read' }];

let all;
let hidden;
let shelves;
let personalized;
let failing;

const makeBooks = (count, start, reason, author) => Array.from({ length: count }, (_, i) => {
    const name = author ?? `Writer ${start + i}`;
    return { bookId: `b${start + i}`, title: `Book ${start + i}`, author: name, mainAuthor: name.split(', ')[0], imageLink: '', reason };
});

const getHidden = () => {
    const rows = [...hidden].map(([bookId, reason]) => ({ ...all.find((book) => book.bookId === bookId), reason }));
    const names = [...new Set(rows.filter((row) => row.reason === 'author').map((row) => row.mainAuthor))];
    return {
        books: rows.filter((row) => row.reason !== 'author'),
        authors: names.map((name) => ({ name, bookIds: rows.filter((row) => row.reason === 'author' && row.mainAuthor === name).map((row) => row.bookId) })),
    };
};

const answer = (method) => async (url, body) => {
    const id = url.split('/').at(-1);
    if (failing && url.startsWith(failing)) throw new Error('Offline');
    if (url === 'recommendations') return { data: { personalized, books: all.filter((book) => !hidden.has(book.bookId)) } };
    if (url === 'recommendations/hidden') return { data: getHidden() };
    if (url === 'shelves') return { data: SHELVES };
    if (url.startsWith('recommendations/hidden/')) {
        if (method === 'put') hidden.set(id, body.reason);
        else hidden.delete(id);
    } else if (url === 'user-books') {
        shelves.set(body.bookId, SHELVES.find((shelf) => shelf.shelf_id === body.shelfId).slug);
    } else if (url.startsWith('user-books/')) {
        if (method === 'delete') shelves.delete(id);
        else return { data: shelves.has(id) ? { shelfSlug: shelves.get(id) } : null };
    }
    return { data: {} };
};

const open = (path = '/recommendations') => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/recommendations/hidden?" element={<BookRecommendations />} /></Routes>
    </MemoryRouter>
);

const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const settle = (check) => waitFor(check);

beforeEach(() => {
    vi.clearAllMocks();
    all = [...makeBooks(8, 0, 'Because you liked Dune'), ...makeBooks(1, 8, 'Similar to Emma'), ...makeBooks(1, 9, 'Because you liked It')];
    hidden = new Map();
    shelves = new Map();
    personalized = true;
    failing = null;
    for (const method of ['get', 'post', 'put', 'delete']) api[method].mockImplementation(answer(method));
});

test('books are grouped by reason, six at a time, with small groups together', async () => {
    open();
    const group = (await screen.findByRole('heading', { name: 'Because you liked Dune' })).closest('section');
    expect(within(group).getAllByRole('link')).toHaveLength(6);
    press('Show more: Because you liked Dune');
    expect(within(group).getAllByRole('link')).toHaveLength(8);

    const others = screen.getByRole('heading', { name: 'More for you' }).closest('section');
    expect(within(others).getAllByRole('link')).toHaveLength(2);
    expect(within(others).getByText('Similar to Emma')).toBeInTheDocument();
});

test('a book can be saved and unsaved', async () => {
    open();
    await screen.findByText('Book 0', { selector: '.book-title' });
    press('Want to read: Book 0');
    expect(screen.getByRole('button', { name: 'Saved: Book 0' })).toHaveAttribute('aria-pressed', 'true');
    await settle(() => expect(shelves.get('b0')).toBe('want_to_read'));
    expect(api.post).toHaveBeenCalledWith('books/insertbook', { bookId: 'b0' });
    press('Saved: Book 0');
    await settle(() => expect(shelves.has('b0')).toBe(false));
    expect(screen.getByRole('button', { name: 'Want to read: Book 0' })).toBeInTheDocument();
});

test('removing a book can be undone, and keeps the keyboard in place', async () => {
    open();
    await screen.findByText('Book 1', { selector: '.book-title' });
    const remove = screen.getByRole('button', { name: 'Not interested in Book 1' });
    remove.focus();
    fireEvent.click(remove);
    expect(screen.getByText('Removed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo removing Book 1' })).toHaveFocus();
    expect(await screen.findByRole('link', { name: 'Hidden (1)' })).toBeInTheDocument();
    expect(hidden.get('b1')).toBeNull();

    press('Not my kind of book');
    expect(screen.getByText('We’ll show fewer books like this one.')).toBeInTheDocument();
    await settle(() => expect(hidden.get('b1')).toBe('taste'));

    press('Undo removing Book 1');
    expect(screen.getByRole('button', { name: 'Not interested in Book 1' })).toHaveFocus();
    expect(await screen.findByRole('link', { name: 'Hidden' })).toBeInTheDocument();
    expect(hidden.size).toBe(0);
});

test('a book already read moves to Read, and undo puts it back where it was', async () => {
    open();
    await screen.findByText('Book 0', { selector: '.book-title' });
    press('Want to read: Book 0');
    press('Not interested in Book 0');
    press('Already read it');
    expect(screen.getByText('Moved to Read')).toBeInTheDocument();
    await settle(() => expect([shelves.get('b0'), hidden.size]).toEqual(['read', 0]));
    press('Undo removing Book 0');
    await settle(() => expect(shelves.get('b0')).toBe('want_to_read'));

    press('Not interested in Book 1');
    press('Already read it');
    await settle(() => expect(shelves.get('b1')).toBe('read'));
    press('Undo removing Book 1');
    await settle(() => expect(shelves.has('b1')).toBe(false));
});

test('hiding an author also takes their other books off the page', async () => {
    all = [...makeBooks(3, 0, 'Because you liked Dune', 'Eli, Hana'), ...makeBooks(1, 3, 'Because you liked Dune', 'Hana')];
    open();
    await screen.findByText('Book 0', { selector: '.book-title' });
    press('Not interested in Book 0');
    press('Not this author');
    expect(screen.getByText('We won’t recommend Eli.')).toBeInTheDocument();
    expect(screen.queryByText('Book 1', { selector: '.book-title' })).not.toBeInTheDocument();
    expect(screen.getByText('Book 3', { selector: '.book-title' })).toBeInTheDocument();
    await settle(() => expect(hidden.get('b0')).toBe('author'));
    press('Undo removing Book 0');
    expect(screen.getByText('Book 1', { selector: '.book-title' })).toBeInTheDocument();
    await settle(() => expect(hidden.size).toBe(0));
});

test('a book without a known author has no author choice', async () => {
    all = makeBooks(3, 0, 'Because you liked Dune').map((book) => ({ ...book, author: 'Unknown', mainAuthor: null }));
    open();
    await screen.findByText('Book 0', { selector: '.book-title' });
    press('Not interested in Book 0');
    expect(screen.queryByRole('button', { name: 'Not this author' })).not.toBeInTheDocument();
    await settle(() => expect(hidden.size).toBe(1));
});

test('a change that cannot be saved is put back, with an error', async () => {
    failing = 'recommendations/hidden/';
    open();
    await screen.findByText('Book 0', { selector: '.book-title' });
    press('Not interested in Book 0');
    expect(await screen.findByText('That could not be saved. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not interested in Book 0' })).toBeInTheDocument();
});

test('the hidden list shows books and authors, and can bring them back', async () => {
    hidden = new Map([['b0', null], ['b1', 'author']]);
    open();
    await screen.findByText('Book 2', { selector: '.book-title' });
    press('Not interested in Book 2');
    fireEvent.click(await screen.findByRole('link', { name: 'Hidden (3)' }));

    expect(screen.getByRole('heading', { name: 'Hidden' })).toBeInTheDocument();
    press('Show again: Book 2');
    await settle(() => expect(screen.queryByRole('button', { name: 'Show again: Book 2' })).not.toBeInTheDocument());
    await settle(() => expect(screen.getByRole('heading', { name: 'Hidden' })).toHaveFocus());
    press('Show again: Book 0');
    await settle(() => expect(screen.queryByRole('button', { name: 'Show again: Book 0' })).not.toBeInTheDocument());
    await settle(() => expect(screen.getByRole('button', { name: 'Show again: Writer 1' })).toBeEnabled());
    press('Show again: Writer 1');
    expect(await screen.findByText('Nothing is hidden right now.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Your recommendations' }));
    for (const title of ['Book 0', 'Book 1', 'Book 2']) {
        expect(await screen.findByText(title, { selector: '.book-title' })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Hidden' })).toBeInTheDocument();
});

test('new accounts see popular books, and problems are explained', async () => {
    personalized = false;
    const { unmount } = open();
    expect(await screen.findByText(/Until then, here are some popular ones/)).toBeInTheDocument();
    unmount();
    failing = 'recommendations';
    open();
    expect(await screen.findByText('Your recommendations could not be loaded. Please try again later.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Hidden' }));
    expect(screen.getByText('Your hidden list could not be loaded. Please try again later.')).toBeInTheDocument();
});
