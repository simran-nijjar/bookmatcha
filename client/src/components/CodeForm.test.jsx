import { act, fireEvent, render, screen } from '@testing-library/react';
import { CodeForm } from './CodeForm';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const open = (props) => render(
    <CodeForm email="a***@example.com" resendIn={60} submitLabel="Verify" onSubmit={vi.fn()} onResend={vi.fn()} onCancel={vi.fn()} {...props} />
);

test('a pasted code is cleaned up, and errors from the server are shown', async () => {
    const onSubmit = vi.fn().mockRejectedValue({ response: { data: { message: 'That code is not correct.' } } });
    open({ onSubmit });

    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '012 345' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Verify' })));
    expect(onSubmit).toHaveBeenCalledWith('012345');
    expect(screen.getByText('That code is not correct.')).toBeInTheDocument();
});

test('a new code can be requested after 60 seconds, then the wait starts again', async () => {
    const onResend = vi.fn().mockResolvedValue(60);
    open({ onResend });

    await act(() => vi.advanceTimersByTimeAsync(59000));
    expect(screen.getByRole('button', { name: 'Resend code in 1s' })).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Resend code' })));

    expect(onResend).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Resend code in 60s' })).toBeDisabled();
});
