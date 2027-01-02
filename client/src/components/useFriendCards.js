import { useEffect, useState } from 'react';
import api from '../api/api';

const STACKED = '(max-width: 1027px)';

const fitCards = (cards, room) => {
    const canGrow = room > 0 && !window.matchMedia?.(STACKED).matches;
    return canGrow ? cards : cards.slice(0, room);
};

export const useFriendCards = (isLoggedIn, expected = 0, onCountChange) => {
    const [room] = useState(isLoggedIn ? expected : 0);
    const [cards, setCards] = useState(null);

    useEffect(() => {
        if (!isLoggedIn) return;
        const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
        api.get('friends/recent', { params: { timeZone } }).then(({ data }) => {
            setCards(fitCards(data.cards, room));
            onCountChange(data.cards.length);
        }).catch(() => setCards([]));
    }, [isLoggedIn, room, onCountChange]);

    return { cards, room };
};
