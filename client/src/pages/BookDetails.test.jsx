import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { BookDetails } from './BookDetails';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

let readerReviews;

const open = (isLoggedIn = true) => render(
    <MemoryRouter initialEntries={['/books/b1']}>
        <Routes><Route path="/books/:id" element={<BookDetails isLoggedIn={isLoggedIn} />} /></Routes>
    </MemoryRouter>
);

beforeEach(() => {
    vi.clearAllMocks();
    readerReviews = [{ BookReviewID: 1, user_name: 'bea', rating: '4.0', written_review: 'Good', created_at: '2026-12-30T12:00:00Z' }];
    api.get.mockImplementation(async (url) => ({
        data: url === 'google-books/books/b1' ? { id: 'b1', volumeInfo: { title: 'Dune', authors: ['Frank'], description: '<b>Sand</b><img src=x onerror=alert(1)>' } }
            : url === 'user-books/b1' ? null
                : ['shelves', 'reviews/books/user'].includes(url) ? []
                    : url === 'friends' ? { friends: [{ username: 'cat' }, { username: 'dan' }], received: [{ username: 'eve' }], sent: [] }
                        : readerReviews,
    }));
    api.post.mockResolvedValue({ status: 200 });
    api.put.mockResolvedValue({ status: 200 });
});

test('a book without reviews invites the first one', async () => {
    readerReviews = [];
    open();
    expect(await screen.findByText('No reviews yet. If you’ve read it, yours could be the first.')).toBeInTheDocument();
});

test('visitors see reviews and a log in link, and unsafe descriptions are cleaned', async () => {
    const { container } = open(false);
    expect(await screen.findByText('Good')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Want to read' })).not.toBeInTheDocument();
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

test('reviews show the reader’s picture, or their initial', async () => {
    readerReviews = ['bea', 'cat'].map((name, index) => ({ BookReviewID: index, user_name: name, picture: index ? null : 'abc', rating: '4.0', written_review: `From ${name}`, created_at: '2026-12-30T12:00:00Z' }));
    open();
    await screen.findByText('From cat');
    const [bea, cat] = ['bea', 'cat'].map((name) => screen.getByText(`From ${name}`).closest('article').querySelector('.picture-small'));
    expect(bea.querySelector('img').src).toMatch(/readers\/bea\/picture\?v=abc$/);
    expect(cat).toHaveTextContent('c');
});

describe('friends’ reviews', () => {
    const getOrder = () => screen.getAllByRole('article').map((article) => article.querySelector('.review-heading > strong, .review-heading > a').textContent);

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
