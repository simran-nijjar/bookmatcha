import { Link } from 'react-router';
import { BookGrid } from './BookGrid';

export const toGridBook = ({ bookId, title, author, imageLink, averageRating, ratingCount }) => ({
    id: bookId, title, author, image: imageLink, rating: averageRating, ratingCount, isUnrated: !ratingCount,
});

export const RelatedBooks = ({ title, books, more }) => (
    books.length > 0 && (
        <section className="related-books">
            <div className="section-heading">
                <h2>{title}</h2>
                {more && <Link to={more.to}>{more.text}</Link>}
            </div>
            <BookGrid books={books.map(toGridBook)} />
        </section>
    )
);
