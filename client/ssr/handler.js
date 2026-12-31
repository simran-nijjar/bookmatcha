import { INVITE_GONE_TITLE } from '../src/utils/invites.js';
import { SITE_URL } from '../src/utils/pageInfo.js';
import { escapeHtml } from './head.js';
import { renderPage, renderShell } from './render.jsx';

const BOOK_PATH = /^\/books\/([^/]+)(\/similar)?$/;
const INVITE_PATH = /^\/invite\/([^/]+)$/;
const CRAWLER = /bot|crawl|spider|slurp|google|preview|facebookexternalhit|embed|validator/i;
const VISITOR_WAIT_MS = 8000;
const INVITE_WAIT_MS = 5000;
const CRAWLER_WAIT_MS = 75000;
const MISSING_CACHE_SECONDS = 600;
const SIMILAR_CACHE_SECONDS = 3600;
const SITEMAP_CACHE_SECONDS = 3600;
const WEEK = 7 * 24 * 60 * 60;
const MAX_CACHE_SECONDS = 3600;
const MISSING = {
    book: { isMissing: true, title: 'We couldn’t find that book' },
    similar: { isMissing: true, title: 'No similar books yet' },
    invite: { isMissing: true, title: INVITE_GONE_TITLE },
};

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };

const reply = (body, { status = 200, type = 'text/html', cache = 0, stale = 0, headers = {} } = {}) => new Response(body, {
    status,
    headers: {
        'Content-Type': `${type}; charset=utf-8`,
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'Vercel-CDN-Cache-Control': cache > 0 ? `max-age=${cache}${stale > 0 ? `, stale-while-revalidate=${stale}, stale-if-error=${stale}` : ''}` : 'no-store',
        ...headers,
    },
});

const getPath = (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/api/page') return searchParams.get('path') ?? '/';
    try {
        return decodeURIComponent(pathname);
    } catch {
        return pathname;
    }
};

const getSitemap = ({ books }) => {
    const toEntry = (path, lastModified) => {
        const date = lastModified ? `<lastmod>${new Date(lastModified).toISOString()}</lastmod>` : '';
        return `  <url><loc>${escapeHtml(SITE_URL + path)}</loc>${date}</url>`;
    };
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        toEntry('/'),
        ...books.flatMap(({ bookId, lastModified, hasSimilarPage }) => [
            toEntry(`/books/${bookId}`, lastModified),
            hasSimilarPage && toEntry(`/books/${bookId}/similar`),
        ]).filter(Boolean),
        '</urlset>',
        '',
    ].join('\n');
};

const isCrawler = (request) => CRAWLER.test(request.headers.get('user-agent') ?? '');

export const createHandler = ({ template, apiUrl, fetchPage = fetch }) => {
    const load = async (path, request, maxWait = CRAWLER_WAIT_MS) => {
        const wait = isCrawler(request) ? CRAWLER_WAIT_MS : VISITOR_WAIT_MS;
        const response = await fetchPage(`${apiUrl.replace(/\/?$/, '/')}pages/${path}`, { signal: AbortSignal.timeout(Math.min(wait, maxWait)) });
        const data = await response.json();
        if (response.ok) return data;
        if (response.status === 404 && data.code === 'page_not_found') return null;
        throw new Error(`The server replied with ${response.status}`);
    };

    const getBookReply = async (path, [, id, isSimilar], request) => {
        const name = isSimilar ? 'similar' : 'book';
        const page = await load(`books/${encodeURIComponent(id)}${isSimilar ?? (isCrawler(request) ? '?crawler=1' : '')}`, request);
        if (!page) {
            return reply(renderPage({ template, name: 'missing', path, page: MISSING[name] }), { status: 404, cache: MISSING_CACHE_SECONDS });
        }
        const { cacheSeconds, ...shown } = page;
        const cache = isSimilar ? { cache: SIMILAR_CACHE_SECONDS, stale: WEEK } : { cache: isCrawler(request) ? 0 : Math.min(cacheSeconds, MAX_CACHE_SECONDS) };
        return reply(renderPage({ template, name, path, page: shown }), cache);
    };

    const getInviteReply = async (path, code, request) => {
        try {
            const page = await load(`invites/${encodeURIComponent(code)}`, request, INVITE_WAIT_MS);
            return page
                ? reply(renderPage({ template, name: 'invite', path, page }), { headers: PRIVATE_HEADERS })
                : reply(renderPage({ template, name: 'missing', path, page: MISSING.invite }), { status: 404, headers: PRIVATE_HEADERS });
        } catch (error) {
            console.error('Invite failed:', error.message);
            return reply(renderShell({ template, name: 'unnamedInvite', path }), { headers: PRIVATE_HEADERS });
        }
    };

    return async (request) => {
        if (!['GET', 'HEAD'].includes(request.method)) {
            return reply('Method not allowed', { status: 405, type: 'text/plain', headers: { Allow: 'GET, HEAD' } });
        }

        const path = getPath(request.url);
        const book = path.match(BOOK_PATH);
        const invite = path.match(INVITE_PATH);

        try {
            if (path === '/sitemap.xml') {
                return reply(getSitemap(await load('sitemap', request)), { type: 'application/xml', cache: SITEMAP_CACHE_SECONDS, stale: WEEK });
            }
            if (invite) return await getInviteReply(path, invite[1], request);
            if (book) return await getBookReply(path, book, request);
            return reply(renderPage({ template, name: 'missing', path, page: { title: 'Page not found' } }), { status: 404, cache: MISSING_CACHE_SECONDS });
        } catch (error) {
            console.error('Page failed:', path.slice(0, 200), error.message);
            const headers = { 'Retry-After': '120' };
            return path === '/sitemap.xml'
                ? reply('Please try again later.', { status: 503, type: 'text/plain', headers })
                : reply(template, { status: 503, headers });
        }
    };
};
