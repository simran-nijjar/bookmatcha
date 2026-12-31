import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import api from '../api/api';
import { BookDetails } from './BookDetails';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const SHELVES = [['read', 'Read'], ['want_to_read', 'Want to Read'], ['dnf', 'Did Not Finish'], ['reading', 'Reading']]
    .map(([slug, name], index) => ({ shelf_id: index + 1, slug, name, shelf_type: 'system' }));
const getShelfId = (slug) => SHELVES.find((shelf) => shelf.slug === slug).shelf_id;

let review;
let entry;

const saveReview = async (url, { rating, writtenReview }) => {
    review = { BookReviewID: 7, rating: String(rating), written_review: writtenReview };
    entry = { ...entry, shelfSlug: entry?.shelfSlug ?? 'read' };
};

const open = async () => {
    render(
        <MemoryRouter initialEntries={['/books/b1']}>
            <Routes><Route path="/books/:id" element={<BookDetails isLoggedIn />} /></Routes>
        </MemoryRouter>
    );
    await screen.findByRole('group', { name: 'Rate this book' });
};

const button = (name) => screen.getByRole('button', { name });
const press = (name) => fireEvent.click(button(name));
const shelfSaves = () => api.post.mock.calls.filter(([url]) => url === 'user-books').map(([, body]) => body);

