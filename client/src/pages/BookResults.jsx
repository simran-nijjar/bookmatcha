import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import api from '../api/api';
import { BookGrid, BookGridLoading } from '../components/BookGrid';
import { PageHeading } from '../components/PageHeading';
import { Pagination } from '../components/Pagination';
import { fetchResults } from '../components/SearchUtilities';
import { usePageTitle } from '../components/usePageTitle';
import { getVolumeCover } from '../utils/covers';
import { countOf } from '../utils/format';

export function BookResults() {
    const { key: locationKey } = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const query = (searchParams.get('q') || '').trim();
    const pageParam = Number(searchParams.get('page'));
    const page = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
    const [results, setResults] = useState([]);
    const [isBackup, setIsBackup] = useState(false);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [ratings, setRatings] = useState({});
    usePageTitle(query ? `Results for “${query}”` : 'Search');

    useEffect(() => {
        let isCurrent = true;

        const loadRatings = async (books) => {
            if (books.length === 0) return;
            try {
                const res = await api.get('books/average-rating', { params: { bookIds: books.map((book) => book.id).join(',') } });
                if (isCurrent) setRatings(Object.fromEntries(res.data.map((item) => [item.BookID, item])));
            } catch {
                if (isCurrent) setRatings({});
            }
        };

        const loadResults = async () => {
            setError('');
            setResults([]);
            setHasMore(false);
            setIsBackup(false);
            setLoading(query !== '');
            if (!query) return;

            try {
                const data = await fetchResults(query, page);
                if (!isCurrent) return;
                setResults(data.items || []);
                setHasMore(Boolean(data.hasMore));
                setIsBackup(Boolean(data.isBackup));
                loadRatings(data.items || []);
            } catch (err) {
                if (!isCurrent) return;
                setError(err.response?.status === 429
                    ? 'Too many searches. Please wait a minute and try again.'
                    : 'Something went wrong while searching. Please try again later.');
            } finally {
                if (isCurrent) setLoading(false);
            }
        };

        loadResults();
        return () => { isCurrent = false; };
    }, [query, page, locationKey]);

    if (!query) {
        return (
            <main className="page">
                <PageHeading title="Search">Use the search bar to find a book by title or author.</PageHeading>
            </main>
        );
    }

    const summary = page > 1 || hasMore ? `Page ${page}` : countOf(results.length, 'book');

    return (
        <main className="page">
            <PageHeading title={`Results for “${query}”`}>{loading ? 'Searching...' : !error && results.length > 0 && summary}</PageHeading>
            {loading ? <BookGridLoading count={12} text="Searching..." />
                : error ? <p className="error-text" role="alert">{error}</p>
                    : (
                        <>
                            {isBackup && <p className="muted" role="status">Google Books isn’t available right now, so these results come from bookmatcha and Open Library.</p>}
                            {results.length === 0 && <p className="muted">{page > 1 ? 'No more results.' : 'No books found. Try another title or author.'}</p>}
                            <BookGrid books={results.map(({ id, volumeInfo }) => ({
                                id,
                                title: volumeInfo.title,
                                author: volumeInfo.authors?.join(', ') || 'Unknown author',
                                image: getVolumeCover(volumeInfo),
                                rating: ratings[id]?.AverageRating,
                                ratingCount: ratings[id]?.RatingCount,
                            }))} />
                            <Pagination page={page} hasMore={hasMore} onChange={(newPage) => setSearchParams(newPage > 1 ? { q: query, page: String(newPage) } : { q: query })} />
                        </>
                    )}
        </main>
    );
}
