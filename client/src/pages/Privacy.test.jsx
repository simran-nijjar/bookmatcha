import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router';
import { renderPage } from '../../ssr/render';
import { BookCredits } from '../components/BookCredits';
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

test.each(['/', '/register', '/books/b1'])('%s links to the privacy policy', (path) => {
    render(<MemoryRouter initialEntries={[path]}><BookCredits /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy');
});

test('the policy says who to contact, and signing up links to it with the minimum age', () => {
    render(<MemoryRouter><Privacy /></MemoryRouter>);
    expect(screen.getAllByRole('link', { name: 'privacy@bookmatcha.com' })[0]).toHaveAttribute('href', 'mailto:privacy@bookmatcha.com');
    expect(screen.getByText(/^You must be 14 or older/)).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter initialEntries={['/register']}><Register /></MemoryRouter>);
    expect(screen.getByText(/you’re 14 or older/)).toContainElement(screen.getByRole('link', { name: 'privacy policy' }));
});
