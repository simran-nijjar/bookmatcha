import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import api from '../api/api';
import { BookGrid, BookGridLoading } from '../components/BookGrid';
import { FriendCards, FriendCardsLoading } from '../components/FriendCards';
import { PageHeading } from '../components/PageHeading';
import { useFriendCards } from '../components/useFriendCards';
import { usePageTitle } from '../components/usePageTitle';

const BOOKS_PER_ROW = 6;

const RecommendedBooks = () => {
    const [result, setResult] = useState(null);

    useEffect(() => {
        api.get('recommendations').then((res) => setResult(res.data)).catch(() => setResult({ books: [] }));
    }, []);

    if (result?.books?.length === 0) return null;

    return (
        <section className="page-section">
            <div className="section-heading">
                <h2>{result?.personalized === false ? 'Popular books' : 'Matcha-ed for you'}</h2>
                <Link to="/recommendations">See all recommendations</Link>
            </div>
            {result?.books
                ? <BookGrid books={result.books.slice(0, BOOKS_PER_ROW).map((book) => ({ ...book, id: book.bookId, image: book.imageLink, rating: book.averageRating }))} />
                : <BookGridLoading text="Finding your recommendations..." />}
        </section>
    );
};

export const HomePage = ({ isLoggedIn, friendCards, onFriendCardsChange }) => {
    const [topBooks, setTopBooks] = useState(null);
    const [error, setError] = useState('');
    const { cards, room } = useFriendCards(isLoggedIn, friendCards, onFriendCardsChange);
    const hasCards = cards ? cards.length > 0 : room > 0;
    usePageTitle('Home');

    useEffect(() => {
        api.get('books/top-rated')
            .then((res) => setTopBooks(res.data))
            .catch(() => setError('The top rated books could not be loaded. Please try again later.'));
    }, []);

    return (
        <main className="page page-spacious">
            {hasCards && (
                <section className="page-section">
                    <div className="section-heading">
                        <h1>From your friends</h1>
                        <Link to="/friends?tab=activity">See all activity</Link>
                    </div>
                    {cards ? <FriendCards cards={cards} /> : <FriendCardsLoading count={room} />}
                </section>
            )}
            <section className="page-section">
                <PageHeading title="Top rated by readers" level={hasCards ? 'h2' : 'h1'}>These are the top books users have been sipping on.</PageHeading>
                {error ? <p className="error-text" role="alert">{error}</p>
                    : !topBooks ? <BookGridLoading />
                        : topBooks.length === 0 ? <p className="muted">No books have been rated yet.</p>
                            : (
                                <BookGrid books={topBooks.slice(0, BOOKS_PER_ROW).map((book) => ({
                                    id: book.BookID,
                                    title: book.Title,
                                    author: book.Author,
                                    image: book.ImageLink,
                                    rating: book.AverageRating,
                                    ratingCount: book.RatingCount,
                                }))} />
                            )}
            </section>
            {isLoggedIn && <RecommendedBooks />}
        </main>
    );
};
