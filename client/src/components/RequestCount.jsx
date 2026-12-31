import { countOf } from '../utils/format';

export const RequestCount = ({ count }) => count > 0 && (
    <span className="request-count">
        <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
        <span className="visually-hidden">{countOf(count, 'friend request')}</span>
    </span>
);
