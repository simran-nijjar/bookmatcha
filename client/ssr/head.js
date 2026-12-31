import { getAverage, getBookDescription, getBookTitle, getSimilarDescription, getSimilarTitle, HOME_DESCRIPTION, HOME_TITLE, PRIVACY_DESCRIPTION, PRIVACY_TITLE, SITE_URL } from '../src/utils/pageInfo.js';
import { getCover } from '../src/utils/covers.js';

const INVITE_IMAGE = `${SITE_URL}/invite-preview.png`;
const LOGO = `${SITE_URL}/logo512.png`;

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (character) => ESCAPES[character]);

export const toJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

const getSecureCover = (link, width) => getCover(link, width).replace(/^http:/, 'https:');

const getBookData = ({ book, reviews }, url) => {
    const { average, ratingCount, reviewCount } = getAverage(reviews);
    return {
        '@context': 'https://schema.org',
        '@type': 'Book',
        '@id': url,
        url,
        name: book.title,
        author: book.authors.length > 0 ? book.authors.map((name) => ({ '@type': 'Person', name })) : undefined,
        isbn: book.isbn ?? undefined,
        image: book.imageLink ? getSecureCover(book.imageLink, 560) : undefined,
        aggregateRating: average === null ? undefined : {
            '@type': 'AggregateRating',
            ratingValue: average.toFixed(1),
            ratingCount,
            reviewCount: reviewCount || undefined,
            bestRating: 5,
            worstRating: 0.5,
        },
    };
};

const getInvite = (title, path) => ({
    title,
    description: 'Join to see each other’s shelves and find your next book.',
    path,
    type: 'website',
    image: INVITE_IMAGE,
    imageAlt: 'You’re invited to bookmatcha',
    imageSize: [1200, 630],
    isPrivate: true,
});

const PAGES = {
    invite: ({ username }, path) => getInvite(`${username} invited you to bookmatcha`, path),
    unnamedInvite: (page, path) => getInvite('You’re invited to bookmatcha', path),
    home: () => ({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: '/', type: 'website' }),
    privacy: () => ({ title: `${PRIVACY_TITLE} | bookmatcha`, description: PRIVACY_DESCRIPTION, path: '/privacy', type: 'website' }),
    book: (page) => {
        const path = `/books/${page.mainBookId}`;
        return {
            title: `${getBookTitle(page.book)} | bookmatcha`,
            description: getBookDescription(page),
            path,
            type: 'book',
            image: page.book.imageLink && getSecureCover(page.book.imageLink, 560),
            imageAlt: `Cover of ${page.book.title}`,
            data: getBookData(page, `${SITE_URL}${path}`),
        };
    },
    similar: (page) => ({
        title: `${getSimilarTitle(page.book)} | bookmatcha`,
        description: getSimilarDescription(page),
        path: `/books/${page.mainBookId}/similar`,
        type: 'website',
        image: page.book.imageLink && getSecureCover(page.book.imageLink, 560),
        imageAlt: `Cover of ${page.book.title}`,
    }),
};

const getMissingHead = (title) => [`<title>${escapeHtml(title)} | bookmatcha</title>`, '<meta name="robots" content="noindex" data-page>'].join('\n    ');

export const getHead = (name, page, currentPath) => {
    if (name === 'missing') return getMissingHead(page.title);

    const { title, description, path, type, image, imageAlt, imageSize, isPrivate, data } = PAGES[name](page, currentPath);
    const url = `${SITE_URL}${path}`;
    const tags = [
        isPrivate && ['name', 'robots', 'noindex'],
        ['name', 'description', description],
        ['property', 'og:site_name', 'bookmatcha'],
        ['property', 'og:type', type],
        ['property', 'og:title', title],
        ['property', 'og:description', description],
        ['property', 'og:url', url],
        ['property', 'og:image', image || LOGO],
        ...(imageSize ? [['property', 'og:image:width', imageSize[0]], ['property', 'og:image:height', imageSize[1]]] : []),
        ['property', 'og:image:alt', image ? imageAlt : 'bookmatcha logo'],
        data?.isbn && ['property', 'book:isbn', data.isbn],
        ['name', 'twitter:card', imageSize ? 'summary_large_image' : 'summary'],
        ['name', 'twitter:title', title],
        ['name', 'twitter:description', description],
        ['name', 'twitter:image', image || LOGO],
    ].filter(Boolean);

    return [
        `<title>${escapeHtml(title)}</title>`,
        !isPrivate && `<link rel="canonical" href="${escapeHtml(url)}" data-page>`,
        ...tags.map(([key, tagName, content]) => `<meta ${key}="${tagName}" content="${escapeHtml(content)}" data-page>`),
        data && `<script type="application/ld+json" data-page>${toJson(data)}</script>`,
    ].filter(Boolean).join('\n    ');
};
