import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import api from '../api/api';
import { AddFriend, MAX_USERNAME_LENGTH } from '../components/AddFriend';
import { FormMessage } from '../components/FormMessage';
import { FriendActivity } from '../components/FriendActivity';
import { FriendGrid } from '../components/FriendGrid';
import { LoadingButton } from '../components/LoadingButton';
import { PersonPicture } from '../components/PersonPicture';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { FRIEND_ACTIONS, getErrorMessage } from '../utils/friendActions';

const MAX_REQUESTS = 2;
const TABS = ['friends', 'activity'];
const ARROW_STEPS = { ArrowLeft: -1, ArrowRight: 1 };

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

const FriendRequest = ({ username, picture, ...actions }) => (
    <section className="friend-request" aria-label={`Friend request from ${username}`}>
        <PersonPicture username={username} picture={picture} />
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
        <PersonPicture username={username} picture={picture} />
        <p>
            <strong>{username}</strong> used your invite link
            <span className="muted">You’re friends now.</span>
        </p>
        <Link className="button button-secondary" to={`/readers/${username}`}>See their shelves</Link>
    </section>
);

const PeopleSection = ({ title, people, action, status, headingRef, ...actions }) => (people.length > 0 || status) && (
    <section className="people-section">
        <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
        <FormMessage {...status} />
        <ul>
            {people.map(({ username }) => (
                <li key={username}>
                    <span>{username}</span>
                    <ActionButton name={action} username={username} className="text-button text-button-danger" {...actions} />
                </li>
            ))}
        </ul>
    </section>
);

const FriendTabs = ({ tab, friendCount, onChange }) => {
    const buttons = useRef({});

    const handleKeyDown = (event) => {
        const step = ARROW_STEPS[event.key];
        const next = step ? TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] : { Home: TABS[0], End: TABS.at(-1) }[event.key];
        if (!next) return;
        event.preventDefault();
        onChange(next, true);
        buttons.current[next].focus();
    };

    return (
        <div className="tabs" role="tablist" aria-label="Friends" onKeyDown={handleKeyDown}>
            {TABS.map((name) => (
                <button
                    key={name}
                    ref={(element) => { buttons.current[name] = element; }}
                    type="button"
                    role="tab"
                    id={`${name}-tab`}
                    aria-selected={name === tab}
                    aria-controls={`${name}-panel`}
                    tabIndex={name === tab ? 0 : -1}
                    onClick={() => name !== tab && onChange(name, false)}
                >
                    {name === 'friends' ? <>Your friends <span>{friendCount}</span></> : 'Activity'}
                </button>
            ))}
        </div>
    );
};

export const Friends = ({ user, onNewsChange }) => {
    const [searchParams, setSearchParams] = useSearchParams();
    const invitedBy = (searchParams.get('add') ?? '').trim().toLowerCase().slice(0, MAX_USERNAME_LENGTH);
    const [lists, setLists] = useState(null);
    const [newFriends, setNewFriends] = useState([]);
    const [hasLoadError, setHasLoadError] = useState(false);
    const [username, setUsername] = useState(invitedBy === user.username ? '' : invitedBy);
    const [openedBy, setOpenedBy] = useState(invitedBy ? 'link' : null);
    const [areAllShown, setAreAllShown] = useState(false);
    const [status, setStatus] = useState({});
    const tab = searchParams.get('tab') === 'activity' ? 'activity' : 'friends';
    const { busy, run } = useBusy();
    const pageHeading = useRef(null);
    const sentHeading = useRef(null);
    const blockedHeading = useRef(null);
    usePageTitle('Friends');

    const load = useCallback(async () => {
        const [friendsRes, blocksRes] = await Promise.all([api.get('friends', { params: { summary: 1 } }), api.get('blocks')]);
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
        setOpenedBy((current) => current ?? 'request');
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

    const changeTab = (name, replace) => setSearchParams(name === 'activity' ? { tab: name } : {}, { replace, state: { keepScroll: true } });

    const hasFriends = lists?.friendCount > 0;
    const isAdding = lists && (!hasFriends || openedBy !== null);
    const shownRequests = lists && (areAllShown ? lists.received : lists.received.slice(0, MAX_REQUESTS));
    const people = lists && (
        <>
            <PeopleSection title="Sent requests" people={lists.sent} action="cancel" status={status.sent} headingRef={sentHeading} busy={busy} onAction={handleAction('sent', sentHeading)} />
            <PeopleSection title="Blocked" people={lists.blocked} action="unblock" status={status.blocked} headingRef={blockedHeading} busy={busy} onAction={handleAction('blocked', blockedHeading)} />
        </>
    );

    return (
        <main className="page friends">
            <div className="friends-heading">
                <h1 ref={pageHeading} tabIndex={-1}>Friends</h1>
                {hasFriends && (
                    <button type="button" className={openedBy ? 'button button-secondary' : 'button'} aria-expanded={openedBy !== null} aria-controls={openedBy ? 'add-friend' : undefined} onClick={() => setOpenedBy(openedBy ? null : 'button')}>
                        {openedBy ? 'Close' : 'Add friend'}
                    </button>
                )}
            </div>

            {hasLoadError ? <p className="error-text" role="alert">Your friends could not be loaded. Please try again later.</p> : !lists ? <p className="muted text-loading" role="status">Loading friends...</p> : (
                <>
                    {isAdding && (
                        <AddFriend
                            id="add-friend"
                            username={username}
                            status={status.add}
                            busy={busy}
                            isFirst={!hasFriends}
                            shouldFocus={openedBy === 'button'}
                            onChange={setUsername}
                            onSubmit={(event) => run('add', sendRequest, event)}
                        />
                    )}

                    {(lists.received.length > 0 || newFriends.length > 0 || status.requests) && (
                        <div className="friend-requests">
                            <FormMessage {...status.requests} />
                            {newFriends.map((friend) => <NewFriend key={friend.username} {...friend} />)}
                            {shownRequests.map((request) => <FriendRequest key={request.username} username={request.username} picture={request.picture} busy={busy} onAction={handleAction('requests', pageHeading)} />)}
                            {shownRequests.length < lists.received.length && (
                                <button type="button" className="text-button button-start" onClick={() => setAreAllShown(true)}>See all {lists.received.length} requests</button>
                            )}
                        </div>
                    )}

                    {hasFriends ? (
                        <div className="friends-tabs">
                            <FriendTabs tab={tab} friendCount={lists.friendCount} onChange={changeTab} />
                            <div role="tabpanel" id="friends-panel" aria-labelledby="friends-tab" hidden={tab !== 'friends'}>
                                <h2 className="visually-hidden">Your friends</h2>
                                <FriendGrid friendCount={lists.friendCount} />
                                {people}
                            </div>
                            <div role="tabpanel" id="activity-panel" aria-labelledby="activity-tab" hidden={tab !== 'activity'}>
                                <h2 className="visually-hidden">Activity</h2>
                                {tab === 'activity' && <FriendActivity key={lists.friendCount} />}
                            </div>
                        </div>
                    ) : people}
                </>
            )}
        </main>
    );
};
