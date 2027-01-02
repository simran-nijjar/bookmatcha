import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import api from './api/api';

vi.mock('./api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const mockApi = ({ loggedIn }) => {
    api.get.mockImplementation((url) => {
        if (url === 'users/userid') {
            return loggedIn ? Promise.resolve({ data: { username: 'amy' } }) : Promise.reject(new Error('Logged out'));
        }
        if (url === 'google-books/search') {
            return Promise.resolve({ data: { items: [{ id: 'b1', volumeInfo: { title: 'Dune' } }], hasMore: false } });
        }
        if (url === 'pages/books/b1') {
            return Promise.resolve({ data: { book: { bookId: 'b1', title: 'Dune', authors: ['Frank Herbert'], synopsis: [], imageLink: '' }, reviews: [], mainBookId: 'b1', moreByAuthor: [], similarBooks: [], hasSimilarPage: false } });
        }
        if (url === 'friends/list') {
            return Promise.resolve({ data: { total: 1, friends: [{ username: 'eve', picture: null, reading: null }] } });
        }
        if (url === 'friends') {
            return Promise.resolve({ data: { friendCount: 1, received: [{ username: 'ben' }, { username: 'cat' }], sent: [], newFriends: [{ username: 'eve' }] } });
        }
        return Promise.resolve({ data: [] });
    });
    api.post.mockResolvedValue({ status: 200, data: { email: 'a***@example.com', resendIn: 60 } });
};

const openApp = (path) => {
    window.history.pushState({}, '', path);
    render(<App />);
};

beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
});

test('sends logged-out visitors to login, then back to the page they wanted', async () => {
    const password = crypto.randomUUID();
    mockApi({ loggedIn: false });
    openApp('/shelf/reading');

    expect(await screen.findByText('Welcome back to bookmatcha.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Username or email'), { target: { value: 'amy' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '012345' } });
    mockApi({ loggedIn: true });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByRole('heading', { name: 'My bookshelf' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/shelf/reading');
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveTextContent('a');
    expect(api.post).toHaveBeenCalledWith('users/login', { username: 'amy', password });
    expect(api.post).toHaveBeenCalledWith('users/login/verify', { code: '012345' });
});

test('loads a search from the URL and disables Next on the last page', async () => {
    mockApi({ loggedIn: true });
    openApp('/search?q=dune&page=2');

    expect(await screen.findByText('Dune', { selector: '.book-title' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('google-books/search', { params: { query: 'dune', startIndex: 20 } });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled();
});

test('old shelf and review links still work', async () => {
    mockApi({ loggedIn: true });
    openApp('/review/b1');
    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/books/b1');
});

test('Friends in the nav bar shows waiting requests and new friends', async () => {
    mockApi({ loggedIn: true });
    openApp('/account');
    expect(await screen.findByRole('link', { name: 'Friends 2 friend requests, 1 new friend' })).toHaveAttribute('href', '/friends');
});

test.each(['first', 'last'])('new friends already shown on the Friends page are not counted, whichever answer comes %s', async (order) => {
    mockApi({ loggedIn: true });
    const answer = api.get.getMockImplementation();
    const waiting = [];
    api.get.mockImplementation((url) => (url === 'friends' ? new Promise((resolve) => { waiting.push(async () => resolve(await answer(url))); }) : answer(url)));
    openApp('/friends');
    await waitFor(() => expect(waiting).toHaveLength(2));
    const [first, second] = order === 'first' ? waiting : [...waiting].reverse();
    await act(first);
    await act(second);
    expect(await screen.findByRole('region', { name: 'New friend eve' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Friends 2 friend requests' })).toBeInTheDocument();
});

test('an older link with a username survives logging in', async () => {
    mockApi({ loggedIn: false });
    openApp('/friends?add=dan');
    await screen.findByText('Welcome back to bookmatcha.');
    fireEvent.change(screen.getByLabelText('Username or email'), { target: { value: 'amy' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: crypto.randomUUID() } });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '012345' } });
    mockApi({ loggedIn: true });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByLabelText('Their username')).toHaveValue('dan');
    expect(api.post).not.toHaveBeenCalledWith('friends/requests', expect.anything());
});

test('unknown pages say so instead of going home', async () => {
    mockApi({ loggedIn: false });
    openApp('/nothing-here');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(window.location.pathname).toBe('/nothing-here');
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
});

test('Log out in the account menu ends the session on the server', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi({ loggedIn: true });
    openApp('/account');

    fireEvent.click(await screen.findByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('users/logout'));
    vi.restoreAllMocks();
});

test('clicking a link to the page you are on goes back to the top every time', async () => {
    mockApi({ loggedIn: false });
    openApp('/privacy');
    const link = await screen.findByRole('link', { name: 'Privacy' });
    fireEvent.click(link);
    window.scrollTo.mockClear();
    fireEvent.click(link);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});
