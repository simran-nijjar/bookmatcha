import { useEffect } from 'react';

export const usePageTitle = (title, { isWhole = false } = {}) => {
    useEffect(() => {
        if (title === null) return;
        document.title = isWhole ? title : title ? `${title} | bookmatcha` : 'bookmatcha';
    }, [title, isWhole]);
};
