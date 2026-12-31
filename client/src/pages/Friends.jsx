import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import api from '../api/api';
import { FormMessage } from '../components/FormMessage';
import { FriendActivity } from '../components/FriendActivity';
import { NextIcon } from '../components/Icons';
import { InviteFriend } from '../components/InviteFriend';
import { LoadingButton } from '../components/LoadingButton';
import { ProfilePicture } from '../components/ProfilePicture';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { FRIEND_ACTIONS, getErrorMessage } from '../utils/friendActions';
import { getPictureUrl } from '../utils/pictures';

const MAX_USERNAME_LENGTH = 30;

const Picture = ({ username, picture }) => (
    <span className="friend-initial" aria-hidden="true"><ProfilePicture src={getPictureUrl(`readers/${username}/picture`, picture)} name={username} /></span>
);

const ActionButton = ({ name, username, className = FRIEND_ACTIONS[name].className ?? 'text-button', busy, onAction, ...props }) => (
    <LoadingButton
        className={className}
        aria-label={`${FRIEND_ACTIONS[name].label} ${username}`}
        isLoading={busy === `${name}-${username}`}
        disabled={busy !== null}
        loadingText={FRIEND_ACTIONS[name].loadingText}
        onClick={() => onAction(name, username)}
        {...props}
    >
        {FRIEND_ACTIONS[name].label}
    </LoadingButton>
);

const AddFriend = ({ username, status, busy, isFirst = false, onChange, onSubmit }) => (
    <form className="friend-form" onSubmit={onSubmit} noValidate>
        <div className="field">
            <label htmlFor="friend-username" className={isFirst ? undefined : 'visually-hidden'}>Their username</label>
            <div>
                <input
                    id="friend-username"
                    type="text"
                    placeholder={isFirst ? undefined : 'Add by username'}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={MAX_USERNAME_LENGTH}
                    value={username}
                    onChange={(event) => onChange(event.target.value)}
                />
                <LoadingButton type="submit" isLoading={busy === 'add'} disabled={busy !== null} loadingText="Sending...">Send request</LoadingButton>
            </div>
        </div>
        <FormMessage {...status} />
    </form>
);

const FriendRequest = ({ username, picture, ...actions }) => (
    <section className="friend-request" aria-label={`Friend request from ${username}`}>
        <Picture username={username} picture={picture} />
        <p>
            <strong>{username}</strong> wants to be friends
            <span id={`note-${username}`} className="muted">You’ll see each other’s shelves, ratings, and reviews.</span>
        </p>
        <div className="person-actions">
            <ActionButton name="accept" username={username} aria-describedby={`note-${username}`} {...actions} />
            <ActionButton name="decline" username={username} className="button button-secondary" {...actions} />
            <ActionButton name="block" username={username} {...actions} />
        </div>
    </section>
);

const NewFriend = ({ username, picture }) => (
    <section className="friend-request" aria-label={`New friend ${username}`}>
        <Picture username={username} picture={picture} />
        <p>
            <strong>{username}</strong> used your invite link
            <span className="muted">You’re friends now.</span>
        </p>
        <Link className="button button-secondary" to={`/readers/${username}`}>See their shelves</Link>
    </section>
);

const PeopleSection = ({ title, note, people, action, status, headingRef, ...actions }) => (people.length > 0 || status) && (
    <section>
        <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
        <FormMessage {...status} />
        <ul>
            {people.map(({ username, picture }) => (
                <li key={username} className="person">
                    {picture !== undefined && <Picture username={username} picture={picture} />}
                    <div>
                        <strong>{username}</strong>
                        <span className="muted">{note}</span>
                    </div>
                    <ActionButton name={action} username={username} className="text-button text-button-danger" {...actions} />
                </li>
            ))}
        </ul>
    </section>
);

const FriendList = ({ friends, reading }) => (
    <section>
        <h2>Your friends <span className="muted">{friends.length}</span></h2>
        <ul>
            {friends.map(({ username, picture }) => (
                <li key={username}>
                    <Link className="person friend" to={`/readers/${username}`}>
                        <Picture username={username} picture={picture} />
                        <span>
                            <strong>{username}</strong>
                            {reading && <span className="muted">{reading[username] ? `Reading ${reading[username]}` : 'Nothing in progress'}</span>}
                        </span>
                        <NextIcon />
                    </Link>
                </li>
            ))}
        </ul>
    </section>
);

const Feed = ({ feed, hasFailed }) => {
    if (feed?.activity.length > 0) return <FriendActivity activity={feed.activity} />;
    if (feed) return <p className="muted">Nothing here yet. When your friends start, finish, rate, or review a book, you’ll see it here.</p>;
    if (hasFailed) return <p className="error-text" role="alert">Your friends’ books could not be loaded. Please try again later.</p>;
    return <p className="muted" role="status">Loading books...</p>;
};

