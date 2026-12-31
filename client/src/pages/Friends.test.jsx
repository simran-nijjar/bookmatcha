import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import api from '../api/api';
import { Friends } from './Friends';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

let lists;
let blocked;
const onRequestCountChange = vi.fn();
const people = (...names) => names.map((username) => ({ username }));

const open = async () => {
    render(<Friends user={{ username: 'amy' }} onRequestCountChange={onRequestCountChange} />, { wrapper: MemoryRouter });
    await screen.findByRole('heading', { name: 'Add a friend' });
};
const section = (name) => within(screen.getByRole('heading', { name }).closest('section'));
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
    vi.clearAllMocks();
    lists = { friends: people('dan'), received: people('ben'), sent: people('cat') };
    blocked = people('eve');
    api.get.mockImplementation(async (url) => ({ data: url === 'blocks' ? blocked : lists }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => window.confirm.mockRestore());

test('shows friends, requests and blocked people', async () => {
    await open();
    expect(section('Requests').getByText('ben')).toBeInTheDocument();
    expect(section('Requests').getByText('cat')).toBeInTheDocument();
    expect(section('Your friends').getByRole('link', { name: 'dan' })).toHaveAttribute('href', '/readers/dan');
    expect(section('Blocked').getByText('eve')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept ben' })).toHaveAccessibleDescription('They’ll see your shelves, ratings and reviews.');
    expect(onRequestCountChange).toHaveBeenLastCalledWith(1);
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
    expect(screen.getByRole('button', { name: 'Cancel fay' })).toBeInTheDocument();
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
    expect(section('Your friends').getByText('ben')).toBeInTheDocument();
    expect(section('Requests').getByText('No requests right now.')).toBeInTheDocument();
    expect(onRequestCountChange).toHaveBeenLastCalledWith(0);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Requests' })).toHaveFocus());
});

test.each([
    ['Decline ben', 'delete', ['friends/requests/ben'], false],
    ['Cancel cat', 'delete', ['friends/requests/cat'], false],
    ['Remove dan', 'delete', ['friends/dan'], true],
    ['Block dan', 'post', ['blocks', { username: 'dan' }], true],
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
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send request' })).toBeEnabled());
    expect(window.confirm).toHaveBeenCalledTimes(asksFirst ? 2 : 0);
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
    render(<Friends user={{ username: 'amy' }} onRequestCountChange={onRequestCountChange} />);
    expect(await screen.findByText('Your friends could not be loaded. Please try again later.')).toBeInTheDocument();
});
