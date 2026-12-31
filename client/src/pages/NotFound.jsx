import { Link } from 'react-router';
import { PageHeading } from '../components/PageHeading';
import SearchBar from '../components/SearchBar';
import { usePageTitle } from '../components/usePageTitle';
import { FEATURED_BOOKS } from '../constants/featuredBooks';
import { BookGrid } from '../components/BookGrid';

const BOOKS = FEATURED_BOOKS.map(({ id, title, author, coverUrl }) => ({ id, title, author, image: coverUrl }));

export const NotFound = ({ title = 'Page not found', text = 'This page doesn’t exist, or it has moved. Check the address, or search for a book.' }) => {
    usePageTitle(title);

    return (
        <main className="page page-spacious">
            <section className="page-section">
                <PageHeading title={title}>{text}</PageHeading>
                <SearchBar />
                <p><Link to="/">Go to the home page</Link></p>
            </section>
            <section className="page-section">
                <h2>Or start with one of these</h2>
                <BookGrid books={BOOKS} />
            </section>
        </main>
    );
};
