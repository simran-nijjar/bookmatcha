import { useEffect, useRef, useState } from 'react';
import api from '../api/api';
import { getCover, getVolumeCover } from '../utils/covers';
import { BookCover } from './BookCover';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';
import { fetchResults } from './SearchUtilities';
import { useBusy } from './useBusy';

const MAX_SHOWN = 8;

export const FindBook = ({ importId, book, onFound, onClose }) => {
    const { busy, run } = useBusy();
    const [query, setQuery] = useState(`${book.title.replace(/\s*\([^)]*\)/g, '')} ${book.author}`.trim().slice(0, 200));
    const [results, setResults] = useState(null);
    const [error, setError] = useState('');
    const input = useRef(null);

    useEffect(() => input.current.focus(), []);

    const search = (event) => run('search', async () => {
        setError('');
        setResults(null);
        try {
            const { items = [] } = await fetchResults(query.trim());
            setResults(items.slice(0, MAX_SHOWN));
        } catch (err) {
            setError(err.response?.status === 429 ? 'Too many searches. Please wait a minute and try again.' : 'Something went wrong while searching. Please try again later.');
        }
    }, event);

    const choose = (bookId) => run(bookId, async () => {
        setError('');
        try {
            const { data } = await api.post(`imports/${importId}/books/${book.id}`, { bookId });
            onFound(book, data);
        } catch (err) {
            setError(err.response?.data?.message || 'That book could not be added. Please try again later.');
        }
    });

    return (
        <div className="find-book">
            <form role="search" onSubmit={search}>
                <input ref={input} type="search" aria-label={`Search for ${book.title}`} maxLength={200} required value={query} onChange={(event) => setQuery(event.target.value)} />
                <LoadingButton type="submit" className="button" isLoading={busy === 'search'} loadingText="Searching..." disabled={busy !== null || !query.trim()}>Search</LoadingButton>
                <button type="button" className="text-button" onClick={onClose}>Cancel</button>
            </form>
            <FormMessage error={error} />
            <p role="status" className={results?.length === 0 ? 'muted' : 'visually-hidden'}>{results && (results.length === 0 ? 'No books found. Try only the title.' : 'Choose the right book below.')}</p>
            {results?.length > 0 && (
                <ul>
                    {results.map(({ id, volumeInfo }) => {
                        const image = getVolumeCover(volumeInfo);
                        const author = volumeInfo.authors?.join(', ') || 'Unknown author';
                        return (
                            <li key={id}>
                                <BookCover src={getCover(image, 360)} fallbackSrc={image} title={volumeInfo.title} author={author} alt="" />
                                <div><strong>{volumeInfo.title}</strong><p className="muted">{author}</p></div>
                                <LoadingButton className="button button-secondary" isLoading={busy === id} loadingText="Adding..." disabled={busy !== null} aria-label={`Choose ${volumeInfo.title} by ${author}`} onClick={() => choose(id)}>Choose</LoadingButton>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
};
