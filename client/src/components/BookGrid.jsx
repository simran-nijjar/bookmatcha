import { Link } from 'react-router';
import { BookCover } from './BookCover';
import { Rating } from './Rating';
import { getCover } from '../utils/covers';

export const BookGrid = ({ books }) => (
    <ul className="book-grid">
        {books.map((book, index) => (
            <li key={`${book.id}-${index}`}>
                <Link to={`/books/${book.id}`} className="book-link" rel={book.isUnrated ? 'nofollow' : undefined}>
                    <BookCover src={getCover(book.image, 360)} fallbackSrc={book.image} title={book.title} author={book.author} alt="" />
                    <span className="book-details">
                        <span className="book-title">{book.title}</span>
                        {book.author && <span className="book-author muted">{book.author}</span>}
                        {Number(book.rating) > 0 && <Rating rating={book.rating} count={book.ratingCount} note={book.ratingNote} />}
                        {book.note && <span className="book-note muted">{book.note}</span>}
                    </span>
                </Link>
            </li>
        ))}
    </ul>
);

export const BookGridLoading = ({ count = 6, text = 'Loading books...' }) => (
    <div role="status">
        <span className="visually-hidden">{text}</span>
        <div className="book-grid" aria-hidden="true">
            {Array.from({ length: count }, (_, index) => <div key={index} className="cover skeleton" />)}
        </div>
    </div>
);
