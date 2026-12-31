import { useSyncExternalStore } from 'react';
import { formatTime } from '../utils/format';

const subscribe = () => () => {};

export const ReviewDate = ({ time }) => {
    const isInBrowser = useSyncExternalStore(subscribe, () => true, () => false);
    return <time dateTime={time}>{isInBrowser ? formatTime(time) : formatTime(time, 'en-US', 'UTC')}</time>;
};
