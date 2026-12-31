import { Link, NavLink, useLocation } from 'react-router';
import { AccountMenu } from './AccountMenu';
import SearchBar from './SearchBar';

const PAGES_WITHOUT_LOGIN = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/verify-email-sent'];

export const Header = ({ user, requestCount, onLogout }) => {
    const { pathname } = useLocation();
    const initial = [...(user?.firstName || user?.username || '?')][0];

    return (
        <header className="header">
            <div className="header-inner">
                <Link className="logo" to={user ? '/home' : '/'}>bookmatcha</Link>
                {user ? (
                    <>
                        <nav className="header-links" aria-label="Main">
                            <NavLink to="/recommendations">For you</NavLink>
                            <NavLink to="/shelf">Bookshelf</NavLink>
                        </nav>
                        <div className="header-tools">
                            <SearchBar />
                            <AccountMenu initial={initial} requestCount={requestCount} onLogout={onLogout} />
                        </div>
                    </>
                ) : !PAGES_WITHOUT_LOGIN.includes(pathname) && (
                    <Link className="header-login" to="/login">Log in</Link>
                )}
            </div>
        </header>
    );
};
