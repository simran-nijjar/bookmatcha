import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { BookGridLoading } from '../components/BookGrid';
import { HiddenRecommendations } from '../components/HiddenRecommendations';
import { PageHeading } from '../components/PageHeading';
import { RecommendedBook } from '../components/RecommendedBook';
import { usePageTitle } from '../components/usePageTitle';
import { useRecommendations } from '../components/useRecommendations';

const BOOKS_PER_GROUP = 6;
const MIN_GROUP_SIZE = 3;

const getGroups = (books) => {
    const reasons = [...new Set(books.map((book) => book.reason))]
        .map((title) => ({ title, books: books.filter((book) => book.reason === title) }));
    const groups = reasons.filter((group) => group.books.length >= MIN_GROUP_SIZE);
    const others = reasons.filter((group) => group.books.length < MIN_GROUP_SIZE).flatMap((group) => group.books);
    if (others.length === 0) return groups;
    return [...groups, { title: groups.length > 0 ? 'More for you' : 'Picked for you', books: others, hasNotes: true }];
};

const RecommendationGroup = ({ title, books, hasNotes, getState, failedBooks, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <section className="recommendation-group">
            <h2>{title}</h2>
            <ul className="book-grid">
                {books.slice(0, isOpen ? undefined : BOOKS_PER_GROUP).map((book) => (
                    <RecommendedBook
                        key={book.bookId}
                        book={book}
                        note={hasNotes && book.reason}
                        state={getState(book.bookId)}
                        hasFailed={failedBooks[book.bookId]}
                        onChange={(changes) => onChange(book.bookId, changes)}
                    />
                ))}
            </ul>
            {books.length > BOOKS_PER_GROUP && (
                <button type="button" className="text-button button-start" aria-expanded={isOpen} aria-label={`${isOpen ? 'Show fewer' : 'Show more'}: ${title}`} onClick={() => setIsOpen(!isOpen)}>
                    {isOpen ? 'Show fewer' : 'Show more'}
                </button>
            )}
        </section>
    );
};

export const BookRecommendations = () => {
    const isHiddenPage = useLocation().pathname.replace(/\/$/, '').endsWith('/hidden');
    const { result, hasFailed, hidden, hiddenFailed, getState, failedBooks, change, showAgain } = useRecommendations();
    usePageTitle(isHiddenPage ? 'Hidden' : 'For you');

    if (isHiddenPage) {
        return <HiddenRecommendations hidden={hidden} hasFailed={hiddenFailed} onShowAgain={showAgain} />;
    }

    const books = result?.books ?? [];
    const hiddenCount = hidden ? hidden.books.length + hidden.authors.length : 0;
    const hiddenAuthors = books.filter(({ bookId }) => getState(bookId).status === 'author').map((book) => book.mainAuthor);
    const isShown = (book) => getState(book.bookId).status || !book.author?.split(', ').some((name) => hiddenAuthors.includes(name));
    const groups = getGroups(books).map((group) => ({ ...group, books: group.books.filter(isShown) })).filter((group) => group.books.length > 0);

    return (
        <main className="page recommendations">
            <div className="recommendations-heading">
                <PageHeading title="Your recommendations">
                    {result?.personalized === false
                        ? 'Rate or shelve a few books to get your own matches. Until then, here are some popular ones.'
                        : 'Here are some books we’ve matcha-ed for you.'}
                </PageHeading>
                <Link to="/recommendations/hidden">{hiddenCount > 0 ? `Hidden (${hiddenCount})` : 'Hidden'}</Link>
            </div>
            {hasFailed ? <p className="error-text" role="alert">Your recommendations could not be loaded. Please try again later.</p>
                : !result ? <BookGridLoading count={12} text="Finding your recommendations..." />
                    : books.length === 0 ? <p className="muted">Search for books you’ve read and rate them to get recommendations.</p>
                        : groups.map((group) => (
                            <RecommendationGroup key={group.title} {...group} getState={getState} failedBooks={failedBooks} onChange={change} />
                        ))}
        </main>
    );
};
