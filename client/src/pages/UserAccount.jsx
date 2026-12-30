import { useEffect, useState } from 'react';
import '../styles.css';
import PasswordChecklist from "react-password-checklist";
import api from '../api/api';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';
import { PasswordInput } from '../components/PasswordInput';

// On this page the user can update their informations

export const UserAccount = () => {
    const [loading, setLoading] = useState(true);
    const { busy, run } = useBusy();
    const [username, setUsername] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [nameUpdateStatus, setNameUpdateStatus] = useState(null);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newConfirmPassword, setNewConfirmPassword] = useState('');
    const [passwordUpdateStatus, setPasswordUpdateStatus] = useState(null);

    useEffect(() => {
        api.get('users/userid')
            .then((response) => {
                if (response.data) {
                    const user = response.data;
                    setUsername(user.username);
                    setFirstName(user.firstName || '');
                    setLastName(user.lastName || '');
                } 
            })
            .finally(() => setLoading(false));
    }, []);

    const handleFirstNameChange = (e) => setFirstName(e.target.value);
    const handleLastNameChange = (e) => setLastName(e.target.value);
    const handleCurrentPasswordChange = (e) => setCurrentPassword(e.target.value);
    const handleNewPasswordChange = (e) => setNewPassword(e.target.value);
    const handleNewConfirmPasswordChaange = (e) => setNewConfirmPassword(e.target.value);

    const handleUpdateFirstName = () => {
        return api.put('users/userid', { firstName })
            .then(() => setNameUpdateStatus({ text: 'First name updated successfully!', isError: false }))
            .catch(() => setNameUpdateStatus({ text: 'Error updating first name.', isError: true }));
    };

    const handleUpdateLastName = () => {
        return api.put('users/userid', { lastName })
            .then(() => setNameUpdateStatus({ text: 'Last name updated successfully!', isError: false }))
            .catch(() => setNameUpdateStatus({ text: 'Error updating last name.', isError: true }));
    };

    const validateCurrentPassword = async () => {
        try {
            const res = await api.post('users/validate-password', { password: currentPassword });
            return res.status === 200;
        } catch (error) {
            if (error.response?.status === 400) {
                setPasswordUpdateStatus({ text: 'Current password does not match our records.', isError: true });
            } else if (error.response?.status === 429) {
                setPasswordUpdateStatus({ text: 'Too many attempts. Please try again in 15 minutes.', isError: true });
            } else {
                setPasswordUpdateStatus({ text: 'Updating password failed. Please try again later.', isError: true });
            }
            return false;
        }
    };

    const validateNewPassword = () => {
        if (newPassword !== newConfirmPassword){
            setPasswordUpdateStatus({ text: 'The new passwords do not match', isError: true });
            return false;
        }
        const regex = /^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z])(?=.*\W)(?!.* ).{8,72}$/;
        if (!regex.test(newPassword)) {
            setPasswordUpdateStatus({ text: 'New password does not meet requirements.', isError: true });
            return false;
        }
        return true;
    };

    const handleUpdatePassword = async () => {
        if (await validateCurrentPassword() && validateNewPassword()) {
            await api.put('users/password', { currentPassword, newPassword })
                .then(() => setPasswordUpdateStatus({ text: 'Password updated successfully!', isError: false }))
                .catch(() => setPasswordUpdateStatus({ text: 'Error updating password.', isError: true }));
        }
    };

    if (loading) return <h1 className="title">Loading...</h1>;

    return (
        <div className="page-container">
            <h1 className="title">Hello {username || 'Guest'}!</h1>
            <p className="subtitle">Manage your bookmatcha account here.</p>

            <div className="account-grid">
                {/* Name Section */}
                <div className="account-card">
                    <h2 className="subtitle">Update Name</h2>

                    <form onSubmit={(event) => run('firstName', handleUpdateFirstName, event)}>
                        <label htmlFor="first-name" className="form-label">First name</label>
                        <input
                            id="first-name"
                            type="text"
                            value={firstName}
                            onChange={handleFirstNameChange}
                            autoComplete="given-name"
                            maxLength={100}
                            className="form-control"
                        />
                        <LoadingButton type="submit" className="theme-custom w-100" isLoading={busy === 'firstName'} disabled={busy !== null} loadingText="Saving...">
                            Update First Name
                        </LoadingButton>
                    </form>

                    <form onSubmit={(event) => run('lastName', handleUpdateLastName, event)} style={{ marginTop: '20px' }}>
                        <label htmlFor="last-name" className="form-label">Last name</label>
                        <input
                            id="last-name"
                            type="text"
                            value={lastName}
                            onChange={handleLastNameChange}
                            autoComplete="family-name"
                            maxLength={100}
                            className="form-control"
                        />
                        <LoadingButton type="submit" className="theme-custom w-100" isLoading={busy === 'lastName'} disabled={busy !== null} loadingText="Saving...">
                            Update Last Name
                        </LoadingButton>
                    </form>

                    {nameUpdateStatus && <p className={nameUpdateStatus.isError ? 'error-text' : 'success-text'} role="status" style={{ marginTop: '10px' }}>{nameUpdateStatus.text}</p>}
                </div>

                {/* Password Section */}
                <div className="account-card">
                    <h2 className="subtitle">Update Password</h2>

                    <form onSubmit={(event) => run('password', handleUpdatePassword, event)} noValidate>
                        <PasswordInput
                            id="current-password"
                            label="Current password"
                            value={currentPassword}
                            onChange={handleCurrentPasswordChange}
                            autoComplete="current-password"
                        />

                        <PasswordInput
                            id="new-password"
                            label="New password"
                            value={newPassword}
                            onChange={handleNewPasswordChange}
                            autoComplete="new-password"
                        />

                        <PasswordInput
                            id="confirm-password"
                            label="Confirm new password"
                            value={newConfirmPassword}
                            onChange={handleNewConfirmPasswordChaange}
                            autoComplete="new-password"
                        />

                        <PasswordChecklist
                            rules={["minLength", "specialChar", "number", "capital", "match"]}
                            minLength={8}
                            value={newPassword}
                            valueAgain={newConfirmPassword}
                            onChange={() => {}}
                            style={{ marginTop: '10px' }}
                            messages={{specialChar: "Password has a special character."}}
                        />

                        <LoadingButton type="submit" className="theme-custom w-100" isLoading={busy === 'password'} disabled={busy !== null} loadingText="Updating..." style={{ marginTop: '12px' }}>
                            Update Password
                        </LoadingButton>
                    </form>

                    {passwordUpdateStatus && <p className={passwordUpdateStatus.isError ? 'error-text' : 'success-text'} role="status" style={{ marginTop: '10px' }}>{passwordUpdateStatus.text}</p>}
                </div>
            </div>
        </div>
    );
};