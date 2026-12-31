import { fireEvent, render, screen } from '@testing-library/react';
import { getCover } from '../utils/covers';
import { BookCover } from './BookCover';

test('a drawn cover appears when there is no picture, or none of them load', () => {
    const { rerender } = render(<BookCover title="Dune" author="Frank" />);
    expect(screen.getByText('Dune')).toBeInTheDocument();
    expect(screen.getByText('Frank')).toBeInTheDocument();

    rerender(<BookCover src="https://example.com/large.jpg" fallbackSrc="http://example.com/small.jpg" title="Dune" />);
    fireEvent.error(screen.getByRole('img', { name: 'Dune' }));
    expect(screen.getByRole('img', { name: 'Dune' })).toHaveAttribute('src', 'https://example.com/small.jpg');
    fireEvent.error(screen.getByRole('img', { name: 'Dune' }));
    expect(screen.getByText('Dune')).toBeInTheDocument();
});

test('only Google covers are asked for in a larger size', () => {
    expect(getCover('http://books.google.com/books/content?id=a&zoom=1&edge=curl&source=gbs_api', 360))
        .toBe('https://books.google.com/books/content?id=a&zoom=1&source=gbs_api&fife=w360');
    expect(getCover('https://example.com/a.jpg', 360)).toBe('https://example.com/a.jpg');
    expect(getCover(null, 360)).toBe('');
});
