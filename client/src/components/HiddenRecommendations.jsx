import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { getCover } from '../utils/covers';
import { BookCover } from './BookCover';
import { FormMessage } from './FormMessage';
import { BackIcon } from './Icons';
import { LoadingButton } from './LoadingButton';
import { useBusy } from './useBusy';

export const HiddenRecommendations = ({ hidden, hasFailed, onShowAgain }) => {
    const heading = useRef(null);
    const { busy, run } = useBusy();
    const [error, setError] = useState('');

    const showAgain = (name, bookIds) => run(bookIds[0], async () => {
        setError('');
        if (await onShowAgain(bookIds)) heading.current?.focus({ preventScroll: true });
        else setError(`${name} could not be shown again. Please try again.`);
    });

    const renderButton = (name, bookIds) => (
        <LoadingButton className="button button-secondary" isLoading={busy === bookIds[0]} loadingText="Saving..." aria-label={`Show again: ${name}`} onClick={() => showAgain(name, bookIds)}>Show again</LoadingButton>
    );

    return (
        <main className="page hidden-books">
            <div className="page-heading">
                <Link to="/recommendations" className="back-link"><BackIcon />Your recommendations</Link>
                <h1 ref={heading} tabIndex={-1}>Hidden</h1>
                <p className="muted">We won’t recommend these. You can still find them in search.</p>
            </div>
            <FormMessage error={error} />
            {hasFailed ? <p className="error-text" role="alert">Your hidden list could not be loaded. Please try again later.</p>
                : !hidden ? <p className="muted text-loading" role="status">Loading your hidden list...</p>
                    : hidden.books.length + hidden.authors.length === 0 && <p>Nothing is hidden right now.</p>}
            {!hasFailed && hidden?.books.length > 0 && (
                <section>
                    <h2>Books</h2>
                    <ul>
                        {hidden.books.map(({ bookId, title, author, imageLink }) => (
                            <li key={bookId}>
                                <BookCover src={getCover(imageLink, 360)} fallbackSrc={imageLink} title={title} author={author} alt="" />
                                <div><strong>{title}</strong>{author && <p className="muted">{author}</p>}</div>
                                {renderButton(title, [bookId])}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {!hasFailed && hidden?.authors.length > 0 && (
                <section>
                    <h2>Authors</h2>
                    <ul>
                        {hidden.authors.map(({ name, bookIds }) => (
                            <li key={name}>
                                <div><strong>{name}</strong></div>
                                {renderButton(name, bookIds)}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </main>
    );
};