beforeEach(() => {
    vi.clearAllMocks();
    review = null;
    entry = null;
    api.get.mockImplementation(async (url) => ({
        data: {
            'pages/books/b1': { book: { bookId: 'b1', title: 'Dune', authors: ['Frank'], synopsis: [], imageLink: '' }, reviews: [], mainBookId: 'b1', moreByAuthor: [], similarBooks: [], hasSimilarPage: false },
            shelves: SHELVES,
            'user-books/b1': entry,
            'reviews/books/user': review ? [review] : [],
            friends: { friends: [], received: [], sent: [] },
        }[url] ?? [],
    }));
    api.post.mockImplementation(async (url, body) => {
        if (url === 'reviews') await saveReview(url, body);
        if (url === 'user-books') {
            entry = { shelfSlug: SHELVES.find((shelf) => shelf.shelf_id === body.shelfId).slug, media_type: body.mediaType, start_date: body.startDate, finished_date: body.finishedDate };
        }
        return { data: {} };
    });
    api.put.mockImplementation(saveReview);
    api.delete.mockImplementation(async (url) => {
        if (url === 'reviews/7') review = null;
        if (url === 'user-books/b1') entry = { ...entry, shelfSlug: null };
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
    window.confirm.mockRestore();
    vi.useRealTimers();
});

describe('shelf', () => {
    test('one click adds the book to Want to read, straight away', async () => {
        await open();
        press('Want to read');
        expect(button('Shelf: Want to read')).toHaveFocus();
        await waitFor(() => expect(shelfSaves()).toEqual([{ bookId: 'b1', shelfId: getShelfId('want_to_read'), mediaType: null, startDate: null, finishedDate: null }]));
        expect(api.post.mock.calls[0]).toEqual(['books/insertbook', { bookId: 'b1' }]);
        expect(screen.queryByLabelText('Started')).not.toBeInTheDocument();
    });

    test('the menu lists the shelves in order, marks the current one, and changes it without losing hidden dates', async () => {
        entry = { shelfSlug: 'read', media_type: 'print', start_date: '2026-01-01', finished_date: '2026-01-09' };
        await open();
        const opener = button('Shelf: Read');
        expect(opener).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(opener);
        expect(opener).toHaveAttribute('aria-expanded', 'true');
        const menu = document.getElementById(opener.getAttribute('aria-controls'));
        expect(within(menu).getAllByRole('button').map((option) => option.textContent)).toEqual(['Want to read', 'Reading', 'Read', 'Did not finish', 'Remove from shelf']);
        expect(within(menu).getByRole('button', { pressed: true })).toHaveTextContent('Read');

        press('Reading');
        expect(button('Shelf: Reading')).toHaveFocus();
        expect(menu).not.toBeVisible();
        expect(screen.getByLabelText('Started')).toHaveValue('2026-01-01');
        expect(screen.queryByLabelText('Finished')).not.toBeInTheDocument();
        await waitFor(() => expect(shelfSaves()).toEqual([{ bookId: 'b1', shelfId: getShelfId('reading'), mediaType: 'print', startDate: '2026-01-01', finishedDate: '2026-01-09' }]));
    });

    test('Escape and clicking outside close the menu', async () => {
        await open();
        const opener = button('Choose another shelf');
        fireEvent.click(opener);
        expect(screen.queryByRole('button', { name: 'Remove from shelf' })).not.toBeInTheDocument();
        button('Reading').focus();
        fireEvent.keyDown(document.activeElement, { key: 'Escape' });
        expect(opener).toHaveFocus();
        expect(opener).toHaveAttribute('aria-expanded', 'false');

        fireEvent.click(opener);
        fireEvent.pointerDown(screen.getByRole('heading', { name: 'Dune' }));
        expect(opener).toHaveAttribute('aria-expanded', 'false');
    });

    test('removing keeps the rating, and the dates come back when it is added again', async () => {
        entry = { shelfSlug: 'reading', media_type: 'ebook', start_date: '2026-01-01', finished_date: null };
        review = { BookReviewID: 7, rating: '4.0', written_review: '' };
        await open();
        press('Shelf: Reading');
        press('Remove from shelf');
        expect(button('Choose another shelf')).toHaveFocus();
        await waitFor(() => expect(api.delete.mock.calls).toEqual([['user-books/b1']]));
        expect(screen.getByText('4 out of 5')).toBeInTheDocument();

        press('Choose another shelf');
        press('Reading');
        expect(screen.getByLabelText('Started')).toHaveValue('2026-01-01');
        await waitFor(() => expect(shelfSaves()[0]).toMatchObject({ mediaType: 'ebook', startDate: '2026-01-01' }));
    });

    test('a failed save brings the old shelf back and says so', async () => {
        entry = { shelfSlug: 'reading' };
        api.post.mockRejectedValue(new Error('Offline'));
        await open();
        press('Shelf: Reading');
        press('Read');
        expect(button('Shelf: Read')).toBeInTheDocument();
        expect(await screen.findByText('That could not be saved. Please try again.')).toBeInTheDocument();
        expect(button('Shelf: Reading')).toHaveFocus();
    });
});

describe('dates and format', () => {
    beforeEach(() => {
        entry = { shelfSlug: 'read', media_type: null, start_date: '2026-01-05', finished_date: '2026-01-09' };
    });

    test('save by themselves, once, and briefly say Saved', async () => {
        await open();
        vi.useFakeTimers();
        const started = screen.getByLabelText('Started');
        fireEvent.change(started, { target: { value: '0002-01-01' } });
        await act(() => vi.advanceTimersByTimeAsync(1000));
        expect(shelfSaves()).toEqual([]);
        fireEvent.change(started, { target: { value: '2026-01-02' } });
        fireEvent.change(started, { target: { value: '2026-01-03' } });
        await act(() => vi.advanceTimersByTimeAsync(600));
        expect(shelfSaves()).toEqual([{ bookId: 'b1', shelfId: getShelfId('read'), mediaType: null, startDate: '2026-01-03', finishedDate: '2026-01-09' }]);
        expect(screen.getByText('Saved')).toBeInTheDocument();
        await act(() => vi.advanceTimersByTimeAsync(2100));
        expect(screen.queryByText('Saved')).not.toBeInTheDocument();

        await act(async () => fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'ebook' } }));
        expect(shelfSaves().at(-1)).toMatchObject({ mediaType: 'ebook', startDate: '2026-01-03', finishedDate: '2026-01-09' });
    });

    test('Finished cannot be before Started', async () => {
        await open();
        const finished = screen.getByLabelText('Finished');
        fireEvent.change(finished, { target: { value: '2026-01-01' } });
        fireEvent.blur(finished);
        expect(screen.getByText('Finished can’t be before Started.')).toBeInTheDocument();
        expect(shelfSaves()).toEqual([]);

        fireEvent.change(finished, { target: { value: '2026-01-06' } });
        fireEvent.blur(finished);
        await waitFor(() => expect(shelfSaves()).toHaveLength(1));
        expect(screen.queryByText('Finished can’t be before Started.')).not.toBeInTheDocument();
    });

    test('a failed save restores the date', async () => {
        await open();
        api.post.mockRejectedValue(new Error('Offline'));
        const started = screen.getByLabelText('Started');
        fireEvent.change(started, { target: { value: '2026-01-02' } });
        fireEvent.blur(started);
        expect(await screen.findByText('That could not be saved. Please try again.')).toBeInTheDocument();
        expect(started).toHaveValue('2026-01-05');
    });
});

