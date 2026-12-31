import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import api from '../api/api';
import { BookCover } from '../components/BookCover';
import { GoogleBooksLink } from '../components/GoogleBooksLink';
import { StarIcon } from '../components/Icons';
import { ProfilePicture } from '../components/ProfilePicture';
import { Rating } from '../components/Rating';
import { ReadingDetails } from '../components/ReadingDetails';
import { ShelfButton } from '../components/ShelfButton';
import { YourReview } from '../components/YourReview';
import { useMyBook } from '../components/useMyBook';
import { usePageTitle } from '../components/usePageTitle';
import { REVIEW_SORT_OPTIONS } from '../constants/sortConstants';
import { getCover, getVolumeCover } from '../utils/covers';
import { getSynopsis } from '../utils/description';
import { countOf, formatAverage, formatTime } from '../utils/format';
import { getPictureUrl } from '../utils/pictures';

const SHELVES_WITHOUT_DETAILS = [null, 'want_to_read'];

const SORT_REVIEWS = {
    newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
    oldest: (a, b) => new Date(a.created_at) - new Date(b.created_at),
    highest: (a, b) => b.rating - a.rating,
    lowest: (a, b) => a.rating - b.rating,
};

const Description = ({ html }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isLong, setIsLong] = useState(false);
    const container = useRef(null);
    const paragraphs = useMemo(() => getSynopsis(html), [html]);

    useLayoutEffect(() => {
        const element = container.current;
        if (!element || isOpen) return;

        const measure = () => setIsLong(element.scrollHeight > element.clientHeight + 1);
        measure();
        document.fonts?.ready.then(measure);
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [paragraphs, isOpen]);

    if (paragraphs.length === 0) return <p className="muted">No description available.</p>;

    return (
        <>
            <div ref={container} className={`description ${isOpen ? '' : 'description-short'}`}>
                {paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </div>
            {isLong && (
                <button type="button" className="text-button button-start" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
                    {isOpen ? 'Read less' : 'Read more'}
                </button>
            )}
        </>
    );
};

const ReaderReviews = ({ reviews, friends }) => {
    const [sortBy, setSortBy] = useState('newest');
    const isFriend = (review) => friends.includes(review.user_name);
    const sortedReviews = [...reviews].sort((a, b) => isFriend(b) - isFriend(a) || SORT_REVIEWS[sortBy](a, b));

    return (
        <section className="book-section">
            <div className="reviews-heading">
                <h2>Reader reviews</h2>
                {reviews.length > 1 && (
                    <select className="select" aria-label="Sort reviews" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                        {REVIEW_SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                )}
            </div>
            {reviews.length === 0 ? <p className="muted">No reviews yet. If you’ve read it, yours could be the first.</p> : (
                <div>
                    {sortedReviews.map((review) => (
                        <article key={review.BookReviewID} className="review">
                            <div className="review-heading">
                                <span className="friend-initial picture-small" aria-hidden="true"><ProfilePicture src={getPictureUrl(`readers/${review.user_name}/picture`, review.picture)} name={review.user_name} /></span>
                                {isFriend(review) ? (
                                    <>
                                        <Link to={`/readers/${review.user_name}`}>{review.user_name}</Link>
                                        <span className="friend-label">Friend</span>
                                    </>
                                ) : <strong>{review.user_name}</strong>}
                                <Rating rating={review.rating} />
                                <span className="muted">{formatTime(review.created_at)}</span>
                            </div>
                            <p className="review-text">{review.written_review}</p>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
};

const BookPage = ({ id, isLoggedIn }) => {
    const location = useLocation();
    const [book, setBook] = useState(null);
    const [bookError, setBookError] = useState('');
    const [reviews, setReviews] = useState([]);
    const [friends, setFriends] = useState([]);
    const [reviewsError, setReviewsError] = useState('');
    usePageTitle(book?.volumeInfo?.title);

    const loadReviews = useCallback(async () => {
        try {
            const [reviewsRes, friendNames] = await Promise.all([
                api.get('reviews', { params: { bookId: id } }),
                isLoggedIn ? api.get('friends').then(({ data }) => data.friends.map(({ username }) => username)).catch(() => []) : [],
            ]);
            setReviews(reviewsRes.data);
            setFriends(friendNames);
            setReviewsError('');
        } catch {
            setReviewsError('Reviews could not be loaded. Please try again later.');
        }
    }, [id, isLoggedIn]);

    useEffect(() => {
        api.get(`google-books/books/${id}`)
            .then((res) => setBook(res.data))
            .catch((err) => setBookError(err.response?.status === 404 ? 'We couldn’t find that book.' : 'This book could not be loaded. Please try again later.'));
        loadReviews();
    }, [id, loadReviews]);

    const { mine, hasFailed, saveEntry, removeFromShelf, saveReview, removeReview } = useMyBook(id, isLoggedIn, loadReviews);

    if (bookError) {
        return <main className="page"><p className="error-text" role="alert">{bookError}</p></main>;
    }

    if (!book) {
        return <main className="loading" role="status"><div className="loading-spinner" /><p>Loading book...</p></main>;
    }

    const { title = 'Untitled', authors, description } = book.volumeInfo || {};
    const cover = getVolumeCover(book.volumeInfo);
    const author = authors?.join(', ') || 'Unknown author';
    const ratings = reviews.map((review) => Number(review.rating)).filter((rating) => rating > 0);
    const writtenReviews = reviews.filter((review) => review.written_review?.trim());

    return (
        <main className="book-page">
            <aside className="book-side">
                <BookCover src={getCover(cover, 560)} fallbackSrc={cover} title={title} author={author} alt={`Cover of ${title}`} />
                {mine && (
                    <div>
                        <ShelfButton shelves={mine.shelves} shelfSlug={mine.entry.shelfSlug} onChange={(shelfSlug) => saveEntry({ shelfSlug })} onRemove={removeFromShelf} />
                        {!SHELVES_WITHOUT_DETAILS.includes(mine.entry.shelfSlug) && (
                            <ReadingDetails key={mine.entry.shelfSlug} entry={mine.entry} hasFinished={!['reading', 'dnf'].includes(mine.entry.shelfSlug)} onSave={saveEntry} />
                        )}
                    </div>
                )}
            </aside>

            <div className="book-main">
                <section className="book-section">
                    <div className="page-heading">
                        <h1>{title}</h1>
                        <p className="book-byline">{author}</p>
                    </div>
                    {ratings.length > 0 ? (
                        <div className="rating book-rating">
                            <StarIcon size={18} />
                            <strong>{formatAverage(ratings.reduce((total, rating) => total + rating, 0) / ratings.length)}</strong>
                            <span className="muted">{countOf(ratings.length, 'rating')}, {countOf(writtenReviews.length, 'review')}</span>
                        </div>
                    ) : !reviewsError && <p className="muted">No ratings yet</p>}
                    <Description html={description} />
                    <GoogleBooksLink bookId={id} title={title} viewability={book.accessInfo?.viewability} />
                </section>

                {mine && <YourReview review={mine.review} isOnShelf={mine.entry.shelfSlug !== null} onSave={saveReview} onRemove={removeReview} />}
                {hasFailed && (
                    <section className="book-section"><p className="error-text" role="alert">Your shelf and review could not be loaded. Please try again later.</p></section>
                )}
                {!isLoggedIn && (
                    <section className="book-section">
                        <h2>Your review</h2>
                        <p className="muted"><Link to="/login" state={{ from: location }}>Log in</Link> to rate this book or add it to a shelf.</p>
                    </section>
                )}

                {reviewsError
                    ? <section className="book-section"><p className="error-text" role="alert">{reviewsError}</p></section>
                    : <ReaderReviews reviews={writtenReviews} friends={friends} />}
            </div>
        </main>
    );
};

export const BookDetails = ({ isLoggedIn }) => {
    const { id } = useParams();
    return <BookPage key={id} id={id} isLoggedIn={isLoggedIn} />;
};
