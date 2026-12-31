import { countOf } from '../utils/format';

export const RequestCount = ({ requests, newFriends }) => {
    const count = requests + newFriends;
    if (count === 0) return null;
    const parts = [requests > 0 && countOf(requests, 'friend request'), newFriends > 0 && countOf(newFriends, 'new friend')];

    return (
        <span className="request-count">
            <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
            <span className="visually-hidden">{parts.filter(Boolean).join(', ')}</span>
        </span>
    );
};
