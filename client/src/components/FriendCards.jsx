import { Link } from 'react-router';
import { getCover } from '../utils/covers';
import { formatRating, formatWhen } from '../utils/format';
import { BookCover } from './BookCover';

const ACTIONS = { reviewed: 'reviewed', rated: 'rated', started: 'started reading', read: 'read' };

const describeDate = (time, rating) => {
    const when = formatWhen(time).replace(/^on /, '');
    return rating > 0 ? `${formatRating(rating)} out of 5, ${when}` : `${when[0].toUpperCase()}${when.slice(1)}`;
};

const FriendCard = ({ username, type, happenedAt, bookCount, book }) => {
    const { bookId, title, author, imageLink, rating } = book;
    const isGroup = bookCount > 1;

    return (
        <Link className="friend-card home-card" to={isGroup ? '/friends?tab=activity' : `/books/${bookId}`}>
            <span className="friend-card-cover"><BookCover src={getCover(imageLink, 180)} fallbackSrc={imageLink} title={title} author={author} alt="" /></span>
            <span className="friend-card-text">
                <span className="muted"><b>{username}</b> {ACTIONS[type]}{isGroup && ` ${bookCount} books`}</span>
                <strong>{title}{isGroup && ` and ${bookCount - 1} more`}</strong>
                <span className="muted">{describeDate(happenedAt, isGroup ? null : rating)}</span>
            </span>
        </Link>
    );
};

export const FriendCards = ({ cards }) => (
    <ul className="friend-grid">
        {cards.map((card) => <li key={card.username}><FriendCard {...card} /></li>)}
    </ul>
);

export const FriendCardsLoading = ({ count }) => (
    <div role="status">
        <span className="visually-hidden">Loading your friends’ books...</span>
        <div className="friend-grid" aria-hidden="true">
            {Array.from({ length: count }, (_, index) => <div key={index} className="home-card-loading skeleton" />)}
        </div>
    </div>
);
