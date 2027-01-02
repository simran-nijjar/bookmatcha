import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import api from '../api/api';
import { SHELVES } from '../constants/shelves';
import { getCover } from '../utils/covers';
import { formatRating, formatWhen } from '../utils/format';
import { getErrorMessage } from '../utils/friendActions';
import { WANT_TO_READ, removeFromShelf, saveForLater } from '../utils/shelfActions';
import { BookCover } from './BookCover';
import { FormMessage } from './FormMessage';
import { BookmarkIcon, StarIcon } from './Icons';
import { LoadingButton } from './LoadingButton';

const ACTIONS = {
    reviewed: 'reviewed',
    rated: 'rated',
    started: 'started reading',
    read: 'added to their Read shelf',
};
const GROUP_ACTIONS = {
    rated: (count) => `rated ${count} books`,
    started: (count) => `started reading ${count} books`,
    read: (count) => `added ${count} books to their Read shelf`,
};
const MAX_REVIEW_LENGTH = 300;
const MAX_GROUP_BOOKS = 6;

const getShelfName = ({ slug, name }) => SHELVES.find((shelf) => shelf.slug === slug)?.name ?? name;

const Review = ({ username, text }) => (
    <>
        <p className="activity-review">{text.length > MAX_REVIEW_LENGTH ? `${text.slice(0, MAX_REVIEW_LENGTH).trimEnd()}…` : text}</p>
        {text.length > MAX_REVIEW_LENGTH && <Link className="text-button" to={`/readers/${username}/reviews`}>Read the full review</Link>}
    </>
);

const Group = ({ username, type, happenedAt, books }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <article className="activity-group">
            <p className="muted"><Link className="activity-name" to={`/readers/${username}`}>{username}</Link> {GROUP_ACTIONS[type](books.length)} {formatWhen(happenedAt)}</p>
            <ul>
                {(isOpen ? books : books.slice(0, MAX_GROUP_BOOKS)).map(({ bookId, title, author, imageLink, rating }) => (
                    <li key={bookId}>
                        <Link to={`/books/${bookId}`}>
                            <BookCover src={getCover(imageLink, 360)} fallbackSrc={imageLink} title={title} author={author} alt="" />
                            <span className="activity-title">{title}</span>
                            {rating > 0 && <span className="rating"><StarIcon /><strong>{formatRating(rating)}<span className="visually-hidden"> out of 5</span></strong></span>}
                        </Link>
                    </li>
                ))}
            </ul>
            {books.length > MAX_GROUP_BOOKS && (
                <button type="button" className="text-button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>{isOpen ? 'Show fewer' : `See all ${books.length}`}</button>
            )}
        </article>
    );
};

const Activity = ({ item, shelf, error, onToggle }) => {
    const { username, type, happenedAt, bookId, title, author, imageLink, rating, review } = item;
    const isSaved = shelf?.slug === WANT_TO_READ;

    return (
        <article className="activity">
            <Link to={`/books/${bookId}`} tabIndex={-1} aria-hidden="true">
                <BookCover src={getCover(imageLink, 360)} fallbackSrc={imageLink} title={title} author={author} alt="" />
            </Link>
            <div className="activity-content">
                <p className="muted"><Link className="activity-name" to={`/readers/${username}`}>{username}</Link> {ACTIONS[type]} {formatWhen(happenedAt)}</p>
                <h3><Link to={`/books/${bookId}`}>{title}</Link></h3>
                {author && <p className="muted">{author}</p>}
                {rating > 0 && <p className="rating"><StarIcon /><strong>{formatRating(rating)} out of 5</strong></p>}
                {review && <Review username={username} text={review} />}
                {shelf && !isSaved ? <p className="activity-shelf muted">On your {getShelfName(shelf)} shelf</p> : (
                    <button type="button" className="text-button" aria-pressed={isSaved} onClick={onToggle}>
                        <BookmarkIcon />
                        <span>{isSaved ? 'On your Want to read shelf' : 'Want to read'}<span className="visually-hidden">: {title}</span></span>
                    </button>
                )}
                <FormMessage error={error} />
            </div>
        </article>
    );
};

const getKey = ({ username, type, happenedAt, books }) => `${username}-${type}-${happenedAt}-${books[0].bookId}`;

export const FriendActivity = () => {
    const [entries, setEntries] = useState(null);
    const [next, setNext] = useState(null);
    const [hasFailed, setHasFailed] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [changed, setChanged] = useState({});
    const [failed, setFailed] = useState({});
    const saving = useRef(new Set());
    const getShelf = ({ bookId, myShelf }) => (bookId in changed ? changed[bookId] : myShelf);

    const load = useCallback(async (page) => {
        setHasFailed(false);
        try {
            const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
            const { data } = await api.get('friends/feed', { params: { timeZone, ...page } });
            setEntries((current) => (page ? [...current, ...data.entries] : data.entries));
            setNext(data.next);
        } catch {
            setHasFailed(true);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const showMore = async () => {
        setIsLoadingMore(true);
        await load(next);
        setIsLoadingMore(false);
    };

    const toggle = async (item, key) => {
        const { bookId } = item;
        if (saving.current.has(bookId)) return;

        const shelf = getShelf(item);
        const show = (shelfNow) => setChanged((current) => ({ ...current, [bookId]: shelfNow }));
        saving.current.add(bookId);
        setFailed({});
        show(shelf ? null : { slug: WANT_TO_READ });
        try {
            show(await (shelf ? removeFromShelf : saveForLater)(bookId));
        } catch (error) {
            show(shelf);
            setFailed({ [key]: getErrorMessage(error) });
        } finally {
            saving.current.delete(bookId);
        }
    };

    const problem = hasFailed && <p className="error-text" role="alert">Your friends’ books could not be loaded. Please try again later.</p>;
    if (!entries) return problem || <p className="muted text-loading" role="status">Loading activity...</p>;
    if (entries.length === 0) return <p className="muted">When your friends rate or review books, you’ll see it here.</p>;

    return (
        <div className="activity-list">
            {entries.map((entry) => {
                const key = getKey(entry);
                if (entry.books.length > 1) return <Group key={key} {...entry} />;
                const item = { ...entry, ...entry.books[0] };
                return <Activity key={key} item={item} shelf={getShelf(item)} error={failed[key]} onToggle={() => toggle(item, key)} />;
            })}
            {problem}
            {next && <div className="show-more"><LoadingButton className="button button-secondary" isLoading={isLoadingMore} loadingText="Loading..." onClick={showMore}>Show more</LoadingButton></div>}
        </div>
    );
};
