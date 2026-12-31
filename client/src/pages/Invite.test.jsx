import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import api from '../api/api';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const CODE = 'k7Qm2xVt9Rab';
const GONE = { response: { status: 404, data: { code: 'page_not_found', message: 'This invite link doesn’t work anymore.' } } };
const GONE_TITLE = 'This invite link doesn’t work anymore';
const password = `Aa1!${crypto.randomUUID()}`;
let user;
let invite;

const answers = {
    'users/userid': () => user,
    [`pages/invites/${CODE}`]: () => invite && { username: 'dan', picture: null },
    [`invites/${CODE}`]: () => invite && { username: 'dan', picture: null, status: invite },
    'invites/mine': () => ({ code: CODE }),
    friends: () => ({ friends: [], received: [], sent: [], newFriends: [] }),
    'friends/activity': () => ({ reading: {}, activity: [] }),
};
const open = (path = `/invite/${CODE}`) => {
    window.history.pushState({}, '', path);
    render(<App />);
};
const heading = (name) => screen.findByRole('heading', { level: 1, name });
const link = (name) => screen.getByRole('link', { name });
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const logIn = async () => {
    fill('Username or email', 'amy');
    fill('Password', password);
    press('Log in');
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '012345' } });
    user = { username: 'amy' };
    press('Verify');
};

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    window.scrollTo = vi.fn();
    user = null;
    invite = 'open';
    api.get.mockImplementation(async (url) => {
        const data = answers[url]?.() ?? null;
        if (data === null && url.includes('invites/')) throw GONE;
        return { data: data ?? (url === 'users/userid' ? null : []) };
    });
    api.post.mockResolvedValue({ status: 201, data: { username: 'dan', picture: null, status: 'friends', email: 'a***@example.com', resendIn: 60 } });
});

test('a visitor sees who invited them, and nothing is sent', async () => {
    open();
    expect(await heading('dan invited you to bookmatcha')).toBeInTheDocument();
    expect(link('Join and add dan')).toHaveAttribute('href', `/register?invite=${CODE}`);
    expect(link('I have an account')).toHaveAttribute('href', `/login?invite=${CODE}`);
    expect(api.get).not.toHaveBeenCalledWith(`invites/${CODE}`);
    expect(api.post).not.toHaveBeenCalled();
});

test('a reader is asked first, and added only by the button', async () => {
    user = { username: 'amy' };
    open();
    expect(await heading('Be friends with dan?')).toBeInTheDocument();
    expect(link('Not now')).toHaveAttribute('href', '/home');
    expect(api.post).not.toHaveBeenCalled();
    press('Add friend');
    fireEvent.click(screen.getByRole('button', { name: 'Adding...' }));
    expect(await heading('You and dan are friends')).toHaveFocus();
    expect(api.post.mock.calls).toEqual([[`invites/${CODE}/accept`]]);
    expect(link('See dan’s shelves')).toHaveAttribute('href', '/readers/dan');
    expect(link('All friends')).toHaveAttribute('href', '/friends');
});

test.each([['friends', 'You and dan are friends'], ['yours', 'This is your invite link'], [null, GONE_TITLE]])('a reader opening a link that is %s sees the right page', async (status, title) => {
    user = { username: 'amy' };
    invite = status;
    open();
    expect(await heading(title)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add friend' })).not.toBeInTheDocument();
});

test('a visitor with a link that was reset is told so', async () => {
    invite = null;
    open();
    expect(await heading(GONE_TITLE)).toBeInTheDocument();
    expect(link('Go to bookmatcha')).toHaveAttribute('href', '/');
});

test('a link reset while the page was open says so, and other problems can be retried', async () => {
    user = { username: 'amy' };
    open();
    await heading('Be friends with dan?');
    api.post.mockRejectedValueOnce(new Error('Offline')).mockRejectedValueOnce(GONE);
    press('Add friend');
    expect(await screen.findByText('Something went wrong. Please try again later.')).toBeInTheDocument();
    press('Add friend');
    expect(await heading(GONE_TITLE)).toBeInTheDocument();
});

test('too many guesses are explained', async () => {
    api.get.mockImplementation(async (url) => {
        if (url === 'users/userid') return { data: null };
        throw { response: { status: 429, data: {} } };
    });
    open();
    expect(await screen.findByText('Too many attempts. Please try again in 15 minutes.')).toBeInTheDocument();
});

test('logging in with a code returns to the invite, without adding anyone', async () => {
    open();
    fireEvent.click(await screen.findByRole('link', { name: 'I have an account' }));
    await logIn();
    expect(await heading('Be friends with dan?')).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/invite/${CODE}`);
    expect(api.post).not.toHaveBeenCalledWith(`invites/${CODE}/accept`);
});

test('signing up sends the invite to the server, and keeps it on the next pages', async () => {
    open();
    fireEvent.click(await screen.findByRole('link', { name: 'Join and add dan' }));
    expect(await screen.findByText('You and dan will be friends once you verify your email.')).toBeInTheDocument();
    expect(link('Log in')).toHaveAttribute('href', `/login?invite=${CODE}`);
    fill('Username', 'newreader');
    fill('Email', 'new@example.com');
    fill('Password', password);
    fill('Confirm password', password);
    press('Create account');
    await waitFor(() => expect(link('Log in')).toHaveAttribute('href', `/login?invite=${CODE}`));
    expect(await heading('Check your email')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('users', { username: 'newreader', email: 'new@example.com', password, inviteCode: CODE });
});

test('signing up with an invite that was reset still works, without it', async () => {
    invite = null;
    open(`/register?invite=${CODE}`);
    expect(await screen.findByText(`${GONE_TITLE}. You can still create an account.`)).toBeInTheDocument();
    fill('Username', 'newreader');
    fill('Email', 'new@example.com');
    fill('Password', password);
    fill('Confirm password', password);
    press('Create account');
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('users', { username: 'newreader', email: 'new@example.com', password }));
});

test('a strange invite in the address is ignored', async () => {
    open('/login?invite=//evil.example');
    await screen.findByText('Welcome back to bookmatcha.');
    expect(link('Create an account')).toHaveAttribute('href', '/register');
    await logIn();
    await waitFor(() => expect(window.location.pathname).toBe('/home'));
});

test('verifying on another device says who was added, then opens Friends after login', async () => {
    api.post.mockResolvedValueOnce({ data: { invite: { isAdded: true, username: 'dan' } } });
    open('/verify-email?token=abc');
    await heading('Verify your email');
    press('Verify email');
    expect(await screen.findByText('Your account is ready to use. You and dan are friends.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('main').querySelector('a'));
    await logIn();
    expect(await heading('Friends')).toBeInTheDocument();
});

test('verifying after the link was reset explains why nobody was added', async () => {
    api.post.mockResolvedValueOnce({ data: { invite: { isAdded: false, username: null } } });
    open('/verify-email?token=abc');
    await heading('Verify your email');
    press('Verify email');
    expect(await screen.findByText(/^Your account is ready to use. The invite link you used doesn’t work anymore/)).toBeInTheDocument();
});
