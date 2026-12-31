import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { AppContent } from '../src/App';
import { getHead, toJson } from './head';

const TITLE = /<title>.*?<\/title>/s;
const ROBOTS = /\s*<meta name="robots"[^>]*>/;
const NOSCRIPT = /\s*<noscript>.*?<\/noscript>/s;
const ROOT = '<div id="root"></div>';

export const renderShell = ({ template, name, path }) => template.replace(ROBOTS, '').replace(TITLE, () => getHead(name, {}, path));

export const renderPage = ({ template, name, path, page = {} }) => {
    const pageData = { path, page };
    const body = renderToString(
        <StrictMode>
            <StaticRouter location={path}><AppContent pageData={pageData} /></StaticRouter>
        </StrictMode>
    );

    return template
        .replace(ROBOTS, '')
        .replace(NOSCRIPT, '')
        .replace(TITLE, () => getHead(name, page, path))
        .replace(ROOT, () => `<div id="root">${body}</div>\n    <script type="application/json" id="page-data">${toJson(pageData)}</script>`);
};
