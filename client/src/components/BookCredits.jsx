import { Link, useLocation } from 'react-router';

const PAGES_WITH_BOOKS = /^\/(home|search|books|recommendations|shelf|import|friends|readers)(\/|$)/;

export const BookCredits = () => {
    const { pathname } = useLocation();

    return (
        <footer className="credits">
            {PAGES_WITH_BOOKS.test(pathname) && (
                <>
                    <a href="https://www.google.com" target="_blank" rel="noreferrer"><img src="/google/powered-by-google.png" alt="Powered by Google" width="62" height="30" /></a>
                    <a href="https://openlibrary.org" target="_blank" rel="noreferrer">Some covers from Open Library</a>
                </>
            )}
            <Link to="/privacy">Privacy policy</Link>
        </footer>
    );
};
