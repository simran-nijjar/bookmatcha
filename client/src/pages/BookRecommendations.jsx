import { useState, useEffect } from 'react';
import '../styles.css';
import { useNavigate } from 'react-router';
import api from '../api/api';
import { useBusy } from '../components/useBusy';
import StarRating from '../components/StarRating';
import { BookCover } from '../components/BookCover';

// This file contains the book recommendations page which recommends user books based on what they have in their library
const booksPerPage = 20;

export const BookRecommendations = () => {
  const [books, setBooks] = useState([]);
  const [personalized, setPersonalized] = useState(true);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const { busy, run } = useBusy();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchRecommendations = async () => {
      try {
        const response = await api.get('recommendations');
        setBooks(response.data.books);
        setPersonalized(response.data.personalized);
      } catch {
        setError('Error fetching recommendations.');
      } finally {
        setLoading(false);
      }
    };
    fetchRecommendations();
  }, []);

  const visibleBooks = books.slice((currentPage - 1) * booksPerPage, currentPage * booksPerPage);
  const hasMore = books.length > currentPage * booksPerPage;

  const insertBook = async (book) => {
    try {
     const response = await api.post('books/insertbook', { bookId: book.bookId });

      if (response.status === 200 || response.status === 201) {
        navigate(`/books/${book.bookId}`, { state: { book } });
      }
    } catch { }
  };

  const goToPage = (page) => {
    setCurrentPage(page);
    window.scrollTo(0, 0);
  };

  return (
    <div className="page-container">
      <h1 className="title">Book Recommendations</h1>

      {error ? (
        <p className="error-text" style={{ textAlign: 'center' }}>{error}</p>
      ) : loading? (
          <div className="loading-container">
                <div className="loading-spinner" />
                <p className="subtitle">Finding your recommendations...</p>
            </div>
      ) : books.length === 0 ? (
        <p className="empty-message">
          Search and add more books to your library to get recommendations.
        </p>
      ) : (
        <>
          <p className="subtitle">
            {personalized ? "Here are some books we've matcha-ed for you." : 'Rate or shelve a few books to get your own matches. Until then, here are some popular ones.'}
          </p>

          <div className="recommendations-grid">
            {visibleBooks.map(book => (
              <div key={book.bookId} className={`book-card ${busy === book.bookId ? 'book-card-loading' : ''}`} aria-busy={busy === book.bookId} onClick={() => run(book.bookId, () => insertBook(book))} style={{ cursor: 'pointer'}}>

                <BookCover
                    src={book.imageLink}
                    title={book.title}
                    alt={`${book.title} cover`}
                    className="book-cover"
                />

                <div className="book-content">
                  <div>
                    <button type="button" className="book-title card-action">{book.title}</button>
                    <div className="book-author">{book.author}</div>
                    <div className="book-reason">{book.reason}</div>
                    <div><span><StarRating rating={book.averageRating || 0} readOnly /></span></div>
                      <div>{Number(book.averageRating || 0) > 0 ? Number(book.averageRating).toFixed(2) + '/5' : 'No ratings'}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pagination">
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
          </div>
        </>
      )}
    </div>
  );
};