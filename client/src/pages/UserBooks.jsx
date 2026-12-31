import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import api from '../api/api';
import { BookGrid, BookGridLoading } from '../components/BookGrid';
import { PageHeading } from '../components/PageHeading';
import { usePageTitle } from '../components/usePageTitle';
import { SHELVES, arrangeShelves } from '../constants/shelves';
import { formatDay, formatTime } from '../utils/format';

const MEDIA_TYPE_LABELS = { print: 'Print', ebook: 'E-book', audiobook: 'Audiobook' };

const describeBook = (book) => {
    const date = book.finished_date ? `Finished ${formatDay(book.finished_date)}`
        : book.start_date ? `Started ${formatDay(book.start_date)}`
            : `Added ${formatTime(book.created_at)}`;
    return [date, MEDIA_TYPE_LABELS[book.media_type]].filter(Boolean).join(' · ');
};

export const UserBooks = ({ isImporting = false }) => {
    const { shelfSlug = SHELVES[0].slug } = useParams();
    const [shelves, setShelves] = useState(null);
    const [books, setBooks] = useState([]);
    const [error, setError] = useState('');
    usePageTitle('My bookshelf');

    useEffect(() => {
        Promise.all([api.get('shelves'), api.get('user-books')])
            .then(([shelvesRes, booksRes]) => {
                setBooks(booksRes.data);
                setShelves(arrangeShelves(shelvesRes.data));
            })
            .catch(() => setError('Your bookshelf could not be loaded. Please try again later.'));
    }, [isImporting]);

    const shelf = shelves?.find(({ slug }) => slug === shelfSlug);
    const shelfBooks = shelf ? books.filter((book) => book.shelf_id === shelf.shelf_id) : [];

    return (
        <main className="page">
            <div className="shelf-heading">
                <PageHeading title="My bookshelf">Here you can organize all of your books.</PageHeading>
                {books.length > 0 && <Link to="/import" className="button button-secondary">Import books</Link>}
            </div>

            {error ? <p className="error-text" role="alert">{error}</p> : !shelves ? <BookGridLoading /> : (
                <>
                    <nav className="tabs" aria-label="Shelves">
                        {shelves.map(({ slug, name, shelf_id: shelfId }) => (
                            <Link key={slug} to={`/shelf/${slug}`} aria-current={slug === shelfSlug ? 'page' : undefined}>
                                {name} <span>{books.filter((book) => book.shelf_id === shelfId).length}</span>
                            </Link>
                        ))}
                    </nav>
                    {shelfBooks.length > 0 ? (
                        <BookGrid books={shelfBooks.map((book) => ({
                            id: book.book_id,
                            title: book.bookTitle,
                            author: book.bookAuthor,
                            image: book.bookImage,
                            rating: book.rating,
                            ratingNote: 'your rating',
                            note: describeBook(book),
                        }))} />
                    ) : shelf && books.length === 0 ? (
                        <section className="import-welcome">
                            <div>
                                <h2>Start with the books you’ve read</h2>
                                <p>Already track your books on Goodreads? Bring them with you, and we’ll have recommendations ready.</p>
                            </div>
                            <div className="import-actions">
                                <Link to="/import" className="button">Import from Goodreads</Link>
                                <Link to="/search" className="button button-secondary">Search for a book</Link>
                            </div>
                        </section>
                    ) : (
                        <div className="empty-state">
                            <div>
                                <h2>{shelf ? 'Nothing here yet' : 'Shelf not found'}</h2>
                                <p className="muted">
                                    {shelf
                                        ? SHELVES.find(({ slug }) => slug === shelfSlug)?.empty ?? 'Books you add to this shelf will show up here.'
                                        : 'Choose one of your shelves above.'}
                                </p>
                            </div>
                            {shelf && <Link to="/recommendations" className="button button-secondary">Browse recommendations</Link>}
                        </div>
                    )}
                </>
            )}
        </main>
    );
};