export const Friends = ({ user, onNewsChange }) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const invitedBy = (searchParams.get('add') ?? '').trim().toLowerCase().slice(0, MAX_USERNAME_LENGTH);
    const [lists, setLists] = useState(null);
    const [newFriends, setNewFriends] = useState([]);
    const [feed, setFeed] = useState(null);
    const [hasLoadError, setHasLoadError] = useState(false);
    const [hasFeedError, setHasFeedError] = useState(false);
    const [username, setUsername] = useState(invitedBy === user.username ? '' : invitedBy);
    const [status, setStatus] = useState({});
    const { busy, run } = useBusy();
    const pageHeading = useRef(null);
    const sentHeading = useRef(null);
    const blockedHeading = useRef(null);
    usePageTitle('Friends');

    const load = useCallback(async () => {
        api.get('friends/activity').then(({ data }) => setFeed(data)).catch(() => setHasFeedError(true));
        const [friendsRes, blocksRes] = await Promise.all([api.get('friends'), api.get('blocks')]);
        setLists({ ...friendsRes.data, blocked: blocksRes.data });
        onNewsChange(friendsRes.data.received.length, 0);
        const { newFriends = [] } = friendsRes.data;
        if (newFriends.length === 0) return;
        setNewFriends((current) => [...current.filter(({ username }) => !newFriends.some((person) => person.username === username)), ...newFriends]);
        api.post('friends/seen', { usernames: newFriends.map(({ username }) => username) }).catch(() => {});
    }, [onNewsChange]);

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
            return data.status === 'accepted' ? FRIEND_ACTIONS.accept.success(data.username) : `Your request was sent to ${data.username}.`;
        });
        if (!isSent) return;
        setUsername('');
        if (searchParams.has('add')) setSearchParams({}, { replace: true });
    };

    const handleAction = (section, heading) => (name, person) => {
        const { question, send, success } = FRIEND_ACTIONS[name];
        if (question && !window.confirm(question(person))) return;

        run(`${name}-${person}`, async () => {
            await change(section, async () => {
                await send(person);
                return success(person);
            });
            (heading.current ?? pageHeading.current)?.focus({ preventScroll: true });
        });
    };

    const hasFriends = lists?.friends.length > 0;
    const shownNewFriends = newFriends.filter(({ username }) => lists?.friends.some((friend) => friend.username === username));
    const addFriend = { username, status: status.add, busy, onChange: setUsername, onSubmit: (event) => run('add', sendRequest, event) };

    return (
        <main className="page friends">
            <div className="friends-heading">
                <div className="page-heading">
                    <h1 ref={pageHeading} tabIndex={-1}>Friends</h1>
                    <p className="muted">See what your friends are reading, and share your own shelves.</p>
                </div>
                {hasFriends && <AddFriend {...addFriend} />}
            </div>

            {hasLoadError ? <p className="error-text" role="alert">Your friends could not be loaded. Please try again later.</p> : !lists ? <p className="muted text-loading" role="status">Loading friends...</p> : (
                <>
                    {(lists.received.length > 0 || shownNewFriends.length > 0 || status.requests) && (
                        <div className="friend-requests">
                            <FormMessage {...status.requests} />
                            {shownNewFriends.map((friend) => <NewFriend key={friend.username} {...friend} />)}
                            {lists.received.map((request) => <FriendRequest key={request.username} username={request.username} picture={request.picture} busy={busy} onAction={handleAction('requests', pageHeading)} />)}
                        </div>
                    )}

                    <div className="friends-columns">
                        {hasFriends ? (
                            <section className="friends-main">
                                <h2>What they’re reading</h2>
                                <Feed feed={feed} hasFailed={hasFeedError} />
                            </section>
                        ) : (
                            <section className="friends-main friends-first">
                                <div>
                                    <h2>Add your first friend</h2>
                                    <p className="muted">Once they accept, you’ll see each other’s shelves, ratings, and reviews here.</p>
                                </div>
                                <AddFriend {...addFriend} isFirst />
                            </section>
                        )}

                        <aside className="friends-side" aria-label="Your friends and requests">
                            <PeopleSection title="Sent requests" note="Waiting for a reply" people={lists.sent} action="cancel" status={status.sent} headingRef={sentHeading} busy={busy} onAction={handleAction('sent', sentHeading)} />
                            {hasFriends && <FriendList friends={lists.friends} reading={feed?.reading} />}
                            <InviteFriend />
                            <PeopleSection title="Blocked" note="Can’t see your shelves" people={lists.blocked} action="unblock" status={status.blocked} headingRef={blockedHeading} busy={busy} onAction={handleAction('blocked', blockedHeading)} />
                        </aside>
                    </div>
                </>
            )}
        </main>
    );
};
