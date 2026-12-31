import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { FEATURED_BOOKS } from '../constants/featuredBooks';
import { LandingPage } from './LandingPage';

test('featured books are linked, described covers, with a plain tile when one fails', () => {
    render(<MemoryRouter><LandingPage /></MemoryRouter>);

    for (const { id, title, author } of FEATURED_BOOKS) {
        const name = `${title} by ${author}`;
        expect(screen.getByRole('link', { name })).toHaveAttribute('href', `/books/${id}`);
        expect(screen.getByRole('img', { name })).toHaveAttribute('width', '200');
        expect(screen.getByRole('img', { name }).src).toContain(`id=${id}`);
    }

    const [{ title, author }] = FEATURED_BOOKS;
    const name = `${title} by ${author}`;
    fireEvent.error(screen.getByRole('img', { name }));
    fireEvent.error(screen.getByRole('img', { name }));
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(author)).toBeInTheDocument();
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
});
