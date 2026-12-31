import { useEffect, useState } from 'react';
import api from '../api/api';
import { BookGrid, BookGridLoading } from '../components/BookGrid';
import { PageHeading } from '../components/PageHeading';
import { Pagination } from '../components/Pagination';
import { usePageTitle } from '../components/usePageTitle';

const BOOKS_PER_PAGE = 20;

export const BookRecommendations = () => {
    const [books, setBooks] = useState(null);
    const [personalized, setPersonalized] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    usePageTitle('For you');

    useEffect(() => {
        api.get('recommendations')
            .then((res) => {
                setBooks(res.data.books);
                setPersonalized(res.data.personalized);
            })
            .catch(() => setError('Your recommendations could not be loaded. Please try again later.'));
    }, []);

    const goToPage = (newPage) => {
        setPage(newPage);
        window.scrollTo(0, 0);
    };

    const visibleBooks = (books || []).slice((page - 1) * BOOKS_PER_PAGE, page * BOOKS_PER_PAGE);

    return (
        <main className="page">
            <PageHeading title="Your recommendations">
                {personalized
                    ? 'Here are some books we’ve matcha-ed for you.'
                    : 'Rate or shelve a few books to get your own matches. Until then, here are some popular ones.'}
            </PageHeading>
            {error ? <p className="error-text" role="alert">{error}</p>
                : !books ? <BookGridLoading count={12} text="Finding your recommendations..." />
                    : books.length === 0 ? <p className="muted">Search for books you’ve read and rate them to get recommendations.</p>
                        : (
                            <>
                                <BookGrid books={visibleBooks.map((book) => ({ ...book, id: book.bookId, image: book.imageLink, rating: book.averageRating, note: book.reason }))} />
                                <Pagination page={page} hasMore={books.length > page * BOOKS_PER_PAGE} onChange={goToPage} />
                            </>
                        )}
        </main>
    );
};
