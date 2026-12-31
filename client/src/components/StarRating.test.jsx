import { fireEvent, render, screen } from '@testing-library/react';
import { StarRating } from './StarRating';

const star = (name) => screen.getByRole('button', { name });

test('clicking the left half of a star gives half a star', () => {
    const onRate = vi.fn();
    render(<StarRating rating={0} onRate={onRate} />);
    vi.spyOn(star('4 stars'), 'getBoundingClientRect').mockReturnValue({ left: 100, width: 40 });
    fireEvent.click(star('4 stars'), { detail: 1, clientX: 110 });
    fireEvent.click(star('4 stars'), { detail: 1, clientX: 130 });
    expect(onRate.mock.calls).toEqual([[3.5], [4]]);
});

test('the keyboard gives whole stars, and half a star less when pressed again', () => {
    const onRate = vi.fn();
    const { rerender } = render(<StarRating rating={0} onRate={onRate} />);
    fireEvent.click(star('1 star'));
    rerender(<StarRating rating={4} onRate={onRate} />);
    expect(star('4 stars')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(star('4 stars'));
    rerender(<StarRating rating={3.5} onRate={onRate} />);
    expect(star('4 stars')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(star('4 stars'));
    expect(onRate.mock.calls).toEqual([[1], [3.5], [4]]);
});
