import { useEffect, useRef } from 'react';

export const useEarlyFailure = (onFail) => {
    const image = useRef(null);
    const report = useRef(onFail);

    useEffect(() => {
        const { complete, naturalWidth, currentSrc } = image.current ?? {};
        if (complete && naturalWidth === 0 && currentSrc) report.current();
    }, []);

    return image;
};
