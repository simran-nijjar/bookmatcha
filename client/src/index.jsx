import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { readPageData, wasLoggedIn } from './utils/pageData';

const container = document.getElementById('root');
const looksDifferentLoggedIn = /^\/(invite\/.+)?$/.test(window.location.pathname);
const pageData = looksDifferentLoggedIn && wasLoggedIn() ? null : readPageData();
const app = <React.StrictMode><App pageData={pageData} /></React.StrictMode>;

if (pageData?.path === window.location.pathname) {
  hydrateRoot(container, app);
} else {
  createRoot(container).render(app);
}
