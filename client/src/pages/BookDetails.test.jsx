import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { BookDetails } from './BookDetails';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const SHELVES = [
    { shelf_id: 1, slug: 'want_to_read', name: 'Want to Read', shelf_type: 'system' },
    { shelf_id: 2, slug: 'read', name: 'Read', shelf_type: 'system' },
];

let review;
let entry;
let readerReviews;

const open = (isLoggedIn = true) => render(
    <MemoryRouter initialEntries={['/books/b1']}>
        <Routes><Route path="/books/:id" element={<BookDetails isLoggedIn={isLoggedIn} />} /></Routes>
    </MemoryRouter>
);

beforeEach(() => {
    vi.clearAllMocks();
    review = null;
    entry = null;
    readerReviews = [{ BookReviewID: 1, user_name: 'bea', rating: '4.0', written_review: 'Good', created_at: '2026-12-30T12:00:00Z' }];
    api.get.mockImplementation(async (url) => ({
        data: url === 'google-books/books/b1' ? { id: 'b1', volumeInfo: { title: 'Dune', authors: ['Frank'], description: '<b>Sand</b><img src=x onerror=alert(1)>' } }
            : url === 'shelves' ? SHELVES
                : url === 'user-books/b1' ? entry
                    : url === 'reviews/books/user' ? (review ? [review] : [])
                        : url === 'friends' ? { friends: [{ username: 'cat' }, { username: 'dan' }], received: [{ username: 'eve' }], sent: [] }
                            : readerReviews,
    }));
    api.post.mockResolvedValue({ status: 200 });
    api.put.mockResolvedValue({ status: 200 });
});

test('choosing a shelf adds the book, and moving it keeps only the dates that fit', async () => {
    open();
    const shelf = await screen.findByLabelText('Shelf');
    await waitFor(() => expect(shelf).toBeEnabled());
    expect(shelf).toHaveValue('');

    entry = { shelfSlug: 'read', media_type: 'print', start_date: '2026-01-01', finished_date: '2026-01-09', updated_at: '1' };
    fireEvent.change(shelf, { target: { value: 'read' } });
    expect(await screen.findByLabelText('Finished')).toHaveValue('2026-01-09');
    expect(api.post.mock.calls).toEqual([
        ['books/insertbook', { bookId: 'b1' }],
        ['user-books', { bookId: 'b1', shelfId: 2, mediaType: null, startDate: null, finishedDate: null }],
    ]);

    fireEvent.change(shelf, { target: { value: 'want_to_read' } });
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('user-books', { bookId: 'b1', shelfId: 1, mediaType: 'print', startDate: null, finishedDate: null }));
});

test('a star saves straight away without posting or losing the unfinished review', async () => {
    open();
    const text = await screen.findByLabelText('Review (optional)');
    fireEvent.change(text, { target: { value: 'Half a thou' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post review' }));
    expect(screen.getByText('Please choose a star rating first.')).toBeInTheDocument();

    review = { written_review: '', rating: '4.0' };
    fireEvent.change(screen.getByRole('slider'), { target: { value: '4' } });
    await act(async () => fireEvent.keyDown(screen.getByRole('slider'), { key: 'Enter' }));
    expect(await screen.findByText('Your rating was saved.')).toBeInTheDocument();
    expect(api.post).toHaveBeenLastCalledWith('reviews', { bookId: 'b1', writtenReview: '', rating: 4 });
    expect(text).toHaveValue('Half a thou');

    fireEvent.click(await screen.findByRole('button', { name: 'Post review' }));
    expect(await screen.findByText('Your review was posted.')).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith('reviews', { bookId: 'b1', writtenReview: 'Half a thou', rating: 4 });
});

test('visitors see reviews and a log in link, and unsafe descriptions are cleaned', async () => {
    const { container } = open(false);
    expect(await screen.findByText('Good')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByLabelText('Shelf')).not.toBeInTheDocument();
    expect(container.querySelector('.description').innerHTML).toBe('<p>Sand</p>');
    expect(screen.getByText('4.0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Read more' })).not.toBeInTheDocument();
});

test('Read more appears only when the text does not fit', async () => {
    const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(500);
    open(false);
    const button = await screen.findByRole('button', { name: 'Read more' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Read less' })).toHaveAttribute('aria-expanded', 'true');
    height.mockRestore();
});

describe('friends’ reviews', () => {
    const getOrder = () => screen.getAllByRole('article').map((article) => article.querySelector('.review-heading').firstChild.textContent);

    beforeEach(() => {
        readerReviews = [['bea', 5, 30], ['cat', 2, 10], ['dan', 4, 5], ['eve', 3, 29]].map(([name, rating, day], index) => ({
            BookReviewID: index, user_name: name, rating: `${rating}.0`, written_review: `From ${name}`, created_at: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`,
        }));
    });

    test('come first in every sort order, with a label and a link', async () => {
        open();
        await screen.findByText('From cat');
        expect(getOrder()).toEqual(['cat', 'dan', 'bea', 'eve']);
        expect(screen.getAllByText('Friend')).toHaveLength(2);
        expect(screen.getByRole('link', { name: 'cat' })).toHaveAttribute('href', '/readers/cat');
        expect(screen.queryByRole('link', { name: 'eve' })).not.toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Sort reviews'), { target: { value: 'highest' } });
        expect(getOrder()).toEqual(['dan', 'cat', 'bea', 'eve']);
    });

    test('are not marked for visitors, or when the friends list cannot be loaded', async () => {
        const { unmount } = open(false);
        await screen.findByText('From cat');
        expect(getOrder()).toEqual(['bea', 'eve', 'cat', 'dan']);
        expect(api.get).not.toHaveBeenCalledWith('friends');
        unmount();

        const load = api.get.getMockImplementation();
        api.get.mockImplementation(async (url) => {
            if (url === 'friends') throw new Error('Offline');
            return load(url);
        });
        open();
        await screen.findByText('From cat');
        expect(screen.queryByText('Friend')).not.toBeInTheDocument();
    });
});
