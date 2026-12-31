import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import api from '../api/api';
import { BookCover } from '../components/BookCover';
import { GoogleBooksLink } from '../components/GoogleBooksLink';
import { StarIcon } from '../components/Icons';
import { ProfilePicture } from '../components/ProfilePicture';
import { Rating } from '../components/Rating';
import { RelatedBooks } from '../components/RelatedBooks';
import { ReviewDate } from '../components/ReviewDate';
import { ReadingDetails } from '../components/ReadingDetails';
import { ShelfButton } from '../components/ShelfButton';
import { YourReview } from '../components/YourReview';
import { useMyBook } from '../components/useMyBook';
import { usePageTitle } from '../components/usePageTitle';
import { REVIEW_SORT_OPTIONS } from '../constants/sortConstants';
import { getCover } from '../utils/covers';
import { countOf, formatAverage } from '../utils/format';
import { getAverage, getBookTitle } from '../utils/pageInfo';
import { getPictureUrl } from '../utils/pictures';
import { NotFound } from './NotFound';

const SHELVES_WITHOUT_DETAILS = [null, 'want_to_read'];

const SORT_REVIEWS = {
    newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
    oldest: (a, b) => new Date(a.created_at) - new Date(b.created_at),
    highest: (a, b) => b.rating - a.rating,
    lowest: (a, b) => a.rating - b.rating,
};

const Description = ({ paragraphs }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isLong, setIsLong] = useState(false);
    const container = useRef(null);

    useEffect(() => {
        const element = container.current;
        if (!element || isOpen) return;

        const measure = () => setIsLong(element.scrollHeight > element.clientHeight + 1);
        measure();
        document.fonts?.ready.then(measure);
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
    }, [paragraphs, isOpen]);

    if (!paragraphs) return <p className="muted">The description could not be loaded. Please try again later.</p>;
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
                                <span className="muted"><ReviewDate time={review.created_at} /></span>
                            </div>
                            <p className="review-text">{review.written_review}</p>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
};

const BookPage = ({ id, isLoggedIn, initialPage }) => {
    const location = useLocation();
    const [page, setPage] = useState(initialPage ?? undefined);
    const [pageError, setPageError] = useState('');
    const [reviews, setReviews] = useState(initialPage?.reviews ?? []);
    const [friends, setFriends] = useState([]);
    const [reviewsError, setReviewsError] = useState('');
    usePageTitle(page?.isMissing ? null : page && getBookTitle(page.book));

    const loadReviews = useCallback(async () => {
        try {
            const { data } = await api.get('reviews', { params: { bookId: id } });
            setReviews(data);
            setReviewsError('');
        } catch {
            setReviewsError('Reviews could not be loaded. Please try again later.');
        }
    }, [id]);

    useEffect(() => {
        if (initialPage) return;
        api.get(`pages/books/${id}`)
            .then(({ data }) => {
                setPage(data);
                setReviews(data.reviews);
            })
            .catch((err) => (err.response?.data?.code === 'page_not_found' ? setPage({ isMissing: true }) : setPageError('This book could not be loaded. Please try again later.')));
    }, [id, initialPage]);

    useEffect(() => {
        if (!isLoggedIn) return;
        api.get('friends').then(({ data }) => setFriends(data.friends.map(({ username }) => username))).catch(() => {});
        if (initialPage) loadReviews();
    }, [isLoggedIn, initialPage, loadReviews]);

    const { mine, hasFailed, saveEntry, removeFromShelf, saveReview, removeReview } = useMyBook(id, isLoggedIn, loadReviews);

    if (pageError) {
        return <main className="page"><p className="error-text" role="alert">{pageError}</p></main>;
    }

    if (!page) {
        return <main className="loading" role="status"><div className="loading-spinner" /><p>Loading book...</p></main>;
    }

    if (page.isMissing) {
        return <NotFound title="We couldn’t find that book" text="It may have been removed, or the address is wrong. Try searching for it." />;
    }

    const { title, authors, synopsis, imageLink: cover, viewability } = page.book;
    const author = authors.join(', ') || 'Unknown author';
    const { average, ratingCount, reviewCount } = getAverage(reviews);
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
                    {average !== null ? (
                        <div className="rating book-rating">
                            <StarIcon size={18} />
                            <strong>{formatAverage(average)}</strong>
                            <span className="muted">{countOf(ratingCount, 'rating')}, {countOf(reviewCount, 'review')}</span>
                        </div>
                    ) : !reviewsError && <p className="muted">No ratings yet</p>}
                    <Description paragraphs={synopsis} />
                    <GoogleBooksLink bookId={id} title={title} viewability={viewability} />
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

            <div className="book-related">
                <RelatedBooks title={authors.length > 0 ? `More by ${authors[0]}` : 'More by this author'} books={page.moreByAuthor} />
                <RelatedBooks title="Books like this" books={page.similarBooks} more={page.hasSimilarPage && { to: `/books/${page.mainBookId}/similar`, text: `See all books like ${title}` }} />
            </div>
        </main>
    );
};

export const BookDetails = ({ isLoggedIn, initialPage }) => {
    const { id } = useParams();
    return <BookPage key={id} id={id} isLoggedIn={isLoggedIn} initialPage={initialPage} />;
};
