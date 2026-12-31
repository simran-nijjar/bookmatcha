import { useState } from 'react';
import { useEarlyFailure } from './useEarlyFailure';

export const ProfilePicture = ({ src, name }) => {
    const [failedSrc, setFailedSrc] = useState('');
    const markFailed = () => setFailedSrc(src);
    const image = useEarlyFailure(markFailed);

    return src && src !== failedSrc
        ? <img ref={image} className="profile-picture" src={src} alt="" loading="lazy" onError={markFailed} />
        : [...(name || '?')][0];
};
