import template from '../dist/app.html?raw';
import { createHandler } from './handler';
import { renderPage } from './render';

const handle = createHandler({ template, apiUrl: import.meta.env.VITE_API_URL });

export const staticPages = {
    'index.html': () => renderPage({ template, name: 'home', path: '/' }),
    'privacy.html': () => renderPage({ template, name: 'privacy', path: '/privacy' }),
    '404.html': () => renderPage({ template, name: 'missing', path: '/404', page: { title: 'Page not found' } }),
};

export default { fetch: handle };
