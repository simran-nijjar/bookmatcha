import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import api from '../api/api';
import { AuthPage } from '../components/AuthPage';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PasswordFields } from '../components/PasswordFields';
import { useBusy } from '../components/useBusy';
import { getPasswordError } from '../utils/passwords';

export const ResetPassword = () => {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const { busy, run } = useBusy();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const token = searchParams.get('token');

    const onChange = (event) => {
        const { name, value } = event.target;
        if (name === 'Password') {
            setPassword(value);
        }
        if (name === 'ConfirmPassword') {
            setConfirmPassword(value);
        }
    };

    const resetPassword = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');

        const passwordError = getPasswordError(password, confirmPassword);
        if (passwordError) {
            setError(passwordError);
            return;
        }

        try {
            const res = await api.post('users/reset-password', { token, newPassword: password });
            setMessage(res.data.message);
            setTimeout(() => navigate('/login'), 2000);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to reset password.');
        }
    };

    return (
        <AuthPage title="Choose a new password" intro="You’ll use it the next time you log in." footer={<>Remembered it? <Link to="/login">Log in</Link></>}>
            <form className="form" onSubmit={(event) => run('reset', resetPassword, event)} noValidate>
                <PasswordFields
                    fields={[
                        { id: 'password', label: 'New password', name: 'Password', value: password, onChange, autoComplete: 'new-password' },
                        { id: 'confirm-password', label: 'Confirm password', name: 'ConfirmPassword', value: confirmPassword, onChange, autoComplete: 'new-password' },
                    ]}
                    checklist={{ password, confirmation: confirmPassword }}
                />
                <FormMessage error={error} success={message} />
                <LoadingButton type="submit" isLoading={busy !== null} loadingText="Saving..." disabled={message !== ''}>Save new password</LoadingButton>
            </form>
        </AuthPage>
    );
};
