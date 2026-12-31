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
        <Routes><Route path={route} element={element} /></Routes>
    </MemoryRouter>
);

beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
});

test('search results are links, with ratings once they arrive', async () => {
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === 'google-books/search'
            ? { items: [{ id: 'b1', volumeInfo: { title: 'Dune' } }], hasMore: false }
            : [{ BookID: 'b1', AverageRating: '4.5000', RatingCount: 2 }],
    }));
    open('/search?q=dune', <BookResults />, '/search');

    expect(await screen.findByRole('link', { name: /Dune/ })).toHaveAttribute('href', '/books/b1');
    expect(await screen.findByRole('img', { name: '4.5 out of 5, 2 ratings' })).toBeInTheDocument();
    expect(screen.getByText('1 book')).toBeInTheDocument();
});

test('shelf tabs switch between shelves, including custom ones', async () => {
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === 'shelves' ? [
            { shelf_id: 3, slug: 'beach', name: 'Beach', shelf_type: 'custom' },
            { shelf_id: 2, slug: 'dnf', name: 'Did Not Finish', shelf_type: 'system' },
            { shelf_id: 1, slug: 'read', name: 'Read', shelf_type: 'system' },
        ] : [
            { book_id: 'b1', shelf_id: 1, bookTitle: 'Dune', created_at: '2026-01-01T00:00:00Z' },
            { book_id: 'b2', shelf_id: 3, bookTitle: 'Emma', created_at: '2026-01-01T00:00:00Z' },
        ],
    }));
    open('/shelf', <UserBooks />, '/shelf/:shelfSlug?');

    expect(await screen.findByRole('link', { name: 'Read 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Dune', { selector: '.book-title' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Beach 1' }));
    expect(screen.getByText('Emma', { selector: '.book-title' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Did not finish 0' }));
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument();
});

test('names are saved together, and can be cleared', async () => {
    api.put.mockResolvedValue({ status: 200 });
    const onUserChange = vi.fn();
    open('/account', <UserAccount user={{ username: 'amy', firstName: null, lastName: 'Lee' }} onUserChange={onUserChange} />);

    expect(screen.getByRole('heading', { name: 'Hello, amy' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: ' Amy ' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));

    expect(await screen.findByText('Your name was saved.')).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith('users/userid', { firstName: 'Amy', lastName: '' });
    expect(onUserChange).toHaveBeenCalledWith({ username: 'amy', firstName: 'Amy', lastName: '' });
});

test('a new password is checked before anything is sent, then the boxes are cleared', async () => {
    const [currentPassword, newPassword] = [crypto.randomUUID(), `Aa1!${crypto.randomUUID()}`];
    api.post.mockResolvedValue({ status: 200 });
    api.put.mockResolvedValue({ status: 200 });
    open('/account', <UserAccount user={{ username: 'amy' }} />);
    const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    fill('Current password', currentPassword);
    fill('New password', newPassword);
    fill('Confirm password', `${newPassword}x`);
    submit();
    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    fill('Confirm password', newPassword);
    submit();
    expect(await screen.findByText('Your password was updated.')).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith('users/password', { currentPassword, newPassword });
    expect(screen.getByLabelText('New password')).toHaveValue('');
});

test('recommendations show why each book was picked, 20 at a time', async () => {
    const books = Array.from({ length: 21 }, (_, i) => ({ bookId: `b${i}`, title: `Book ${i}`, author: 'Ann', imageLink: '', reason: `Because you liked Dune ${i}`, averageRating: null, ratingCount: 0 }));
    api.get.mockResolvedValue({ data: { personalized: true, books } });
    open('/recommendations', <BookRecommendations />);

    expect(await screen.findByText('Because you liked Dune 0')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Book 20/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('link', { name: /Book 20/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
});
