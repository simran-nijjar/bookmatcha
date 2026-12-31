import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { BookRecommendations } from './BookRecommendations';
import { BookResults } from './BookResults';
import { UserAccount } from './UserAccount';
import { UserBooks } from './UserBooks';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));

const open = (path, element, route = path) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>
            <Route path={route} element={element} />
            <Route path="/books/:id" element={<p>Book page</p>} />
        </Routes>
    </MemoryRouter>
);

beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
});

test('a search result opens from its title button, with one request', async () => {
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === 'google-books/search' ? { items: [{ id: 'b1', volumeInfo: { title: 'Dune' } }], hasMore: false } : [],
    }));
    api.post.mockResolvedValue({ status: 200 });
    open('/search?q=dune', <BookResults />, '/search');

    fireEvent.click(await screen.findByRole('button', { name: 'Dune' }));
    expect(await screen.findByText('Book page')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledTimes(1);
});

test('shelves are links', async () => {
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === 'shelves' ? [{ shelf_id: 1, slug: 'read', name: 'Read', shelf_type: 'system', book_count: 0 }] : [],
    }));
    open('/shelf', <UserBooks />);
    expect(await screen.findByRole('link', { name: 'Read' })).toHaveAttribute('href', '/shelf/read');
});

test('account boxes have labels, and names can be saved', async () => {
    api.get.mockResolvedValue({ data: { username: 'amy', firstName: null, lastName: null } });
    api.put.mockResolvedValue({ status: 200 });
    open('/account', <UserAccount />);

    fireEvent.change(await screen.findByLabelText('First name'), { target: { value: 'Amy' } });
    for (const label of ['Last name', 'Current password', 'New password', 'Confirm new password']) {
        expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    fireEvent.submit(screen.getByLabelText('First name').closest('form'));
    expect(await screen.findByText('First name updated successfully!')).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith('users/userid', { firstName: 'Amy' });
});

test('recommendations show why each book was picked, 20 at a time', async () => {
    const books = Array.from({ length: 21 }, (_, i) => ({ bookId: `b${i}`, title: `Book ${i}`, author: 'Ann', imageLink: '', reason: `Because you liked Dune ${i}`, averageRating: null }));
    api.get.mockResolvedValue({ data: { personalized: true, books } });
    open('/recommendations', <BookRecommendations />);

    expect(await screen.findByText('Because you liked Dune 0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book 20' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('button', { name: 'Book 20' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
});
