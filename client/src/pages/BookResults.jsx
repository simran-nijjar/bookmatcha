import { useState, useEffect } from 'react';
import '../styles.css'
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import api from '../api/api';
import { useBusy } from '../components/useBusy';
import StarRating from '../components/StarRating';
import { BookCover } from '../components/BookCover';
import { fetchResults } from '../components/SearchUtilities';

// This file contains the details of the book results that the user searches for

export function BookResults() {
  const navigate = useNavigate();
  const { key: locationKey } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get('q') || '').trim();
  const pageParam = Number(searchParams.get('page'));
  const currentPage = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const [results, setResults] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const { busy, run } = useBusy();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [averageRatings, setAverageRatings] = useState({});

  useEffect(() => {
    let isCurrent = true;

    const loadResults = async () => {
      setError('');
      setResults([]);
      setHasMore(false);
      if (!query) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const data = await fetchResults(query, currentPage);
        if (!isCurrent) return;
        setResults(data.items || []);
        setHasMore(Boolean(data.hasMore));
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
  }, [query, currentPage, locationKey]);

  useEffect(() => {
    if (results.length > 0) {
      fetchAverageRatings(results.map(book => book.id));
    }
  }, [results]);

  const goToPage = (page) => {
    setSearchParams(page > 1 ? { q: query, page: String(page) } : { q: query });
    window.scrollTo(0, 0);
  };

  // When a book is selected, it will be inserted into the backend if it's not already inserted
  const insertBook = async (book) => {
    try {
      const response = await api.post('books/insertbook', { bookId: book.id });
      // Successful book insertion will navigate to the book details page
      if (response.status === 200 || response.status === 201) {
        navigate(`/books/${book.id}`, { state: { book } });
      }
    } catch (err) {
      if (err.response?.status === 401) {
        navigate(`/books/${book.id}`);
      }
    }
  };

  const fetchAverageRatings = async (bookIds) => {
    try {
      const response = await api.get('books/average-rating', {
        params: { bookIds: bookIds.join(",") }
      });
      const ratings = response.data.reduce((acc, item) => {
        acc[item.BookID] = item.AverageRating;
        return acc;
      }, {});
      setAverageRatings(ratings);
    } catch { }
  };

  return (
    <div className="page-container">
      <h1 className="title">Search Results</h1>
      {loading ? (
        <div className="loading-container">
          <div className="loading-spinner" />
        </div>
      ) : error ? (
        <p className="error-text">{error}</p>
      ) : !query ? (
        <p className="empty-message">Use the search bar to find a book by title or author.</p>
      ) : (
        <>
          {results.length === 0 && (
            <p className="empty-message">{currentPage > 1 ? 'No more results' : 'No results found'}</p>
          )}

          {/* Display book thumbnail, title, and author */}
          <div className="recommendations-grid">
            {results.map((book, index) => (
              <div key={index} className={`book-card ${busy === book.id ? 'book-card-loading' : ''}`} aria-busy={busy === book.id} onClick={() => run(book.id, () => insertBook(book))} style={{ cursor: 'pointer'}}>

                <BookCover
                    src={book.volumeInfo.imageLinks?.thumbnail}
                    title={book.volumeInfo.title}
                    className="book-cover"
                />

                <div className="book-content">
                  <div>
                    <button type="button" className="book-title card-action">{book.volumeInfo.title}</button>
                    <div className="book-author">By: {book.volumeInfo.authors?.join(', ') || 'Unknown'}</div>
                    <div><span><StarRating rating={averageRatings[book.id] || 0} readOnly /></span>
                      <div>{Number(averageRatings[book.id] || 0) > 0 ? Number(averageRatings[book.id]).toFixed(2) + '/5' : 'No ratings'}</div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Previous and next page buttons */}
          {(results.length > 0 || currentPage > 1) && <div className="pagination">
            <button
              className="theme-custom"
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage === 1}
            >
              Previous
            </button>
            <button
              className="theme-custom"
              onClick={() => goToPage(currentPage + 1)}
              disabled={!hasMore}
            >
              Next
            </button>
          </div>}
        </>
      )}
    </div>
  );
}