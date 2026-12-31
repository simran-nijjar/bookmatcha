import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import api from '../api/api';
import { VerifyEmail } from './VerifyEmail';

vi.mock('../api/api', () => ({ default: { post: vi.fn() } }));

const verify = () => {
    localStorage.setItem('pendingVerificationEmail', 'amy@example.com');
    render(<VerifyEmail />, { wrapper: ({ children }) => <MemoryRouter initialEntries={['/verify-email?token=abc']}>{children}</MemoryRouter> });
    fireEvent.click(screen.getByRole('button', { name: 'Verify email' }));
};

afterEach(() => localStorage.clear());

test('a verified email is no longer kept in the browser', async () => {
    api.post.mockResolvedValue({});
    verify();
    expect(await screen.findByText('Email verified')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('users/verify-email', { token: 'abc' });
    expect(localStorage.getItem('pendingVerificationEmail')).toBeNull();
});

test('it is kept if the link did not work, so a new one can be sent', async () => {
    api.post.mockRejectedValue(new Error('Expired'));
    verify();
    expect(await screen.findByText('That link didn’t work')).toBeInTheDocument();
    expect(localStorage.getItem('pendingVerificationEmail')).toBe('amy@example.com');
});
