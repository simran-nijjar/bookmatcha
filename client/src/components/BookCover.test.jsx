import { fireEvent, render, screen } from '@testing-library/react';
import { BookCover } from './BookCover';

test('shows the title when there is no cover or it fails to load', () => {
    const { rerender } = render(<BookCover title="Dune" />);
    expect(screen.getByText('Dune')).toBeInTheDocument();

    rerender(<BookCover src="https://example.com/dune.jpg" title="Dune" />);
    fireEvent.error(screen.getByRole('img', { name: 'Dune' }));
    expect(screen.getByText('Dune')).toBeInTheDocument();
});
