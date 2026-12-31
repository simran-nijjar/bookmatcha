import { useState } from 'react';

export const ProfilePicture = ({ src, name }) => {
    const [failedSrc, setFailedSrc] = useState('');

    return src && src !== failedSrc
        ? <img className="profile-picture" src={src} alt="" loading="lazy" onError={() => setFailedSrc(src)} />
        : [...(name || '?')][0];
};