describe('rating and review', () => {
    test('rating a book that is not on a shelf adds it to Read', async () => {
        await open();
        expect(screen.getByRole('heading', { name: 'Read it? Rate it' })).toBeInTheDocument();
        expect(screen.getByText('Not rated yet')).toBeInTheDocument();
        press('4 stars');
        expect(screen.getByText('4 out of 5')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Your rating' })).toBeInTheDocument();
        expect(button('Shelf: Read')).toBeInTheDocument();
        expect(await screen.findByText('Rating saved, and added to your Read shelf.')).toHaveAttribute('aria-live', 'polite');
        expect(api.post).toHaveBeenLastCalledWith('reviews', { bookId: 'b1', rating: 4, writtenReview: '' });
        expect(shelfSaves()).toEqual([]);
    });

    test('rating a book on another shelf does not move it', async () => {
        entry = { shelfSlug: 'reading' };
        await open();
        press('3 stars');
        expect(await screen.findByText('Rating saved.')).toBeInTheDocument();
        expect(button('Shelf: Reading')).toBeInTheDocument();
    });

    test('a failed rating restores the old rating and shelf', async () => {
        api.post.mockRejectedValue(new Error('Offline'));
        await open();
        press('4 stars');
        expect(await screen.findByText('That could not be saved. Please try again.')).toBeInTheDocument();
        expect(screen.getByText('Not rated yet')).toBeInTheDocument();
        expect(button('Choose another shelf')).toBeInTheDocument();
    });

    test('a review needs text and a rating, and can be posted then edited', async () => {
        await open();
        press('Write a review');
        expect(screen.getByLabelText('Your review')).toHaveAccessibleDescription('Your review, rating and username will be visible to everyone.');
        const text = screen.getByLabelText('Your review');
        expect(text).toHaveFocus();
        expect(button('Post review')).toBeDisabled();
        fireEvent.change(text, { target: { value: 'So much sand' } });
        press('Post review');
        expect(await screen.findByText('Please choose a star rating first.')).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();

        press('5 stars');
        await screen.findByText('Rating saved, and added to your Read shelf.');
        expect(text).toHaveValue('So much sand');
        expect(review.written_review).toBe('');
        press('Post review');
        expect(await screen.findByText('Your review was posted.')).toBeInTheDocument();
        expect(api.put).toHaveBeenLastCalledWith('reviews', { bookId: 'b1', rating: 5, writtenReview: 'So much sand' });
        expect(button('Edit your review')).toHaveFocus();

        press('Edit your review');
        expect(screen.getByLabelText('Your review')).toHaveValue('So much sand');
        fireEvent.change(screen.getByLabelText('Your review'), { target: { value: 'Less sand please' } });
        press('Post review');
        await waitFor(() => expect(review.written_review).toBe('Less sand please'));
    });

    test('Cancel changes nothing, a failed post keeps the text, and the count only appears near the limit', async () => {
        review = { BookReviewID: 7, rating: '4.0', written_review: 'Mine' };
        await open();
        press('Edit your review');
        fireEvent.change(screen.getByLabelText('Your review'), { target: { value: 'x'.repeat(1800) } });
        expect(screen.queryByText(/characters left/)).not.toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Your review'), { target: { value: 'x'.repeat(1801) } });
        expect(screen.getByText('199 characters left')).toBeInTheDocument();
        press('Cancel');
        expect(button('Edit your review')).toHaveFocus();
        expect(api.put).not.toHaveBeenCalled();

        press('Edit your review');
        expect(screen.getByLabelText('Your review')).toHaveValue('Mine');
        api.put.mockRejectedValue(new Error('Offline'));
        fireEvent.change(screen.getByLabelText('Your review'), { target: { value: 'Changed' } });
        press('Post review');
        expect(await screen.findByText('That could not be saved. Please try again.')).toBeInTheDocument();
        expect(screen.getByLabelText('Your review')).toHaveValue('Changed');
    });

    test('Clear removes a rating, and asks first if it would delete a written review', async () => {
        entry = { shelfSlug: 'read' };
        review = { BookReviewID: 7, rating: '4.0', written_review: 'Mine' };
        await open();
        window.confirm.mockReturnValue(false);
        press('Clear your rating');
        expect(api.delete).not.toHaveBeenCalled();

        window.confirm.mockReturnValue(true);
        press('Clear your rating');
        expect(await screen.findByText('Rating cleared.')).toBeInTheDocument();
        expect(api.delete.mock.calls).toEqual([['reviews/7']]);
        expect(button('Write a review')).toBeInTheDocument();
        expect(button('Shelf: Read')).toBeInTheDocument();

        press('2 stars');
        await screen.findByText('Rating saved.');
        window.confirm.mockClear();
        press('Clear your rating');
        await screen.findByText('Rating cleared.');
        expect(window.confirm).not.toHaveBeenCalled();
    });
});
