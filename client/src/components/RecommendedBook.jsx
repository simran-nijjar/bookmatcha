import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { getCover } from '../utils/covers';
import { BookCover } from './BookCover';
import { FormMessage } from './FormMessage';
import { BookmarkIcon, RemoveIcon } from './Icons';

const REASONS = [
    { status: 'read', label: 'Already read it' },
    { status: 'taste', label: 'Not my kind of book' },
    { status: 'author', label: 'Not this author' },
];

const getOutcome = (status, author) => ({
    read: { title: 'Moved to Read', text: 'You can rate it from your bookshelf.' },
    taste: { title: 'Thanks', text: 'We’ll show fewer books like this one.' },
    author: { title: 'Author hidden', text: `We won’t recommend ${author}.` },
}[status]);

export const RecommendedBook = ({ book, note, state, hasFailed, onChange }) => {
    const { bookId, title, author, mainAuthor, imageLink } = book;
    const { status, isSaved } = state;
    const outcome = getOutcome(status, mainAuthor);
    const removeButton = useRef(null);
    const undoButton = useRef(null);
    const lastStatus = useRef(status);

    useLayoutEffect(() => {
        if (lastStatus.current === status) return;
        lastStatus.current = status;
        if (document.activeElement === document.body) {
            (undoButton.current ?? removeButton.current)?.focus({ preventScroll: true });
        }
    }, [status]);

    const error = <FormMessage error={hasFailed && 'That could not be saved. Please try again.'} />;

    if (status) {
        return (
            <li className={`removed-book ${outcome ? 'removed-book-done' : ''}`}>
                <strong>{outcome?.title ?? 'Removed'}</strong>
                <p className="muted">{outcome?.text ?? title}</p>
                <button ref={undoButton} type="button" className="text-button button-start" aria-label={`Undo removing ${title}`} onClick={() => onChange({ status: null })}>Undo</button>
                {error}
                {!outcome && (
                    <div className="removed-reasons" role="group" aria-label={`Why did you remove ${title}? (optional)`}>
                        <p className="muted" aria-hidden="true">Why? (optional)</p>
                        {REASONS.filter((reason) => reason.status !== 'author' || mainAuthor).map((reason) => (
                            <button key={reason.status} type="button" onClick={() => onChange({ status: reason.status })}>{reason.label}</button>
                        ))}
                    </div>
                )}
            </li>
        );
    }

    return (
        <li className="recommended-book">
            <Link to={`/books/${bookId}`} className="book-link">
                <BookCover src={getCover(imageLink, 360)} fallbackSrc={imageLink} title={title} author={author} alt="" />
                <span className="book-details">
                    <span className="book-title">{title}</span>
                    {author && <span className="book-author muted">{author}</span>}
                    {note && <span className="book-note muted">{note}</span>}
                </span>
            </Link>
            <div className="recommended-actions">
                <button type="button" className="text-button" aria-pressed={isSaved} onClick={() => onChange({ isSaved: !isSaved })}>
                    <BookmarkIcon />
                    <span>{isSaved ? 'Saved' : 'Want to read'}<span className="visually-hidden">: {title}</span></span>
                </button>
                <button ref={removeButton} type="button" className="remove-button" aria-label={`Not interested in ${title}`} title="Not interested" onClick={() => onChange({ status: 'removed' })}>
                    <RemoveIcon />
                </button>
            </div>
            {error}
        </li>
    );
};
