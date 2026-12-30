import { useState } from 'react';

export const BookCover = ({ src, title, alt = title, className = '', style }) => {
    const [failedSrc, setFailedSrc] = useState(null);

    if (src && src !== failedSrc) {
        return (
            <img
                src={src}
                alt={alt}
                className={className}
                style={style}
                onError={() => setFailedSrc(src)}
            />
        );
    }

    return (
        <div className={`book-cover-placeholder ${className}`} style={style} aria-hidden="true">
            <span>{title || 'No cover'}</span>
        </div>
    );
};
