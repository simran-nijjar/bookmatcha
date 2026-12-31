import { useState } from 'react';
import api from '../api/api';
import { Field } from '../components/Field';
import { FormMessage } from '../components/FormMessage';
import { LoadingButton } from '../components/LoadingButton';
import { PageHeading } from '../components/PageHeading';
import { PasswordFields } from '../components/PasswordFields';
import { useBusy } from '../components/useBusy';
import { usePageTitle } from '../components/usePageTitle';
import { getPasswordError } from '../utils/passwords';

const Settings = ({ title, text, children }) => (
    <section className="settings">
        <div className="settings-heading">
            <h2>{title}</h2>
            <p className="muted">{text}</p>
        </div>
        <div className="settings-content">{children}</div>
    </section>
);

const PASSWORD_ERRORS = {
    400: 'Your current password is not correct.',
    429: 'Too many attempts. Please try again in 15 minutes.',
};

export const UserAccount = ({ user, onUserChange, onLogout }) => {
    const [firstName, setFirstName] = useState(user.firstName || '');
    const [lastName, setLastName] = useState(user.lastName || '');
    const [nameStatus, setNameStatus] = useState({});
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordStatus, setPasswordStatus] = useState({});
    const { busy, run } = useBusy();
    usePageTitle('Your account');

    const saveName = async () => {
        const names = { firstName: firstName.trim(), lastName: lastName.trim() };
        setNameStatus({});
        try {
            await api.put('users/userid', names);
            onUserChange({ ...user, ...names });
            setNameStatus({ success: 'Your name was saved.' });
        } catch {
            setNameStatus({ error: 'Your name could not be saved. Please try again later.' });
        }
    };

    const updatePassword = async () => {
        const error = currentPassword ? getPasswordError(newPassword, confirmPassword) : 'Please enter your current password.';
        setPasswordStatus({ error });
        if (error) return;

        try {
            await api.post('users/validate-password', { password: currentPassword });
        } catch (err) {
            setPasswordStatus({ error: PASSWORD_ERRORS[err.response?.status] || 'Your password could not be updated. Please try again later.' });
            return;
        }

        try {
            await api.put('users/password', { currentPassword, newPassword });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setPasswordStatus({ success: 'Your password was updated.' });
        } catch (err) {
            setPasswordStatus({ error: err.response?.data?.message || 'Your password could not be updated. Please try again later.' });
        }
    };

    return (
        <main className="page account">
            <PageHeading title={`Hello, ${user.firstName || user.username || 'reader'}`}>Manage your bookmatcha account here.</PageHeading>

            <Settings title="Name" text="Your first and last name.">
                <form className="form" onSubmit={(event) => run('name', saveName, event)}>
                    <Field id="first-name" label="First name" type="text" autoComplete="given-name" maxLength={100} value={firstName} onChange={(event) => setFirstName(event.target.value)} />
                    <Field id="last-name" label="Last name" type="text" autoComplete="family-name" maxLength={100} value={lastName} onChange={(event) => setLastName(event.target.value)} />
                    <FormMessage {...nameStatus} />
                    <LoadingButton type="submit" className="button button-start" isLoading={busy === 'name'} disabled={busy !== null} loadingText="Saving...">Save name</LoadingButton>
                </form>
            </Settings>

            <Settings title="Password" text="Enter your current password to choose a new one.">
                <form className="form" onSubmit={(event) => run('password', updatePassword, event)} noValidate>
                    <PasswordFields
                        fields={[
                            { id: 'current-password', label: 'Current password', value: currentPassword, onChange: (event) => setCurrentPassword(event.target.value), autoComplete: 'current-password' },
                            { id: 'new-password', label: 'New password', value: newPassword, onChange: (event) => setNewPassword(event.target.value), autoComplete: 'new-password' },
                            { id: 'confirm-password', label: 'Confirm password', value: confirmPassword, onChange: (event) => setConfirmPassword(event.target.value), autoComplete: 'new-password' },
                        ]}
                        checklist={{ password: newPassword, confirmation: confirmPassword }}
                    />
                    <FormMessage {...passwordStatus} />
                    <LoadingButton type="submit" className="button button-start" isLoading={busy === 'password'} disabled={busy !== null} loadingText="Updating...">Update password</LoadingButton>
                </form>
            </Settings>

            <Settings title="Log out" text="You’ll need your password to get back in.">
                <LoadingButton className="button button-secondary" isLoading={busy === 'logout'} disabled={busy !== null} loadingText="Logging out..." onClick={() => run('logout', onLogout)}>Log out</LoadingButton>
            </Settings>
        </main>
    );
};
