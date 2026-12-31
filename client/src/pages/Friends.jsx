import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PageHeading } from '../components/PageHeading';
import { Settings } from '../components/Settings';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';

const getErrorMessage = (error) => error.response?.data?.message || 'Something went wrong. Please try again later.';

const ACTIONS = {
    accept: {
        label: 'Accept',
        loadingText: 'Accepting...',
        className: 'button',
        send: (username) => api.put(`friends/requests/${username}`),
        success: (username) => `You and ${username} are now friends.`,
    },
    decline: {
        label: 'Decline',
        loadingText: 'Declining...',
        send: (username) => api.delete(`friends/requests/${username}`),
        success: (username) => `You declined ${username}’s request.`,
    },
    cancel: {
        label: 'Cancel',
        loadingText: 'Cancelling...',
        send: (username) => api.delete(`friends/requests/${username}`),
        success: (username) => `Your request to ${username} was cancelled.`,
    },
    remove: {
        label: 'Remove',
        loadingText: 'Removing...',
        question: (username) => `Remove ${username} from your friends? You’ll no longer see each other’s shelves.`,
        send: (username) => api.delete(`friends/${username}`),
        success: (username) => `${username} is no longer your friend.`,
    },
    block: {
        label: 'Block',
        loadingText: 'Blocking...',
        className: 'text-button text-button-danger',
        question: (username) => `Block ${username}? They won’t be able to see your shelves or send you requests. Reviews you post on book pages are still public.`,
        send: (username) => api.post('blocks', { username }),
        success: (username) => `${username} is blocked.`,
    },
    unblock: {
        label: 'Unblock',
        loadingText: 'Unblocking...',
        send: (username) => api.delete(`blocks/${username}`),
        success: (username) => `${username} is no longer blocked.`,
    },
};

const People = ({ people, actions, note, busy, onAction }) => (
    <ul className="people">
        {people.map(({ username }) => (
            <li key={username}>
                <div className="person">
                    <strong>{username}</strong>
                    {note && <span id={`note-${username}`} className="muted">{note}</span>}
                </div>
                <div className="person-actions">
                    {actions.map((name) => {
                        const { label, loadingText, className = 'text-button' } = ACTIONS[name];
                        return (
                            <LoadingButton
                                key={name}
                                className={className}
                                aria-label={`${label} ${username}`}
                                aria-describedby={note ? `note-${username}` : undefined}
                                isLoading={busy === `${name}-${username}`}
                                disabled={busy !== null}
                                loadingText={loadingText}
                                onClick={() => onAction(name, username)}
                            >
                                {label}
                            </LoadingButton>
                        );
                    })}
                </div>
            </li>
        ))}
    </ul>
);

export const Friends = ({ user, onRequestCountChange }) => {
    const [lists, setLists] = useState(null);
    const [hasLoadError, setHasLoadError] = useState(false);
    const [username, setUsername] = useState('');
    const [status, setStatus] = useState({});
    const { busy, run } = useBusy();
    const requestsHeading = useRef(null);
    const friendsHeading = useRef(null);
    const blockedHeading = useRef(null);
    usePageTitle('Friends');

    const load = useCallback(async () => {
        const [friendsRes, blocksRes] = await Promise.all([api.get('friends'), api.get('blocks')]);
        setLists({ ...friendsRes.data, blocked: blocksRes.data });
        onRequestCountChange(friendsRes.data.received.length);
    }, [onRequestCountChange]);

    useEffect(() => {
        load().catch(() => setHasLoadError(true));
    }, [load]);

    const change = async (section, send) => {
        setStatus({});
        let result;
        try {
            result = { success: await send() };
        } catch (error) {
            result = { error: getErrorMessage(error) };
        }
        await load().catch(() => {});
        setStatus({ [section]: result });
        return !result.error;
    };

    const sendRequest = async () => {
        const name = username.trim().toLowerCase();
        if (!name) {
            setStatus({ add: { error: 'Please enter a username.' } });
            return;
        }
        const isSent = await change('add', async () => {
            const { data } = await api.post('friends/requests', { username: name });
            return data.status === 'accepted' ? ACTIONS.accept.success(data.username) : `Your request was sent to ${data.username}.`;
        });
        if (isSent) setUsername('');
    };

    const handleAction = (section, heading) => (name, person) => {
        const { question, send, success } = ACTIONS[name];
        if (question && !window.confirm(question(person))) return;

        run(`${name}-${person}`, async () => {
            await change(section, async () => {
                await send(person);
                return success(person);
            });
            heading.current?.focus({ preventScroll: true });
        });
    };

    const requestActions = { busy, onAction: handleAction('requests', requestsHeading) };

    return (
        <main className="page account">
            <PageHeading title="Friends">See what your friends are reading, and share your own shelves.</PageHeading>

            {hasLoadError ? <p className="error-text" role="alert">Your friends could not be loaded. Please try again later.</p> : !lists ? <p className="muted" role="status">Loading friends...</p> : (
                <>
                    <Settings title="Add a friend" text="Once they accept, you’ll see each other’s shelves, ratings and reviews.">
                        <form className="form" onSubmit={(event) => run('add', sendRequest, event)} noValidate>
                            <Field id="friend-username" label="Their username" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={30} aria-describedby="own-username" value={username} onChange={(event) => setUsername(event.target.value)} />
                            {user.username && <p id="own-username" className="muted people-note">Your username is <strong>{user.username}</strong>. Friends can use it to add you.</p>}
                            <FormMessage {...status.add} />
                            <LoadingButton type="submit" className="button button-start" isLoading={busy === 'add'} disabled={busy !== null} loadingText="Sending...">Send request</LoadingButton>
                        </form>
                    </Settings>

                    <Settings title="Requests" text="Nothing is shared until a request is accepted." headingRef={requestsHeading}>
                        <FormMessage {...status.requests} />
                        {lists.received.length > 0 && <People people={lists.received} actions={['accept', 'decline', 'block']} note="They’ll see your shelves, ratings and reviews." {...requestActions} />}
                        {lists.sent.length > 0 && (
                            <>
                                <h3>Sent by you</h3>
                                <People people={lists.sent} actions={['cancel']} {...requestActions} />
                            </>
                        )}
                        {lists.received.length + lists.sent.length === 0 && <p className="muted">No requests right now.</p>}
                    </Settings>

                    <Settings title="Your friends" text="They can see your shelves, ratings and reviews." headingRef={friendsHeading}>
                        <FormMessage {...status.friends} />
                        {lists.friends.length > 0
                            ? <People people={lists.friends} actions={['remove', 'block']} busy={busy} onAction={handleAction('friends', friendsHeading)} />
                            : <p className="muted">No friends yet. Add someone by their username to get started.</p>}
                    </Settings>

                    <Settings title="Blocked" text="They can’t see your shelves or send you requests." headingRef={blockedHeading}>
                        <FormMessage {...status.blocked} />
                        {lists.blocked.length > 0
                            ? <People people={lists.blocked} actions={['unblock']} busy={busy} onAction={handleAction('blocked', blockedHeading)} />
                            : <p className="muted">You haven’t blocked anyone.</p>}
                    </Settings>
                </>
            )}
        </main>
    );
};
