import { Link, NavLink, useLocation } from 'react-router';
import { AccountMenu } from './AccountMenu';
import { RequestCount } from './RequestCount';
import SearchBar from './SearchBar';
import { getPictureUrl } from '../utils/pictures';

const PAGES_WITHOUT_LOGIN = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/verify-email-sent'];

export const Header = ({ user, requestCount, newFriendCount, onLogout }) => {
    const { pathname } = useLocation();

    return (
        <header className="header">
            <div className="header-inner">
                <Link className="logo" to={user ? '/home' : '/'}>bookmatcha</Link>
                {user ? (
                    <>
                        <nav className="header-links" aria-label="Main">
                            <NavLink to="/recommendations">For you</NavLink>
                            <NavLink to="/shelf">Bookshelf</NavLink>
                            <NavLink to="/friends">Friends <RequestCount requests={requestCount} newFriends={newFriendCount} /></NavLink>
                        </nav>
                        <div className="header-tools">
                            <SearchBar />
                            <AccountMenu name={user.firstName || user.username} picture={getPictureUrl('users/picture', user.picture)} onLogout={onLogout} />
                        </div>
                    </>
                ) : !PAGES_WITHOUT_LOGIN.includes(pathname) && !pathname.startsWith('/invite/') && (
                    <Link className="header-login" to="/login">Log in</Link>
                )}
            </div>
        </header>
    );
};
