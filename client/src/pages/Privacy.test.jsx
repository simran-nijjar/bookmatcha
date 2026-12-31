import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { renderPage } from '../../ssr/render';
import { Footer } from '../components/Footer';
import { Privacy } from './Privacy';
import { Register } from './Register';

vi.mock('../api/api', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }));

test('the privacy policy is complete without JavaScript and open to search engines', () => {
    const html = renderPage({ template: readFileSync('index.html', 'utf8'), name: 'privacy', path: '/privacy' });
    const page = new DOMParser().parseFromString(html, 'text/html');
    expect(page.title).toBe('Privacy policy | bookmatcha');
    expect(page.querySelector('h1').textContent).toBe('Privacy policy');
    expect(page.querySelector('link[rel="canonical"]').href).toBe('https://bookmatcha.com/privacy');
    expect(page.querySelector('meta[name="robots"]')).toBeNull();
});

test('the footer links to the privacy policy and shows this year', () => {
    render(<MemoryRouter><Footer /></MemoryRouter>);
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`© ${new Date().getFullYear()} bookmatcha`);
    expect(screen.getByRole('navigation', { name: 'Footer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', 'mailto:hello@bookmatcha.com');
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
});

test('the policy says who to contact, and signing up links to it with the minimum age', () => {
    render(<MemoryRouter><Privacy /></MemoryRouter>);
    expect(screen.getAllByRole('link', { name: 'privacy@bookmatcha.com' })[0]).toHaveAttribute('href', 'mailto:privacy@bookmatcha.com');
    expect(screen.getByText(/^You must be 14 or older/)).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter initialEntries={['/register']}><Register /></MemoryRouter>);
    expect(screen.getByText(/you’re 14 or older/)).toContainElement(screen.getByRole('link', { name: 'privacy policy' }));
});

test('a page built last year shows the new year without a hydration error', async () => {
    const page = <MemoryRouter><Footer /></MemoryRouter>;
    const root = document.createElement('div');
    root.innerHTML = renderToString(page).replace(String(new Date().getFullYear()), '1999');
    const onRecoverableError = vi.fn();
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => { hydrateRoot(root, page, { onRecoverableError }); });
    expect(root.textContent).toContain(`© ${new Date().getFullYear()} bookmatcha`);
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(logError).not.toHaveBeenCalled();
    logError.mockRestore();
});
