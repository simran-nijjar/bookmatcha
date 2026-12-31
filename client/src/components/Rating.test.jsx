import { render, screen } from '@testing-library/react';
import { Rating } from './Rating';

test('ratings are rounded and read out in full', () => {
    const { rerender } = render(<Rating rating="4.6667" count={1} />);
    expect(screen.getByRole('img', { name: '4.7 out of 5, 1 rating' })).toHaveTextContent('4.7(1)');

    rerender(<Rating rating="5.0" note="your rating" />);
    expect(screen.getByRole('img', { name: '5 out of 5, your rating' })).toBeInTheDocument();
});
