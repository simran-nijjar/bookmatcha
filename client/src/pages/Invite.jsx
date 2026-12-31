import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import api from '../api/api';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { LoadingScreen } from '../components/LoadingScreen';
import { ProfilePicture } from '../components/ProfilePicture';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { getErrorMessage } from '../utils/friendActions';
import { INVITE_GONE_TITLE, withInvite } from '../utils/invites';
import { getPictureUrl } from '../utils/pictures';

const GONE = { status: 'gone' };

const Picture = ({ path, picture, name }) => (
    <span className="friend-initial picture-medium"><ProfilePicture src={getPictureUrl(path, picture)} name={name} /></span>
);

const InviterPicture = ({ username, picture }) => <Picture path={`readers/${username}/picture`} picture={picture} name={username} />;

const InvitePage = ({ user, isAuthLoading, initialPage, code, onFriendAdded }) => {
    const isLoggedIn = user !== null;
    const [publicInvite, setPublicInvite] = useState(initialPage?.isMissing ? GONE : initialPage);
    const [myInvite, setMyInvite] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const { busy, run } = useBusy();
    const heading = useRef(null);
    const invite = isLoggedIn ? myInvite : publicInvite;
    const needsInvite = invite === null;

    useEffect(() => {
        if (isAuthLoading || !needsInvite) return;
        const [path, save] = isLoggedIn ? ['invites', setMyInvite] : ['pages/invites', setPublicInvite];
        let isCurrent = true;
        api.get(`${path}/${code}`)
            .then(({ data }) => isCurrent && save(data))
            .catch((error) => {
                if (!isCurrent) return;
                if (error.response?.data?.code === 'page_not_found') save(GONE);
                else setLoadError(error.response?.status === 429 ? 'Too many attempts. Please try again in 15 minutes.' : 'This invite could not be loaded. Please try again later.');
            });
        return () => { isCurrent = false; };
    }, [code, isAuthLoading, isLoggedIn, needsInvite]);

    const { username, picture, status = 'guest' } = invite ?? {};
    const titles = {
        guest: `${username} invited you to bookmatcha`,
        open: `Be friends with ${username}?`,
        friends: `You and ${username} are friends`,
        yours: 'This is your invite link',
        gone: INVITE_GONE_TITLE,
    };
    const title = titles[status];
    usePageTitle(!invite ? 'Invite' : status === 'gone' && initialPage?.isMissing ? null : title, { isWhole: status === 'guest' });

    const addFriend = async () => {
        setActionError('');
        try {
            const { data } = await api.post(`invites/${code}/accept`);
            setMyInvite(data);
            onFriendAdded?.();
        } catch (error) {
            if (error.response?.data?.code === 'page_not_found') setMyInvite(GONE);
            else {
                setActionError(getErrorMessage(error));
                return;
            }
        }
        heading.current?.focus({ preventScroll: true });
    };

    if (loadError) return <main className="invite-page"><p className="error-text" role="alert">{loadError}</p></main>;
    if (!invite) return <LoadingScreen />;

    const renderPage = (text, actions, pictures, note) => (
        <main className="invite-page">
            {pictures && <div className="invite-pictures" aria-hidden="true">{pictures}</div>}
            <div className="invite-text">
                <h1 ref={heading} tabIndex={-1}>{title}</h1>
                <p className="muted">{text}</p>
            </div>
            {actions}
            {note && <p className="invite-note muted">{note}</p>}
        </main>
    );
    const inviter = username && <InviterPicture username={username} picture={picture} />;

    if (status === 'gone') {
        return renderPage('Ask your friend to send you a new one.', <Link className="button button-large button-start" to={isLoggedIn ? '/home' : '/'}>Go to bookmatcha</Link>);
    }
    if (status === 'yours') {
        return renderPage('Send it to someone you’d like to be friends with.', <Link className="button button-large button-start" to="/friends">Go to Friends</Link>, inviter);
    }
    if (status === 'friends') {
        return renderPage(`Take a look at what’s on ${username}’s shelves.`, (
            <div className="invite-actions">
                <Link className="button button-large" to={`/readers/${username}`}>See {username}’s shelves</Link>
                <Link className="button button-secondary button-large" to="/friends">All friends</Link>
            </div>
        ), <>{inviter}<Picture path="users/picture" picture={user.picture} name={user.username} /></>);
    }
    if (status === 'open') {
        return renderPage('You’ll see each other’s shelves, ratings, and reviews, and what you’re reading. You can remove a friend at any time.', (
            <div>
                <div className="invite-actions">
                    <LoadingButton className="button button-large" isLoading={busy !== null} loadingText="Adding..." onClick={() => run('add', addFriend)}>Add friend</LoadingButton>
                    <Link className="button button-secondary button-large" to="/home">Not now</Link>
                </div>
                <FormMessage error={actionError} />
            </div>
        ), inviter);
    }
    return renderPage(`Rate what you’ve read, get matcha-ed with your next book, and see what ${username} is reading.`, (
        <div className="invite-choices">
            <Link className="button button-large" to={withInvite('/register', code)}>Join and add {username}</Link>
            <Link className="button button-secondary button-large" to={withInvite('/login', code)}>I have an account</Link>
        </div>
    ), inviter, 'Friends can see each other’s shelves, ratings, and reviews, and what they’re reading. You can remove a friend at any time.');
};

export const Invite = (props) => {
    const { code } = useParams();
    return <InvitePage key={code} code={code} {...props} />;
};
