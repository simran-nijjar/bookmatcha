import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import api from '../api/api';
import { HomePage } from './HomePage';

vi.mock('../api/api', () => ({ default: { get: vi.fn() } }));

const onFriendCardsChange = vi.fn();
const yesterday = new Date(new Date().setHours(12, 0, 0, 0) - 86400000).toISOString();
const toCard = (username, details) => ({ username, type: 'rated', happenedAt: yesterday, bookCount: 1, book: { bookId: 'one', title: 'Dune', author: 'Frank Herbert', imageLink: null, rating: 5 }, ...details });
let answerCards;

const open = async (props) => {
    render(<HomePage isLoggedIn friendCards={1} onFriendCardsChange={onFriendCardsChange} {...props} />, { wrapper: MemoryRouter });
    await screen.findByText('No books have been rated yet.');
};
const heading = (level, name) => screen.getByRole('heading', { level, name });
const cards = () => screen.getAllByRole('link').filter((link) => link.classList.contains('home-card'));
const expectNoSection = () => {
    expect(heading(1, 'Top rated by readers')).toBeInTheDocument();
    expect(screen.queryByText('From your friends')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See all activity' })).not.toBeInTheDocument();
};

beforeEach(() => {
    vi.clearAllMocks();
    answerCards = async () => ({ data: { cards: [] } });
    api.get.mockImplementation((url) => (url === 'friends/recent' ? answerCards() : Promise.resolve({ data: url === 'recommendations' ? { books: [] } : [] })));
});

afterEach(() => vi.unstubAllGlobals());

test('shows what friends did, above the top rated books', async () => {
    answerCards = async () => ({ data: { cards: [
        toCard('dan'),
        toCard('fay', { bookCount: 5 }),
        toCard('gus', { type: 'started', book: { bookId: 'two', title: 'Emma', author: null, imageLink: null, rating: null } }),
    ] } });
    await open({ friendCards: 3 });
    expect(heading(1, 'From your friends')).toBeInTheDocument();
    expect(heading(2, 'Top rated by readers')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all activity' })).toHaveAttribute('href', '/friends?tab=activity');
    const lines = cards().map((card) => [card.getAttribute('href'), ...[...card.querySelector('.friend-card-text').children].map((line) => line.textContent)]);
    expect(lines).toEqual([
        ['/books/one', 'dan rated', 'Dune', '5 out of 5, yesterday'],
        ['/friends?tab=activity', 'fay rated 5 books', 'Dune and 4 more', 'Yesterday'],
        ['/books/two', 'gus started reading', 'Emma', 'Yesterday'],
    ]);
    expect(onFriendCardsChange).toHaveBeenCalledWith(3);
});

test('is left out when there is nothing to show, or the request fails', async () => {
    await open();
    expectNoSection();
    answerCards = async () => { throw new Error('Offline'); };
    document.body.innerHTML = '';
    await open();
    expectNoSection();
});

test('visitors never see it or ask for it', async () => {
    await open({ isLoggedIn: false });
    expectNoSection();
    expect(api.get).not.toHaveBeenCalledWith('friends/recent', expect.anything());
});

test('keeps room while loading, without holding up the other books', async () => {
    let finish;
    answerCards = () => new Promise((resolve) => { finish = resolve; });
    await open({ friendCards: 2 });
    const section = heading(1, 'From your friends').closest('section');
    expect(within(section).getByRole('status')).toHaveTextContent('Loading your friends’ books...');
    expect(section.querySelectorAll('.skeleton')).toHaveLength(2);
    await act(async () => finish({ data: { cards: [toCard('dan'), toCard('fay')] } }));
    expect(cards()).toHaveLength(2);
});

test('cards there is no room for wait until the next visit', async () => {
    answerCards = async () => ({ data: { cards: [toCard('dan'), toCard('fay')] } });
    await open({ friendCards: 0 });
    expectNoSection();
    expect(onFriendCardsChange).toHaveBeenCalledWith(2);

    document.body.innerHTML = '';
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    await open({ friendCards: 1 });
    expect(cards()).toHaveLength(1);
});
