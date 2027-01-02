import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import api from '../api/api';
import { getCover } from '../utils/covers';
import { countOf } from '../utils/format';
import { BookCover } from './BookCover';
import { LoadingButton } from './LoadingButton';
import { PersonPicture } from './PersonPicture';

const SEARCH_FROM = 13;
const SEARCH_DELAY_MS = 250;
const SORTS = [['reading', 'Reading now'], ['name', 'A to Z']];

const getPageSize = () => (window.matchMedia?.('(max-width: 711px)').matches ? 12 : 24);

const FriendCard = ({ username, picture, reading }) => (
    <Link className="friend-card" to={`/readers/${username}`}>
        <PersonPicture username={username} picture={picture} />
        <span className="friend-card-text">
            <strong>{username}</strong>
            <span className="muted">{reading ? `Reading ${reading.title}` : 'Nothing in progress'}</span>
        </span>
        {reading && <span className="friend-card-cover"><BookCover src={getCover(reading.imageLink, 120)} fallbackSrc={reading.imageLink} title={reading.title} author={reading.author} alt="" /></span>}
    </Link>
);

export const FriendGrid = ({ friendCount }) => {
    const [pageSize] = useState(getPageSize);
    const [search, setSearch] = useState('');
    const [sort, setSort] = useState(SORTS[0][0]);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const latest = useRef(0);
    const list = useRef(null);
    const focusFrom = useRef(null);
    const term = search.trim();
    const hasTools = friendCount >= SEARCH_FROM;

    const load = useCallback(async (offset) => {
        latest.current += 1;
        const request = latest.current;
        try {
            const { data } = await api.get('friends/list', { params: { search: term, sort, offset, limit: pageSize } });
            if (request !== latest.current) return false;
            setError('');
            setResult((current) => {
                if (offset === 0) return data;
                const shown = new Set(current.friends.map(({ username }) => username));
                return { total: data.total, friends: [...current.friends, ...data.friends.filter(({ username }) => !shown.has(username))], nextOffset: offset + data.friends.length };
            });
            return true;
        } catch {
            if (request === latest.current) setError('Your friends could not be loaded. Please try again later.');
            return false;
        }
    }, [term, sort, pageSize]);

    useEffect(() => {
        const timer = setTimeout(() => load(0), term ? SEARCH_DELAY_MS : 0);
        return () => clearTimeout(timer);
    }, [load, term, friendCount]);

    useEffect(() => {
        if (focusFrom.current === null) return;
        list.current?.querySelectorAll('a')[focusFrom.current]?.focus({ preventScroll: true });
        focusFrom.current = null;
    }, [result]);

    const showMore = async () => {
        setIsLoadingMore(true);
        focusFrom.current = result.friends.length;
        if (!await load(result.nextOffset ?? result.friends.length)) focusFrom.current = null;
        setIsLoadingMore(false);
    };

    const shown = result?.friends.length ?? 0;

    return (
        <div className="friend-list">
            {hasTools && (
                <div className="friend-tools">
                    <input type="search" aria-label="Find a friend" placeholder="Find a friend" maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={search} onChange={(event) => setSearch(event.target.value)} />
                    <select className="select" aria-label="Sort friends" value={sort} onChange={(event) => setSort(event.target.value)}>
                        {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </div>
            )}
            {error && <p className="error-text" role="alert">{error}</p>}
            {!result && !error && <p className="muted text-loading" role="status">Loading friends...</p>}
            {result && hasTools && <p className="visually-hidden" role="status">{term && result.total > 0 && `${countOf(result.total, 'friend')} found`}</p>}
            {result?.total === 0 && <p className="muted" role="status">None of your friends match that name.</p>}
            {shown > 0 && (
                <ul ref={list} className="friend-grid">
                    {result.friends.map((friend) => <li key={friend.username}><FriendCard {...friend} /></li>)}
                </ul>
            )}
            {shown > 0 && shown < result.total && (
                <div className="show-more">
                    <LoadingButton className="button button-secondary" isLoading={isLoadingMore} loadingText="Loading..." onClick={showMore}>Show more</LoadingButton>
                    <p className="muted">Showing {shown} of {result.total}</p>
                </div>
            )}
        </div>
    );
};
