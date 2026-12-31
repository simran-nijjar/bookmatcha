import { useState } from 'react';
import { useEarlyFailure } from './useEarlyFailure';

const STYLES = [
    { background: '#1F3A4D', ink: '#F2F5F0', accent: '#7FB2C4', art: 'waves', face: 'serif' },
    { background: '#E8B94A', ink: '#2A2413', accent: '#C2532D', art: 'orbit', face: 'sans' },
    { background: '#5B2E3A', ink: '#F7E9E1', accent: '#D98F7A', art: 'arch', face: 'serif' },
    { background: '#DDE5D3', ink: '#24402F', accent: '#5F8A5A', art: 'leaf', face: 'serif' },
    { background: '#17182B', ink: '#F3E9C8', accent: '#E3B23C', art: 'moon', face: 'serif' },
    { background: '#D9532C', ink: '#FFF6EA', accent: '#7A2411', art: 'bolt', face: 'sans' },
    { background: '#E6E8EA', ink: '#1D2430', accent: '#3F6FB5', art: 'grid', face: 'sans' },
    { background: '#0F5C56', ink: '#EAF6F1', accent: '#6CC0AE', art: 'waves', face: 'sans' },
    { background: '#F0D9C8', ink: '#4A2A1C', accent: '#B4512E', art: 'hills', face: 'serif' },
    { background: '#2E3F8F', ink: '#F0F1FB', accent: '#8FA0EE', art: 'arch', face: 'sans' },
    { background: '#C9D8E6', ink: '#1B2C42', accent: '#FFFFFF', art: 'moon', face: 'serif' },
    { background: '#2F5D3A', ink: '#EFF6E6', accent: '#9CC56B', art: 'leaf', face: 'serif' },
    { background: '#12343B', ink: '#F1F6EE', accent: '#E0A458', art: 'moon', face: 'serif' },
    { background: '#F2C6A0', ink: '#3B2114', accent: '#D0572F', art: 'hills', face: 'sans' },
    { background: '#3F4A2B', ink: '#F4F2DC', accent: '#B7C266', art: 'leaf', face: 'serif' },
    { background: '#D8E3EE', ink: '#17263B', accent: '#2E6DA4', art: 'grid', face: 'sans' },
    { background: '#1B2A5B', ink: '#EEF1FA', accent: '#F08A5D', art: 'waves', face: 'serif' },
    { background: '#A8462B', ink: '#FFF3E6', accent: '#F0B27A', art: 'orbit', face: 'serif' },
    { background: '#ECE3F1', ink: '#33204A', accent: '#7D55A8', art: 'bolt', face: 'sans' },
    { background: '#F3DD8B', ink: '#3A2C08', accent: '#3E7C6B', art: 'arch', face: 'sans' },
    { background: '#143227', ink: '#E9F3E8', accent: '#4E9A74', art: 'hills', face: 'serif' },
    { background: '#7A2E47', ink: '#FBEAEF', accent: '#F2A7B5', art: 'waves', face: 'serif' },
];

const ART = {
    waves: ({ accent }) => (
        <g stroke={accent} strokeWidth="5"><path d="M-10 160q26-18 52 0t52 0 52 0 52 0 52 0" /><path d="M-10 182q26-18 52 0t52 0 52 0 52 0 52 0" /><path d="M-10 204q26-18 52 0t52 0 52 0 52 0 52 0" /><path d="M-10 226q26-18 52 0t52 0 52 0 52 0 52 0" /></g>
    ),
    orbit: ({ ink, accent }) => (
        <g><circle cx="100" cy="190" r="34" fill={accent} /><ellipse cx="100" cy="190" rx="78" ry="22" stroke={ink} strokeWidth="3" transform="rotate(-18 100 190)" /><circle cx="172" cy="160" r="7" fill={ink} /></g>
    ),
    arch: ({ background, accent }) => (
        <g><path d="M52 262V188a48 48 0 0 1 96 0v74z" fill={accent} /><path d="M74 262v-70a26 26 0 0 1 52 0v70z" fill={background} /></g>
    ),
    leaf: ({ accent }) => (
        <g fill={accent}><path d="M98 262V140" stroke={accent} strokeWidth="4" /><path d="M98 180c0-30 22-44 50-46 0 30-20 46-50 46z" /><path d="M98 206c0-28-22-42-50-44 0 30 20 44 50 44z" /><path d="M98 240c0-28 22-42 50-44 0 30-20 44-50 44z" /></g>
    ),
    moon: ({ background, accent }) => (
        <g><circle cx="100" cy="194" r="52" fill={accent} /><circle cx="122" cy="180" r="44" fill={background} /></g>
    ),
    bolt: ({ accent }) => (
        <path d="M116 112L66 190h32l-13 58 54-82h-34z" fill={accent} />
    ),
    grid: ({ ink, accent }) => (
        <g fill={accent}><path d="M20 140h36v36H20zM64 140h36v36H64zM108 184h36v36h-36zM20 228h36v30H20zM152 140h30v36h-30zM64 184h36v36H64z" /><circle cx="167" cy="202" r="15" fill={ink} /></g>
    ),
    hills: ({ accent }) => (
        <g><circle cx="144" cy="158" r="20" fill={accent} /><path d="M0 214q56-50 112-12t88-10v66H0z" fill={accent} opacity="0.55" /><path d="M0 240q50-34 104-8t96-14v44H0z" fill={accent} /></g>
    ),
};

const getStyleIndex = (text) => [...text].reduce((hash, character) => (hash * 31 + character.codePointAt(0)) >>> 0, 7) % STYLES.length;

const DrawnCover = ({ title, author }) => {
    const style = STYLES[getStyleIndex(title)];
    return (
        <div className="cover cover-art" aria-hidden="true" style={{ background: style.background, color: style.ink }}>
            <svg viewBox="0 0 200 300" fill="none">{ART[style.art](style)}</svg>
            <div className={`cover-title ${title.length > 36 ? 'cover-title-long' : ''}`} style={{ fontFamily: `var(--${style.face})` }}>{title}</div>
            {author && <div className="cover-author">{author}</div>}
        </div>
    );
};

const PlainCover = ({ title, author, alt }) => (
    <div className="cover cover-art cover-plain" role="img" aria-label={alt}>
        <div className="cover-title">{title}</div>
        <div className="cover-author">{author}</div>
    </div>
);

export const BookCover = ({ src, fallbackSrc, title, author, alt = title, isPlain = false, ...imageProps }) => {
    const [failed, setFailed] = useState([]);
    const source = [src, fallbackSrc].find((link) => link && !failed.includes(link));
    const markFailed = () => setFailed([...failed, source]);
    const image = useEarlyFailure(markFailed);

    if (!source && isPlain) {
        return <PlainCover title={title} author={author} alt={alt} />;
    }

    if (!source) {
        return <DrawnCover title={title || 'No title'} author={author} />;
    }

    return (
        <img
            ref={image}
            src={source.replace(/^http:/, 'https:')}
            alt={alt}
            className="cover"
            loading="lazy"
            onError={markFailed}
            {...imageProps}
        />
    );
};
