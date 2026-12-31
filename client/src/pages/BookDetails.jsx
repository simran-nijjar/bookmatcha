import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import api from '../api/api';
import { BookCover } from '../components/BookCover';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { StarIcon } from '../components/Icons';
import { LoadingButton } from '../components/LoadingButton';
import { Rating } from '../components/Rating';
import { ShelfSelector } from '../components/ShelfSelector';
import StarRating from '../components/StarRating';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { REVIEW_SORT_OPTIONS } from '../constants/sortConstants';
import { getCover } from '../utils/covers';
import { getSynopsis } from '../utils/description';
import { countOf, formatAverage, formatTime } from '../utils/format';

const MAX_REVIEW_LENGTH = 2000;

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

const YourReview = ({ bookId, savedReview, onBeforeSave, onUpdate }) => {
    const [text, setText] = useState(savedReview?.written_review || '');
    const [rating, setRating] = useState(Number(savedReview?.rating) || 0);
    const [status, setStatus] = useState({});
    const { busy, run } = useBusy();

    const save = (review, success) => run('save', async () => {
        setStatus({});
        try {
            await onBeforeSave();
            await (savedReview ? api.put : api.post)('reviews', { bookId, ...review });
            setRating(review.rating);
            setStatus({ success });
            await onUpdate().catch(() => {});
        } catch (err) {
            setStatus({ error: err.response?.status === 400 && err.response.data?.message ? err.response.data.message : 'That could not be saved. Please try again later.' });
        }
    });

    const saveReview = (event) => {
        event.preventDefault();
        if (rating === 0) {
            setStatus({ error: 'Please choose a star rating first.' });
            return;
        }
        save({ writtenReview: text, rating }, text.trim() ? 'Your review was posted.' : 'Your rating was saved.');
    };

    return (
        <form className="book-section" onSubmit={saveReview}>
            <h2>Your review</h2>
            <StarRating rating={rating} setRating={(newRating) => save({ writtenReview: savedReview?.written_review || '', rating: newRating }, 'Your rating was saved.')} />
            <Field
                id="review"
                label="Review (optional)"
                as="textarea"
                rows={4}
                maxLength={MAX_REVIEW_LENGTH}
                placeholder="What stayed with you?"
                value={text}
                onChange={(event) => setText(event.target.value)}
            />
            <FormMessage {...status} />
            <div className="form-actions">
                <LoadingButton type="submit" isLoading={busy !== null} loadingText="Saving...">{savedReview?.written_review ? 'Update review' : 'Post review'}</LoadingButton>
                <span className="muted">{text.length} / {MAX_REVIEW_LENGTH}</span>
            </div>
        </form>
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
            {reviews.length === 0 ? <p className="muted">No written reviews yet.</p> : (
                <div>
                    {sortedReviews.map((review) => (
                        <article key={review.BookReviewID} className="review">
                            <div className="review-heading">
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
    const [mine, setMine] = useState(null);
    const isInDatabase = useRef(false);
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

    const loadMine = useCallback(async () => {
        const [review, entry] = await Promise.all([
            api.get('reviews/books/user', { params: { bookId: id } }),
            api.get(`user-books/${id}`),
        ]);
        setMine({ review: review.data[0] || null, entry: entry.data });
    }, [id]);

    useEffect(() => {
        api.get(`google-books/books/${id}`)
            .then((res) => setBook(res.data))
            .catch((err) => setBookError(err.response?.status === 404 ? 'We couldn’t find that book.' : 'This book could not be loaded. Please try again later.'));
        loadReviews();
        if (isLoggedIn) loadMine().catch(() => setMine({ hasFailed: true }));
    }, [id, isLoggedIn, loadReviews, loadMine]);

    const addToDatabase = async () => {
        if (isInDatabase.current) return;
        await api.post('books/insertbook', { bookId: id });
        isInDatabase.current = true;
    };

    if (bookError) {
        return <main className="page"><p className="error-text" role="alert">{bookError}</p></main>;
    }

    if (!book) {
        return <main className="loading" role="status"><div className="loading-spinner" /><p>Loading book...</p></main>;
    }

    const { title = 'Untitled', authors, description, imageLinks } = book.volumeInfo || {};
    const author = authors?.join(', ') || 'Unknown author';
    const ratings = reviews.map((review) => Number(review.rating)).filter((rating) => rating > 0);
    const writtenReviews = reviews.filter((review) => review.written_review?.trim());

    return (
        <main className="book-page">
            <aside className="book-side">
                <BookCover src={getCover(imageLinks?.thumbnail, 560)} fallbackSrc={imageLinks?.thumbnail} title={title} author={author} alt={`Cover of ${title}`} />
                {mine && !mine.hasFailed && (
                    <ShelfSelector bookId={id} entry={mine.entry} onBeforeSave={addToDatabase} onUpdate={loadMine} />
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
                </section>

                {mine && !mine.hasFailed && (
                    <YourReview bookId={id} savedReview={mine.review} onBeforeSave={addToDatabase} onUpdate={() => Promise.all([loadReviews(), loadMine()])} />
                )}
                {mine?.hasFailed && (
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
