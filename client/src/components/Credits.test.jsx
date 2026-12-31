import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { BookCredits } from './BookCredits';
import { GoogleBooksLink } from './GoogleBooksLink';
import { getVolumeCover } from '../utils/covers';

test.each([['/home', true], ['/search', true], ['/books/b1', true], ['/shelf/read', true], ['/login', false], ['/', false], ['/account', false]])('credits on %s: %s', (path, isShown) => {
    render(<BookCredits />, { wrapper: ({ children }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter> });
    expect(screen.queryAllByRole('link', { name: 'Powered by Google' })).toHaveLength(isShown ? 1 : 0);
});

test('books link to Google, with its preview button only when there is a preview', () => {
    const { rerender } = render(<GoogleBooksLink bookId="b1" title="Dune" viewability="PARTIAL" />);
    expect(screen.getByRole('link', { name: 'Google Preview of Dune' })).toHaveAttribute('href', 'https://books.google.com/books?id=b1&printsec=frontcover');
    rerender(<GoogleBooksLink bookId="b1" title="Dune" viewability="NO_PAGES" />);
    expect(screen.getByRole('link', { name: 'View on Google Books' })).toHaveAttribute('href', 'https://books.google.com/books?id=b1');
    rerender(<GoogleBooksLink bookId="OL2W" title="Dune" viewability={null} />);
    expect(screen.getByRole('link', { name: 'View on Open Library' })).toHaveAttribute('href', 'https://openlibrary.org/works/OL2W');
});

test('Open Library is only used for covers Google does not have', () => {
    const industryIdentifiers = [{ type: 'ISBN_10', identifier: '044117271X' }];
    expect(getVolumeCover({ industryIdentifiers, imageLinks: { thumbnail: 'http://img/a' } })).toBe('http://img/a');
    expect(getVolumeCover({ industryIdentifiers })).toBe('https://covers.openlibrary.org/b/isbn/044117271X-L.jpg?default=false');
    expect(getVolumeCover({ industryIdentifiers: [{ type: 'ISBN_13', identifier: '../x' }] })).toBe('');
    expect(getVolumeCover()).toBe('');
});
