import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import api from '../api/api';
import { BookCover } from '../components/BookCover';
import { BookGrid, BookGridLoading } from '../components/BookGrid';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PageHeading } from '../components/PageHeading';
import { ProfilePicture } from '../components/ProfilePicture';
import { Rating } from '../components/Rating';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { SHELVES } from '../constants/shelves';
import { getCover } from '../utils/covers';
import { formatTime } from '../utils/format';
import { FRIEND_ACTIONS, getErrorMessage } from '../utils/friendActions';
import { getPictureUrl } from '../utils/pictures';

const REVIEWS_TAB = 'reviews';

const Reviews = ({ reviews }) => (
    <div className="reader-reviews">
        {reviews.map(({ bookId, title, author, imageLink, rating, review, reviewedAt }) => (
            <article key={bookId} className="reader-review">
                <Link to={`/books/${bookId}`} tabIndex={-1} aria-hidden="true">
                    <BookCover src={getCover(imageLink, 360)} fallbackSrc={imageLink} title={title} author={author} alt="" />
                </Link>
                <div className="reader-review-content">
                    <div>
                        <h2><Link to={`/books/${bookId}`}>{title}</Link></h2>
                        {author && <p className="muted">{author}</p>}
                    </div>
                    <div className="review-heading">
                        {rating > 0 && <Rating rating={rating} />}
                        <span className="muted">{formatTime(reviewedAt)}</span>
                    </div>
                    {review?.trim() && <p className="review-text">{review}</p>}
                </div>
            </article>
        ))}
    </div>
);

const ReaderPage = ({ username, tab }) => {
    const [library, setLibrary] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [endedWith, setEndedWith] = useState(null);
    const [actionError, setActionError] = useState('');
    const { busy, run } = useBusy();
    usePageTitle(library && !endedWith ? `${username}’s books` : 'Friends');

    useEffect(() => {
        Promise.all([api.get(`readers/${username}`), api.get(`readers/${username}/books`), api.get(`readers/${username}/reviews`)])
            .then(([reader, books, reviews]) => setLibrary({ picture: reader.data.picture, books: books.data, reviews: reviews.data }))
            .catch((error) => setLoadError(error.response?.status === 404 ? 'not_friends' : 'failed'));
    }, [username]);

    const act = (name) => {
        const { question, send, success } = FRIEND_ACTIONS[name];
        if (!window.confirm(question(username))) return;

        run(name, async () => {
            setActionError('');
            try {
                await send(username);
                setEndedWith(success(username));
            } catch (error) {
                setActionError(getErrorMessage(error));
            }
        });
    };

    if (endedWith) {
        return (
            <main className="page">
                <PageHeading title="Friends" />
                <FormMessage success={endedWith} />
                <Link to="/friends" className="button button-secondary button-start">Go to Friends</Link>
            </main>
        );
    }

    if (loadError === 'not_friends') {
        return (
            <main className="page">
                <PageHeading title="You can’t see this page">You aren’t friends with {username}, or that username doesn’t exist.</PageHeading>
                <Link to="/friends" className="button button-secondary button-start">Go to Friends</Link>
            </main>
        );
    }

    const tabs = library && [
        ...SHELVES.map(({ slug, name }) => ({ slug, name, items: library.books.filter(({ shelf }) => shelf === slug) })),
        { slug: REVIEWS_TAB, name: 'Ratings and reviews', items: library.reviews },
    ];
    const current = tabs?.find(({ slug }) => slug === tab);

    return (
        <main className="page">
            <div className="reader-heading">
                <div className="reader-name">
                    <span className="friend-initial picture-medium" aria-hidden="true"><ProfilePicture src={getPictureUrl(`readers/${username}/picture`, library?.picture)} name={username} /></span>
                    <PageHeading title={`${username}’s books`}>See what they’ve read, and what they thought of it.</PageHeading>
                </div>
                {library && (
                    <div className="person-actions">
                        {['remove', 'block'].map((name) => {
                            const { label, loadingText, className = 'text-button' } = FRIEND_ACTIONS[name];
                            return (
                                <LoadingButton key={name} className={className} isLoading={busy === name} disabled={busy !== null} loadingText={loadingText} onClick={() => act(name)}>
                                    {name === 'remove' ? 'Remove friend' : label}
                                </LoadingButton>
                            );
                        })}
                    </div>
                )}
            </div>
            <FormMessage error={actionError} />

            {loadError ? <p className="error-text" role="alert">These books could not be loaded. Please try again later.</p> : !tabs ? <BookGridLoading /> : (
                <>
                    <nav className="tabs" aria-label="Shelves and reviews">
                        {tabs.map(({ slug, name, items }) => (
                            <Link key={slug} to={`/readers/${username}/${slug}`} aria-current={slug === tab ? 'page' : undefined}>
                                {name} <span>{items.length}</span>
                            </Link>
                        ))}
                    </nav>
                    {!current ? <p className="muted">Shelf not found. Choose one above.</p>
                        : current.items.length === 0 ? <p className="muted">Nothing here yet.</p>
                            : tab === REVIEWS_TAB ? <Reviews reviews={current.items} />
                                : <BookGrid books={current.items.map(({ bookId, title, author, imageLink, rating }) => ({ id: bookId, title, author, image: imageLink, rating, ratingNote: 'their rating' }))} />}
                </>
            )}
        </main>
    );
};

export const Reader = ({ user }) => {
    const { username, tab = SHELVES[0].slug } = useParams();
    if (username === user.username) return <Navigate to="/shelf" replace />;
    return <ReaderPage key={username} username={username} tab={tab} />;
};
