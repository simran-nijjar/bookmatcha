import { useLocation } from 'react-router';

const PAGES_WITH_BOOKS = /^\/(home|search|books|recommendations|shelf|import|friends|readers)(\/|$)/;

export const BookCredits = () => {
    const { pathname } = useLocation();
    if (!PAGES_WITH_BOOKS.test(pathname)) return null;

    return (
        <div className="credits">
            <a href="https://www.google.com" target="_blank" rel="noreferrer"><img src="/google/powered-by-google.png" alt="Powered by Google" width="62" height="30" /></a>
            <a href="https://openlibrary.org" target="_blank" rel="noreferrer">Some covers and books from Open Library</a>
        </div>
    );
};
