import { act, fireEvent, render, screen } from '@testing-library/react';
import { LoadingButton } from './LoadingButton';
import { useBusy } from './useBusy';

const Example = ({ save }) => {
    const { busy, run } = useBusy();
    return (
        <form onSubmit={(event) => run('save', save, event)}>
            <LoadingButton type="submit" isLoading={busy !== null} loadingText="Saving...">Save</LoadingButton>
        </form>
    );
};

test('submitting twice sends once, and the button works again after an answer', async () => {
    let finish;
    const save = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    render(<Example save={save} />);
    const form = screen.getByRole('button').closest('form');

    act(() => {
        fireEvent.submit(form);
        expect(fireEvent.submit(form)).toBe(false);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();

    await act(async () => finish());
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    await act(async () => { fireEvent.submit(form); finish(); });
    expect(save).toHaveBeenCalledTimes(2);
});
