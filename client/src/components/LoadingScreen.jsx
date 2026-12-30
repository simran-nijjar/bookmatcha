import { useEffect, useState } from 'react';

const SLOW_AFTER_MS = 3000;

export const LoadingScreen = () => {
    const [isSlow, setIsSlow] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="loading-container" role="status">
            <div className="loading-spinner" />
            <p className="empty-message">
                {isSlow ? 'Waking up bookmatcha. This can take about a minute.' : 'Loading...'}
            </p>
        </div>
    );
};
