import { act, fireEvent, render, screen } from '@testing-library/react';
import StarRating from './StarRating';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const change = (value) => fireEvent.change(screen.getByRole('slider', { name: 'Your rating' }), { target: { value } });

test('several quick changes save once, with the last rating', async () => {
    const setRating = vi.fn();
    render(<StarRating rating={0} setRating={setRating} />);
    change('3');
    change('3.5');
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', '3.5 out of 5 stars');
    expect(setRating).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(setRating.mock.calls).toEqual([[3.5]]);
});

test('Enter saves straight away, and only once', async () => {
    const setRating = vi.fn();
    render(<StarRating rating={2} setRating={setRating} />);
    change('4');
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Enter' });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(setRating.mock.calls).toEqual([[4]]);
});

test('read-only ratings are described but cannot be changed', () => {
    render(<StarRating rating="4.5" readOnly />);
    expect(screen.getByRole('img', { name: '4.5 out of 5 stars' })).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
});
