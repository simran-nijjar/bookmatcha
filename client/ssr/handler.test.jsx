import { act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { hydrateRoot } from 'react-dom/client';
import App from '../src/App';
import api from '../src/api/api';
import { readPageData } from '../src/utils/pageData';
import { createHandler } from './handler';

vi.mock('../src/api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

const CODE = 'k7Qm2xVt9Rab';
const template = readFileSync('index.html', 'utf8');
const card = (bookId, title, ratingCount = 1) => ({ bookId, title, author: 'Someone', imageLink: '', averageRating: ratingCount ? 4 : null, ratingCount });
const getBook = (changes = {}, book = {}) => ({
    book: { bookId: 'b1', title: 'Red Rising', authors: ['Pierce Brown'], synopsis: ['Darrow is a Red & a miner.', 'He digs.'], imageLink: 'http://books.google.com/books/content?id=b1&zoom=1&edge=curl', isbn: '9780345539793', viewability: 'PARTIAL', ...book },
    reviews: [
        { BookReviewID: 1, user_name: 'amy', picture: null, rating: '5.0', written_review: 'Loved </script><script>alert(1)</script> it', created_at: '2026-12-30T23:30:00.000Z' },
        { rating: '4.0' },
    ],
    mainBookId: 'b1', moreByAuthor: [card('b2', 'Golden Son')], similarBooks: [card('b3', 'Dune', 0)], hasSimilarPage: true, cacheSeconds: 0, ...changes,
});

let replies;
let asked;

const handle = createHandler({
    template,
    apiUrl: 'https://api.test/api/',
    fetchPage: async (url) => {
        asked.push(url.replace('https://api.test/api/pages/', ''));
        const answer = replies[asked.at(-1)] ?? { status: 404, data: { code: 'page_not_found' } };
        if (answer instanceof Error) throw answer;
        return { ok: (answer.status ?? 200) < 400, status: answer.status ?? 200, json: async () => answer.data };
    },
});
const open = async (path, options) => {
    const response = await handle(new Request(`https://bookmatcha.com/api/page?path=${encodeURIComponent(path)}`, options));
    const html = await response.text();
    const page = new DOMParser().parseFromString(html, 'text/html');
    const meta = (name) => page.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.content;
    return { response, html, page, meta, cache: response.headers.get('vercel-cdn-cache-control') };
};
const getData = (page) => JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent);

beforeEach(() => {
    asked = [];
    replies = { 'books/b1': { data: getBook() } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

test('a book page is complete without JavaScript', async () => {
    const { response, page, meta } = await open('/books/b1');
    expect(response.status).toBe(200);
    expect(page.title).toBe('Red Rising by Pierce Brown: Ratings and Reviews | bookmatcha');
    expect(page.querySelector('h1').textContent).toBe('Red Rising');
    expect(page.querySelectorAll('h1, title')).toHaveLength(2);
    expect(page.querySelector('.description').textContent).toBe('Darrow is a Red & a miner.He digs.');
    expect(page.querySelector('.book-rating').textContent).toBe('4.52 ratings, 1 review');
    expect(page.querySelector('.review-text').textContent).toBe('Loved </script><script>alert(1)</script> it');
    expect(page.querySelector('.review time').textContent).toBe('Dec 30, 2026');
    expect([...page.querySelectorAll('.book-related a')].map((link) => link.getAttribute('href'))).toEqual(['/books/b2', '/books/b1/similar', '/books/b3']);
    expect(meta('description')).toBe('Red Rising by Pierce Brown is rated 4.5 out of 5 by 2 bookmatcha readers. Darrow is a Red & a miner. He digs.');
    expect(page.querySelector('link[rel="canonical"]').href).toBe('https://bookmatcha.com/books/b1');
    expect(meta('og:image')).toBe('https://books.google.com/books/content?id=b1&zoom=1&fife=w560');
    expect([meta('og:title'), meta('twitter:title')]).toEqual([page.title, page.title]);
    expect(meta('robots')).toBeUndefined();
});

test('no text from readers or Google can add a script', async () => {
    replies['books/b1'].data = getBook({}, { title: '"><script>alert(1)</script>', authors: ['</script><script>alert(1)</script>'], synopsis: ['<img src=x onerror=alert(1)>$&$`'] });
    const { page } = await open('/books/b1');
    const scripts = [...page.querySelectorAll('script')].filter((script) => !script.type.endsWith('json'));
    expect(scripts.map((script) => script.getAttribute('src'))).toEqual(['/src/index.jsx']);
    expect(page.querySelector('[onerror]')).toBeNull();
    expect(page.querySelector('.description').textContent).toBe('<img src=x onerror=alert(1)>$&$`');
});

test('book data for Google matches the page, with a rating only when there is one', async () => {
    const data = getData((await open('/books/b1')).page);
    expect(data).toMatchObject({ '@type': 'Book', name: 'Red Rising', isbn: '9780345539793', author: [{ '@type': 'Person', name: 'Pierce Brown' }] });
    expect(data.aggregateRating).toEqual({ '@type': 'AggregateRating', ratingValue: '4.5', ratingCount: 2, reviewCount: 1, bestRating: 5, worstRating: 0.5 });

    replies['books/b1'].data = getBook({ reviews: [] }, { isbn: null, imageLink: '', authors: [] });
    const unrated = await open('/books/b1');
    expect(getData(unrated.page)).toEqual({ '@context': 'https://schema.org', '@type': 'Book', '@id': 'https://bookmatcha.com/books/b1', url: 'https://bookmatcha.com/books/b1', name: 'Red Rising' });
    expect(unrated.page.querySelector('main').textContent).toContain('No ratings yet');
    expect(unrated.meta('og:image')).toBe('https://bookmatcha.com/logo512.png');
});

test('duplicate editions point to the main one', async () => {
    replies['books/b1'].data = getBook({ mainBookId: 'b9' });
    const { page, meta } = await open('/books/b1');
    expect(page.querySelector('link[rel="canonical"]').href).toBe('https://bookmatcha.com/books/b9');
    expect(meta('og:url')).toBe('https://bookmatcha.com/books/b9');
});

test.each(['/books/missing', '/books/missing/similar', '/nothing-here'])('%s is a helpful 404', async (path) => {
    const { response, page, meta } = await open(path);
    expect(response.status).toBe(404);
    expect(page.querySelector('main a[href="/"]')).not.toBeNull();
    expect(page.querySelector('link[rel="canonical"]')).toBeNull();
    expect(meta('robots')).toBe('noindex');
});

test.each([['a failing server', { status: 503, data: {} }], ['a server without this page yet', { status: 404, data: { message: 'Not found' } }], ['a sleeping server', new Error('Timed out')]])('%s is a 503 that is never stored', async (name, answer) => {
    replies = { 'books/b1': answer, sitemap: answer };
    for (const path of ['/books/b1', '/sitemap.xml']) {
        const { response, cache } = await open(path);
        expect([response.status, response.headers.get('retry-after'), cache]).toEqual([503, '120', 'no-store']);
    }
    expect((await open('/books/b1')).html).toBe(template);
});

test('book pages are stored only as long as Google allows, and an hour at most', async () => {
    expect((await open('/books/b1')).cache).toBe('no-store');
    replies['books/b1'].data = getBook({ cacheSeconds: 60 });
    expect((await open('/books/b1')).cache).toBe('max-age=60');
    replies['books/b1'].data = getBook({ cacheSeconds: 86400 });
    expect((await open('/books/b1')).cache).toBe('max-age=3600');
});

test('a Books like page lists its books', async () => {
    replies['books/b1/similar'] = { data: { book: { ...card('b1', 'Red Rising') }, mainBookId: 'b1', books: ['Dune', 'Hyperion', 'Circe', 'Ubik'].map((title, index) => card(`s${index}`, title)) } };
    const { page, meta } = await open('/books/b1/similar');
    expect(page.title).toBe('Books like Red Rising | bookmatcha');
    expect(page.querySelector('h1').textContent).toBe('Books like Red Rising');
    expect(page.querySelectorAll('.book-grid a')).toHaveLength(4);
    expect(meta('description')).toBe('If you liked Red Rising, try Dune, Hyperion, Circe and more books rated by bookmatcha readers.');
    expect(page.querySelector('link[rel="canonical"]').href).toBe('https://bookmatcha.com/books/b1/similar');
});

test('an invite has the name in its preview, and is never stored or listed', async () => {
    replies[`invites/${CODE}`] = { data: { username: 'dan', picture: 'abc' } };
    const { response, page, meta, cache } = await open(`/invite/${CODE}`);
    expect([response.status, cache, response.headers.get('cache-control'), response.headers.get('x-robots-tag')]).toEqual([200, 'no-store', 'private, no-store', 'noindex']);
    expect(meta('robots')).toBe('noindex');
    expect([page.title, meta('og:title'), page.querySelector('h1').textContent]).toEqual(Array(3).fill('dan invited you to bookmatcha'));
    expect([meta('og:image'), meta('og:image:width'), meta('og:image:height'), meta('twitter:card')]).toEqual(['https://bookmatcha.com/invite-preview.png', '1200', '630', 'summary_large_image']);
    expect(meta('og:url')).toBe(`https://bookmatcha.com/invite/${CODE}`);
    expect(page.querySelector('link[rel="canonical"]')).toBeNull();
    expect(page.querySelector('.friend-initial img').src).toBe('https://api.test/api/readers/dan/picture?v=abc');
    expect([...page.querySelectorAll('main a')].map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
        ['Join and add dan', `/register?invite=${CODE}`], ['I have an account', `/login?invite=${CODE}`],
    ]);
    const image = readFileSync('public/invite-preview.png');
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630]);
});

test('an invite that was reset says so', async () => {
    const { response, page, meta, cache } = await open(`/invite/${CODE}`);
    expect([response.status, cache, meta('robots'), meta('og:title')]).toEqual([404, 'no-store', 'noindex', undefined]);
    expect(page.querySelector('h1').textContent).toBe('This invite link doesn’t work anymore');
});

test.each([['a sleeping server', new Error('Timed out')], ['too many guesses', { status: 429, data: {} }]])('%s still gives an invite a preview, and lets the browser load the rest', async (name, answer) => {
    replies[`invites/${CODE}`] = answer;
    const { response, page, meta, cache } = await open(`/invite/${CODE}`);
    expect([response.status, cache, meta('robots')]).toEqual([200, 'no-store', 'noindex']);
    expect([meta('og:title'), meta('og:image')]).toEqual(['You’re invited to bookmatcha', 'https://bookmatcha.com/invite-preview.png']);
    expect([page.querySelector('#root').innerHTML, page.querySelector('#page-data')]).toEqual(['', null]);
    expect(console.error.mock.calls.flat().join(' ')).not.toContain(CODE);
});

test('the sitemap lists the home page, books and Books like pages', async () => {
    replies.sitemap = { data: { books: [{ bookId: 'b1', lastModified: '2026-12-30T12:00:00.000Z', hasSimilarPage: true }, { bookId: 'b2', lastModified: null, hasSimilarPage: false }] } };
    const { response, html } = await open('/sitemap.xml');
    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    const map = new DOMParser().parseFromString(html, 'application/xml');
    expect([...map.querySelectorAll('loc')].map((loc) => loc.textContent)).toEqual(['', 'books/b1', 'books/b1/similar', 'books/b2'].map((path) => `https://bookmatcha.com/${path}`));
    expect([...map.querySelectorAll('lastmod')].map((date) => date.textContent)).toEqual(['2026-12-30T12:00:00.000Z']);
});

test('only reading is allowed, and strange addresses do not break anything', async () => {
    expect((await open('/books/b1', { method: 'POST' })).response.status).toBe(405);
    expect((await open('/books/%E0%A4%A')).response.status).toBe(404);
    expect((await open('//evil.com/')).response.status).toBe(404);
    await open('/books/a?b');
    expect(asked.at(-1)).toBe('books/a%3Fb');
});

test.each(['/books/b1', '/books/missing', `/invite/${'a'.repeat(12)}`, `/invite/${'b'.repeat(12)}`])('React takes over %s without changing it', async (path) => {
    replies[`invites/${'a'.repeat(12)}`] = { data: { username: 'dan', picture: null } };
    const { page } = await open(path);
    window.scrollTo = vi.fn();
    window.history.pushState({}, '', path);
    document.head.innerHTML = page.head.innerHTML;
    document.body.innerHTML = page.body.innerHTML;
    const before = document.querySelector('h1');
    api.get.mockResolvedValue({ data: null });
    const root = await act(async () => hydrateRoot(document.getElementById('root'), <App pageData={readPageData()} />));
    expect(console.error).not.toHaveBeenCalled();
    expect(document.querySelector('h1')).toBe(before);
    expect(document.title).toBe(page.title);
    expect(api.get.mock.calls.map(([url]) => url)).toEqual(['users/userid']);
    await act(async () => root.unmount());
});

test('every page that needs JavaScript is hidden from search engines, and Vercel knows all of them', () => {
    expect(new DOMParser().parseFromString(template, 'text/html').querySelector('meta[name="robots"]').content).toBe('noindex');
    const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
    const sources = rewrites.filter(({ destination }) => destination.endsWith('.html')).map(({ source }) => new RegExp(`^${source.replace(/:\w+\(([^)]*)\)/, '($1)').replace(/:\w+/g, '[^/]+')}$`));
    const routes = [...readFileSync('src/App.jsx', 'utf8').matchAll(/<Route path="([^"]+)"/g)].map(([, path]) => path)
        .filter((path) => path !== '*' && path !== '/' && !path.startsWith('/books/') && !path.startsWith('/invite/'));
    expect(routes.length).toBeGreaterThan(12);
    for (const route of routes) {
        const full = route.replace(/\/hidden\?/, '/hidden').replace(/:\w+\??/g, 'x');
        const short = route.replace(/\/:?\w+\?/, '').replace(/:\w+/g, 'x');
        for (const path of [full, short]) expect(sources.some((source) => source.test(path)), path).toBe(true);
    }
});

test('crawlers ask for a page without extra Google searches, and it is not kept for readers', async () => {
    replies['books/b1'] = { data: getBook({ cacheSeconds: 600 }) };
    replies['books/b1?crawler=1'] = replies['books/b1'];
    const crawler = await open('/books/b1', { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } });
    const reader = await open('/books/b1', { headers: { 'User-Agent': 'Mozilla/5.0 Safari/605' } });
    expect(asked).toEqual(['books/b1?crawler=1', 'books/b1']);
    expect([crawler.response.status, crawler.cache, reader.cache]).toEqual([200, 'no-store', 'max-age=600']);
});
