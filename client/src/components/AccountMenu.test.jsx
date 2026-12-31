import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AccountMenu } from './AccountMenu';

const mockDevice = (canHover) => vi.stubGlobal('matchMedia', vi.fn((query) => ({ matches: canHover && query === '(hover: hover) and (pointer: fine)' })));

const open = (props) => {
    const { container } = render(
        <MemoryRouter initialEntries={['/home']}>
            <AccountMenu name="Simran" onLogout={vi.fn()} {...props} />
            <button type="button">Outside</button>
        </MemoryRouter>
    );
    return { button: screen.getByRole('button', { name: 'Account menu' }), area: container.querySelector('.account-menu') };
};

const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

const expectOpen = (isOpen) => {
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveAttribute('aria-expanded', String(isOpen));
    expect(screen.queryAllByRole('link', { name: 'Account settings' })).toHaveLength(isOpen ? 1 : 0);
};

beforeEach(() => {
    vi.useFakeTimers();
    mockDevice(true);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

test('a click opens and closes the menu', () => {
    const { button } = open();
    expectOpen(false);
    expect(document.getElementById(button.getAttribute('aria-controls'))).toBeInTheDocument();
    fireEvent.click(button);
    expectOpen(true);
    fireEvent.click(button);
    expectOpen(false);
});

test('hover opens it, and it closes 200ms after the pointer leaves', async () => {
    const { area } = open();
    fireEvent.pointerEnter(area);
    expectOpen(true);
    fireEvent.pointerLeave(area);
    await wait(150);
    fireEvent.pointerEnter(area);
    await wait(500);
    expectOpen(true);
    fireEvent.pointerLeave(area);
    await wait(199);
    expectOpen(true);
    await wait(1);
    expectOpen(false);
});

test('the first click after hovering keeps it open, and the next one closes it', async () => {
    const { button, area } = open();
    fireEvent.pointerEnter(area);
    fireEvent.click(button);
    expectOpen(true);
    fireEvent.pointerLeave(area);
    await wait(500);
    expectOpen(true);
    fireEvent.click(button);
    expectOpen(false);
});

test('hover does nothing on touch screens', () => {
    mockDevice(false);
    const { button, area } = open();
    fireEvent.pointerEnter(area);
    expectOpen(false);
    fireEvent.click(button);
    expectOpen(true);
});

test('Escape closes it and returns to the icon', () => {
    const { button } = open();
    fireEvent.click(button);
    screen.getByRole('link', { name: 'Account settings' }).focus();
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expectOpen(false);
    expect(button).toHaveFocus();
});

test('clicking outside, tabbing out, or choosing a page closes it', () => {
    const { button } = open();
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByText('Outside'));
    expectOpen(false);

    fireEvent.click(button);
    act(() => screen.getByRole('button', { name: 'Log out' }).focus());
    expectOpen(true);
    act(() => screen.getByText('Outside').focus());
    expectOpen(false);

    fireEvent.click(button);
    fireEvent.click(screen.getByRole('link', { name: 'Account settings' }));
    expectOpen(false);
    expect(button).toHaveClass('avatar-current');
});

test('Log out closes the menu and logs out once', async () => {
    let finish;
    const onLogout = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const { button } = open({ onLogout });
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expectOpen(false);

    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Logging out...' })).toBeDisabled();
    expect(onLogout).toHaveBeenCalledTimes(1);
    await act(async () => finish());
});
