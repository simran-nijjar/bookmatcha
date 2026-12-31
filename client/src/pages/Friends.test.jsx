import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import api from '../api/api';
import { Friends } from './Friends';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

let lists;
let blocked;
let feed;
let myBook;
const onNewsChange = vi.fn();
const CODE = 'k7Qm2xVt9Rab';
const people = (...names) => names.map((username) => ({ username }));
const daysAgo = (days) => new Date(new Date().setHours(12, 0, 0, 0) - days * 86400000).toISOString();
const toActivity = (bookId, item) => ({ username: 'dan', type: 'started', happenedAt: daysAgo(0), bookId, title: `Title ${bookId}`, author: 'Ann Author', imageLink: null, rating: null, review: null, myShelf: null, ...item });

const open = async (path = '/friends') => {
    render(
        <MemoryRouter initialEntries={[path]}>
            <Friends user={{ username: 'amy' }} onNewsChange={onNewsChange} />
        </MemoryRouter>
    );
    await screen.findByRole('heading', { name: /^(Your friends|Add your first friend)/ });
};
const section = (name) => within(screen.getByRole('heading', { name }).closest('section'));
const button = (name) => screen.getByRole('button', { name });
const press = (name) => fireEvent.click(button(name));

beforeEach(() => {
    vi.clearAllMocks();
    lists = { friends: people('dan'), received: people('ben'), sent: people('cat'), newFriends: [] };
    blocked = people('eve');
    feed = { reading: {}, activity: [] };
    myBook = null;
    api.get.mockImplementation(async (url) => ({
        data: {
            blocks: blocked,
            friends: lists,
            'friends/activity': feed,
            'invites/mine': { code: CODE },
            shelves: [{ shelf_id: 3, slug: 'want_to_read' }],
            'user-books/one': myBook,
        }[url],
    }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
    window.confirm.mockRestore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

test('shows requests, friends with what they are reading, and blocked people', async () => {
    lists.friends = [{ username: 'dan', picture: 'abc' }, { username: 'fay', picture: null }];
    feed.reading = { dan: 'Dune' };
    await open();
    expect(button('Accept ben')).toHaveAccessibleDescription('You’ll see each other’s shelves, ratings, and reviews.');
    expect(section('Sent requests').getByText('cat')).toBeInTheDocument();
    const [dan, fay] = section('Your friends 2').getAllByRole('link');
    expect(dan).toHaveAttribute('href', '/readers/dan');
    expect(dan).toHaveTextContent('Reading Dune');
    expect(fay).toHaveTextContent('Nothing in progress');
    expect(fay.querySelector('img')).toBeNull();
    expect(dan.querySelector('img').src).toMatch(/readers\/dan\/picture\?v=abc$/);
    fireEvent.error(dan.querySelector('img'));
    expect(dan.querySelector('.friend-initial')).toHaveTextContent('d');
    expect(section('Blocked').getByText('eve')).toBeInTheDocument();
    expect(onNewsChange).toHaveBeenLastCalledWith(1, 0);
});

test('without friends it offers to add the first one, and hides empty sections', async () => {
    lists = { friends: [], received: [], sent: [] };
    blocked = [];
    await open();
    expect(screen.getByLabelText('Their username')).toBeInTheDocument();
    for (const name of ['Sent requests', 'Blocked', 'What they’re reading']) {
        expect(screen.queryByRole('heading', { name })).not.toBeInTheDocument();
    }
});

test('sends a request to the username typed, once', async () => {
    api.post.mockImplementation(async () => {
        lists = { ...lists, sent: people('cat', 'fay') };
        return { data: { username: 'fay', status: 'pending' } };
    });
    await open();
    const input = screen.getByLabelText('Their username');
    fireEvent.change(input, { target: { value: ' Fay ' } });
    press('Send request');
    fireEvent.submit(input.closest('form'));

    expect(await screen.findByText('Your request was sent to fay.')).toBeInTheDocument();
    expect(api.post.mock.calls).toEqual([['friends/requests', { username: 'fay' }]]);
    expect(input).toHaveValue('');
    expect(button('Cancel fay')).toBeInTheDocument();
});

test('explains why a request could not be sent, and keeps what was typed', async () => {
    api.post.mockRejectedValue({ response: { data: { message: 'No reader found with that username.' } } });
    await open();
    press('Send request');
    expect(await screen.findByText('Please enter a username.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Their username'), { target: { value: 'nobody' } });
    press('Send request');
    expect(await screen.findByText('No reader found with that username.')).toBeInTheDocument();
    expect(screen.getByLabelText('Their username')).toHaveValue('nobody');
});

test('accepting moves someone to your friends and updates the count', async () => {
    api.put.mockImplementation(async () => { lists = { friends: people('ben', 'dan'), received: [], sent: [] }; });
    await open();
    press('Accept ben');
    expect(await screen.findByText('You and ben are now friends.')).toBeInTheDocument();
    expect(api.put).toHaveBeenCalledWith('friends/requests/ben');
    expect(section('Your friends 2').getByText('ben')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept ben' })).not.toBeInTheDocument();
    expect(onNewsChange).toHaveBeenLastCalledWith(0, 0);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Friends' })).toHaveFocus());
});

test.each([
    ['Decline ben', 'delete', ['friends/requests/ben'], false],
    ['Block ben', 'post', ['blocks', { username: 'ben' }], true],
    ['Cancel cat', 'delete', ['friends/requests/cat'], false],
    ['Unblock eve', 'delete', ['blocks/eve'], false],
])('%s sends the right request', async (name, method, request, asksFirst) => {
    api[method].mockResolvedValue({});
    await open();
    window.confirm.mockReturnValue(false);
    if (asksFirst) {
        press(name);
        expect(api[method]).not.toHaveBeenCalled();
        window.confirm.mockReturnValue(true);
    }
    press(name);
    await waitFor(() => expect(api[method]).toHaveBeenCalledWith(...request));
    await waitFor(() => expect(button('Send request')).toBeEnabled());
    expect(window.confirm).toHaveBeenCalledTimes(asksFirst ? 2 : 0);
});

test('cancelling the only sent request keeps the confirmation on screen', async () => {
    api.delete.mockImplementation(async () => { lists = { ...lists, sent: [] }; });
    await open();
    press('Cancel cat');
    expect(await screen.findByText('Your request to cat was cancelled.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sent requests' })).toHaveFocus());
});

test('a request that was cancelled in the meantime disappears, with an explanation', async () => {
    api.put.mockImplementation(async () => {
        lists = { ...lists, received: [] };
        throw { response: { data: { message: 'Friend request not found.' } } };
    });
    await open();
    press('Accept ben');
    expect(await screen.findByText('Friend request not found.')).toBeInTheDocument();
    expect(screen.queryByText('ben')).not.toBeInTheDocument();
});

test('says so when friends cannot be loaded', async () => {
    api.get.mockRejectedValue(new Error('Offline'));
    render(<Friends user={{ username: 'amy' }} onNewsChange={onNewsChange} />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Your friends could not be loaded. Please try again later.')).toBeInTheDocument();
});

test('someone who used your link is announced once, and marked as seen', async () => {
    lists = { ...lists, friends: people('dan', 'fay'), newFriends: people('fay') };
    api.post.mockImplementation(async () => { lists = { ...lists, newFriends: [] }; });
    await open();
    const notice = within(screen.getByRole('region', { name: 'New friend fay' }));
    expect(notice.getByText(/used your invite link/)).toBeInTheDocument();
    expect(notice.getByRole('link', { name: 'See their shelves' })).toHaveAttribute('href', '/readers/fay');
    expect(api.post.mock.calls).toEqual([['friends/seen', { usernames: ['fay'] }]]);

    press('Decline ben');
    await waitFor(() => expect(button('Send request')).toBeEnabled());
    expect(screen.getByRole('region', { name: 'New friend fay' })).toBeInTheDocument();
});

describe('Invite a friend', () => {
    const useNavigator = (changes) => vi.stubGlobal('navigator', { ...window.navigator, ...changes });
    const link = `${window.location.origin}/invite/${CODE}`;
    const openPanel = async () => {
        await open();
        await screen.findByDisplayValue(link);
    };

    test('copies the link, and says so briefly', async () => {
        const writeText = vi.fn().mockResolvedValue();
        useNavigator({ clipboard: { writeText } });
        await openPanel();
        expect(screen.getByText('Anyone with this link can become your friend. Only send it to people you know.')).toBeInTheDocument();
        vi.useFakeTimers();
        await act(async () => press('Copy link'));
        expect(writeText).toHaveBeenCalledWith(link);
        expect(button('Copied')).toBeInTheDocument();
        expect(screen.getByText('Link copied')).toHaveAttribute('role', 'status');
        await act(() => vi.advanceTimersByTimeAsync(2000));
        expect(button('Copy link')).toBeInTheDocument();
    });

    test('clicking the link selects all of it', async () => {
        await openPanel();
        const input = screen.getByLabelText('Your invite link');
        fireEvent.click(input);
        expect(input.value.slice(input.selectionStart, input.selectionEnd)).toBe(link);
    });

    test('explains what to do if it cannot be copied', async () => {
        useNavigator({ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Not allowed')) } });
        await openPanel();
        press('Copy link');
        expect(await screen.findByText(/^Your link could not be copied/)).toBeInTheDocument();
    });

    test('Share is hidden where the device has no share menu', async () => {
        await openPanel();
        expect(screen.queryByRole('button', { name: 'Share…' })).not.toBeInTheDocument();
    });

    test('Share opens the device’s menu, and closing it is not an error', async () => {
        const share = vi.fn().mockRejectedValueOnce(Object.assign(new Error('Closed'), { name: 'AbortError' })).mockRejectedValueOnce(new Error('Failed'));
        useNavigator({ share });
        await openPanel();
        await act(async () => press('Share…'));
        expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: link }));
        expect(screen.queryByText(/could not be shared/)).not.toBeInTheDocument();
        await act(async () => press('Share…'));
        expect(screen.getByText(/could not be shared/)).toBeInTheDocument();
    });

    test('Reset asks first, then shows the new link', async () => {
        api.post.mockResolvedValue({ data: { code: 'newCode12345' } });
        await openPanel();
        press('Reset link');
        const dialog = screen.getByRole('dialog', { name: 'Reset your invite link? The old one will stop working right away.' });
        expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();
        press('Reset link');
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset link' }));
        expect(await screen.findByDisplayValue(/\/invite\/newCode12345$/)).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(api.post.mock.calls).toEqual([['invites/mine/reset']]);
        expect(screen.getByText('You have a new link. The old one no longer works.')).toBeInTheDocument();
    });
});

describe('older links with a username', () => {
    test('opening one fills in the username but does not send anything', async () => {
        await open('/friends?add=Gus');
        expect(screen.getByLabelText('Their username')).toHaveValue('gus');
        expect(api.post).not.toHaveBeenCalled();
    });

    test('opening your own fills in nothing', async () => {
        await open('/friends?add=amy');
        expect(screen.getByLabelText('Their username')).toHaveValue('');
    });
});

describe('what they’re reading', () => {
    test('describes each kind of activity', async () => {
        const older = new Date('2020-03-05T12:00:00');
        feed.activity = [
            toActivity('one', { type: 'reviewed', rating: 4.5, review: 'Loved it' }),
            toActivity('two', { happenedAt: daysAgo(1) }),
            toActivity('three', { type: 'read', happenedAt: older.toISOString() }),
            toActivity('four', { type: 'rated', rating: 3 }),
        ];
        await open();
        const items = (await screen.findAllByRole('article')).map((item) => within(item));
        expect(items[0].getByText(/reviewed today/)).toBeInTheDocument();
        expect(items[0].getByText('Loved it')).toBeInTheDocument();
        expect(items[0].getByText('4.5 out of 5')).toBeInTheDocument();
        expect(items[0].getByRole('link', { name: 'Title one' })).toHaveAttribute('href', '/books/one');
        expect(items[1].getByText(/started reading yesterday/)).toBeInTheDocument();
        const date = older.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        expect(items[2].getByText(new RegExp(`added to their Read shelf on ${date}`))).toBeInTheDocument();
        expect(items[3].getByText(/rated today/)).toBeInTheDocument();
    });

    test('long reviews are shortened, with a link to the rest', async () => {
        feed.activity = [toActivity('one', { type: 'reviewed', rating: 4, review: 'x'.repeat(301) })];
        await open();
        expect(await screen.findByText(`${'x'.repeat(300)}…`)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Read the full review' })).toHaveAttribute('href', '/readers/dan/reviews');
    });

    test('Want to read saves the book everywhere it appears, keeping earlier dates, and can be undone', async () => {
        lists.friends = people('dan', 'fay');
        myBook = { shelfSlug: null, media_type: 'print', start_date: '2026-01-01', finished_date: null };
        feed.activity = [toActivity('one'), toActivity('one', { username: 'fay' })];
        api.post.mockResolvedValue({});
        api.delete.mockResolvedValue({});
        await open();
        const [first] = await screen.findAllByRole('button', { name: 'Want to read: Title one' });
        fireEvent.click(first);
        fireEvent.click(first);
        expect(screen.getAllByRole('button', { name: 'On your Want to read shelf: Title one', pressed: true })).toHaveLength(2);
        await waitFor(() => expect(api.post.mock.calls).toEqual([['user-books', { bookId: 'one', shelfId: 3, mediaType: 'print', startDate: '2026-01-01', finishedDate: null }]]));

        await act(async () => {});
        fireEvent.click(first);
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('user-books/one'));
        expect(screen.getAllByRole('button', { name: 'Want to read: Title one', pressed: false })).toHaveLength(2);
    });

    test('a book already on another shelf is never moved', async () => {
        feed.activity = [toActivity('two', { myShelf: { slug: 'read', name: 'Read' } }), toActivity('one')];
        myBook = { shelfSlug: 'dnf', shelfName: 'Did Not Finish' };
        await open();
        expect(await screen.findByText('On your Read shelf')).toBeInTheDocument();
        press('Want to read: Title one');
        expect(await screen.findByText('On your Did not finish shelf')).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();
    });

    test('a failed save is undone and explained', async () => {
        feed.activity = [toActivity('one')];
        api.post.mockRejectedValue(new Error('Offline'));
        await open();
        fireEvent.click(await screen.findByRole('button', { name: 'Want to read: Title one' }));
        expect(await screen.findByText('Something went wrong. Please try again later.')).toBeInTheDocument();
        expect(button('Want to read: Title one')).toHaveAttribute('aria-pressed', 'false');
    });

    test('says so when it is empty', async () => {
        await open();
        expect(await screen.findByText(/^Nothing here yet/)).toBeInTheDocument();
    });

    test('says so when it cannot be loaded, without hiding friends', async () => {
        const answer = api.get.getMockImplementation();
        api.get.mockImplementation(async (url) => {
            if (url === 'friends/activity') throw new Error('Offline');
            return answer(url);
        });
        await open();
        expect(await screen.findByText('Your friends’ books could not be loaded. Please try again later.')).toBeInTheDocument();
        expect(section('Your friends 1').getByText('dan')).toBeInTheDocument();
    });
});
