import { useRef, useState } from 'react';
import { Link } from 'react-router';
import api from '../api/api';
import { SHELVES } from '../constants/shelves';
import { getCover } from '../utils/covers';
import { formatRating, formatWhen } from '../utils/format';
import { getErrorMessage } from '../utils/friendActions';
import { BookCover } from './BookCover';
import { FormMessage } from './FormMessage';
import { BookmarkIcon, StarIcon } from './Icons';
import { toEntry } from './useMyBook';

const ACTIONS = {
    reviewed: 'reviewed',
    rated: 'rated',
    started: 'started reading',
    read: 'added to their Read shelf',
};
const WANT_TO_READ = 'want_to_read';
const MAX_REVIEW_LENGTH = 300;

const getShelfName = ({ slug, name }) => SHELVES.find((shelf) => shelf.slug === slug)?.name ?? name;

const saveForLater = async (bookId) => {
    const [saved, shelves] = await Promise.all([api.get(`user-books/${bookId}`), api.get('shelves')]);
    if (saved.data?.shelfSlug) return { slug: saved.data.shelfSlug, name: saved.data.shelfName };

    const { mediaType, startDate, finishedDate } = toEntry(saved.data);
    const { shelf_id: shelfId } = shelves.data.find(({ slug }) => slug === WANT_TO_READ);
    await api.post('user-books', { bookId, shelfId, mediaType, startDate, finishedDate });
    return { slug: WANT_TO_READ };
};

const removeSaved = async (bookId) => {
    await api.delete(`user-books/${bookId}`);
    return null;
};

const Review = ({ username, text }) => (
    <>
        <p className="activity-review">{text.length > MAX_REVIEW_LENGTH ? `${text.slice(0, MAX_REVIEW_LENGTH).trimEnd()}…` : text}</p>
        {text.length > MAX_REVIEW_LENGTH && <Link className="text-button" to={`/readers/${username}/reviews`}>Read the full review</Link>}
    </>
);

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

export const FriendActivity = ({ activity }) => {
    const [changed, setChanged] = useState({});
    const [failed, setFailed] = useState({});
    const saving = useRef(new Set());
    const getShelf = ({ bookId, myShelf }) => (bookId in changed ? changed[bookId] : myShelf);

    const toggle = async (item, key) => {
        const { bookId } = item;
        if (saving.current.has(bookId)) return;

        const shelf = getShelf(item);
        const show = (next) => setChanged((current) => ({ ...current, [bookId]: next }));
        saving.current.add(bookId);
        setFailed({});
        show(shelf ? null : { slug: WANT_TO_READ });
        try {
            show(await (shelf ? removeSaved : saveForLater)(bookId));
        } catch (error) {
            show(shelf);
            setFailed({ [key]: getErrorMessage(error) });
        } finally {
            saving.current.delete(bookId);
        }
    };

    return activity.map((item) => {
        const key = `${item.username}-${item.bookId}-${item.type}`;
        return <Activity key={key} item={item} shelf={getShelf(item)} error={failed[key]} onToggle={() => toggle(item, key)} />;
    });
};
