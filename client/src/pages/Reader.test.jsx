import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { Reader } from './Reader';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));

const BOOKS = [
    { shelf: 'read', bookId: 'b1', title: 'Dune', author: 'Frank', imageLink: null, rating: 4.5 },
    { shelf: 'reading', bookId: 'b2', title: 'Circe', author: 'Madeline', imageLink: null, rating: null },
];
const REVIEWS = [
    { bookId: 'b1', title: 'Dune', author: 'Frank', imageLink: null, rating: 4.5, review: 'So much <b>sand</b>', reviewedAt: '2026-12-20T20:00:00Z' },
    { bookId: 'b3', title: 'Emma', author: 'Jane', imageLink: null, rating: 3, review: '', reviewedAt: '2026-12-10T20:00:00Z' },
];

const open = (path) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>
            <Route path="/readers/:username/:tab?" element={<Reader user={{ username: 'amy' }} />} />
            <Route path="/shelf" element={<p>My own shelf</p>} />
        </Routes>
    </MemoryRouter>
);

beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url) => ({ data: url.endsWith('/books') ? BOOKS : url.endsWith('/reviews') ? REVIEWS : { username: 'ben', picture: 'abc' } }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => window.confirm.mockRestore());

test('shows a friend’s shelves with their ratings', async () => {
    open('/readers/ben');
    expect(await screen.findByRole('link', { name: /Dune.*4.5 out of 5, their rating/ })).toHaveAttribute('href', '/books/b1');
    expect(screen.getByRole('heading', { name: 'ben’s books' })).toBeInTheDocument();
    expect(screen.queryByText('Circe')).not.toBeInTheDocument();
    expect(api.get.mock.calls.flat()).toEqual(['readers/ben', 'readers/ben/books', 'readers/ben/reviews']);
    expect(document.querySelector('.reader-name img').src).toMatch(/readers\/ben\/picture\?v=abc$/);

    fireEvent.click(screen.getByRole('link', { name: 'Reading 1' }));
    expect(screen.getByText('Circe', { selector: '.book-title' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Did not finish 0' }));
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(3);
});

test('shows a friend’s ratings and reviews as plain text', async () => {
    open('/readers/ben/reviews');
    expect(await screen.findByText('So much <b>sand</b>')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ratings and reviews 2' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Emma' })).toHaveAttribute('href', '/books/b3');
    expect(screen.getByRole('img', { name: '3 out of 5' })).toBeInTheDocument();
});

test('explains when you are not friends, or the page cannot load', async () => {
    api.get.mockRejectedValue({ response: { status: 404 } });
    const { unmount } = open('/readers/zed');
    expect(await screen.findByText('You aren’t friends with zed, or that username doesn’t exist.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Friends' })).toHaveAttribute('href', '/friends');
    unmount();

    api.get.mockRejectedValue(new Error('Offline'));
    open('/readers/ben');
    expect(await screen.findByText('These books could not be loaded. Please try again later.')).toBeInTheDocument();
});

test.each([
    ['Remove friend', 'delete', ['friends/ben'], 'ben is no longer your friend.'],
    ['Block', 'post', ['blocks', { username: 'ben' }], 'ben is blocked.'],
])('%s asks first, then hides their books', async (name, method, request, message) => {
    api[method].mockResolvedValue({});
    open('/readers/ben');
    const button = await screen.findByRole('button', { name });
    window.confirm.mockReturnValue(false);
    fireEvent.click(button);
    expect(api[method]).not.toHaveBeenCalled();

    window.confirm.mockReturnValue(true);
    fireEvent.click(button);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(api[method]).toHaveBeenCalledWith(...request);
    expect(screen.queryByText('Dune')).not.toBeInTheDocument();
});

test('keeps showing their books if removing fails', async () => {
    api.delete.mockRejectedValue(new Error('Offline'));
    open('/readers/ben');
    fireEvent.click(await screen.findByRole('button', { name: 'Remove friend' }));
    expect(await screen.findByText('Something went wrong. Please try again later.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove friend' })).toBeEnabled());
    expect(screen.getByText('Dune', { selector: '.book-title' })).toBeInTheDocument();
});

test('your own username opens your bookshelf', () => {
    open('/readers/amy');
    expect(screen.getByText('My own shelf')).toBeInTheDocument();
});
