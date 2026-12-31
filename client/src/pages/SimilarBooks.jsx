import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import api from '../api/api';
import { BookGrid } from '../components/BookGrid';
import { PageHeading } from '../components/PageHeading';
import { toGridBook } from '../components/RelatedBooks';
import { usePageTitle } from '../components/usePageTitle';
import { getSimilarTitle } from '../utils/pageInfo';
import { NotFound } from './NotFound';

const SimilarPage = ({ id, initialPage }) => {
    const [page, setPage] = useState(initialPage ?? undefined);
    const [error, setError] = useState('');
    usePageTitle(page?.isMissing ? null : page && getSimilarTitle(page.book));

    useEffect(() => {
        if (initialPage) return;
        api.get(`pages/books/${id}/similar`)
            .then(({ data }) => setPage(data))
            .catch((err) => (err.response?.data?.code === 'page_not_found' ? setPage({ isMissing: true }) : setError('This page could not be loaded. Please try again later.')));
    }, [id, initialPage]);

    if (error) return <main className="page"><p className="error-text" role="alert">{error}</p></main>;
    if (!page) return <main className="loading" role="status"><div className="loading-spinner" /><p>Loading books...</p></main>;
    if (page.isMissing) return <NotFound title="No similar books yet" text="We don’t have enough matches for this book yet. Try searching for another one." />;

    return (
        <main className="page page-spacious">
            <section className="page-section">
                <PageHeading title={getSimilarTitle(page.book)}>Books that share its genres or its fans, with ratings from bookmatcha readers.</PageHeading>
                <p><Link to={`/books/${page.book.bookId}`}>Ratings and reviews of {page.book.title}</Link></p>
                <BookGrid books={page.books.map(toGridBook)} />
            </section>
        </main>
    );
};

export const SimilarBooks = ({ initialPage }) => {
    const { id } = useParams();
    return <SimilarPage key={id} id={id} initialPage={initialPage} />;
};
