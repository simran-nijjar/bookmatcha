import { useEffect, useState } from 'react';
import '../styles.css';
import PasswordChecklist from "react-password-checklist";
import api from '../api/api';
import { LoadingButton } from '../components/LoadingButton';
import { useBusy } from '../components/useBusy';
import { FaEye, FaEyeSlash } from "react-icons/fa";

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
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showNewConfirmPassword, setShowNewConfirmPassword] = useState(false);

    useEffect(() => {
        api.get('users/userid')
            .then((response) => {
                if (response.data) {
                    const user = response.data;
                    setUsername(user.username);
                    setFirstName(user.firstName);
                    setLastName(user.lastName);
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

                    <input
                        type="text"
                        placeholder="First Name"
                        value={firstName}
                        onChange={handleFirstNameChange}
                        className="form-control mb-3"
                    />
                    <LoadingButton isLoading={busy === 'firstName'} disabled={busy !== null} loadingText="Saving..." onClick={() => run('firstName', handleUpdateFirstName)}>
                        Update First Name
                    </LoadingButton>

                    <input
                        type="text"
                        placeholder="Last Name"
                        value={lastName}
                        onChange={handleLastNameChange}
                        className="form-control mb-3"
                        style={{ marginTop: '12px' }}
                    />
                    <LoadingButton isLoading={busy === 'lastName'} disabled={busy !== null} loadingText="Saving..." onClick={() => run('lastName', handleUpdateLastName)} style={{ marginTop: '8px' }}>
                        Update Last Name
                    </LoadingButton>

                    {nameUpdateStatus && <p className={nameUpdateStatus.isError ? 'error-text' : 'success-text'} style={{ marginTop: '10px' }}>{nameUpdateStatus.text}</p>}
                </div>

                {/* Password Section */}
                <div className="account-card">
                    <h2 className="subtitle">Update Password</h2>

                    <div className="password-wrapper">
                        <input
                        type={showCurrentPassword ? "text" : "password"}
                        name="Password"
                        placeholder="Current Password"
                        value={currentPassword}
                        onChange={handleCurrentPasswordChange}
                        className="form-control mb-3"
                        />
                        <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        >
                        {showCurrentPassword ? <FaEye /> : <FaEyeSlash />}
                        </button>
                    </div>

                    <div className="password-wrapper">
                        <input
                        type={showNewPassword ? "text" : "password"}
                        name="Password"
                        placeholder="New Password"
                        value={newPassword}
                        onChange={handleNewPasswordChange}
                        className="form-control mb-3"
                        />
                        <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        >
                        {showNewPassword ? <FaEye /> : <FaEyeSlash />}
                        </button>
                    </div>

                    <div className="password-wrapper">
                        <input
                        type={showNewConfirmPassword ? "text" : "password"}
                        name="Password"
                        placeholder="Confirm Password"
                        value={newConfirmPassword}
                        onChange={handleNewConfirmPasswordChaange}
                        className="form-control mb-3"
                        />
                        <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowNewConfirmPassword(!showNewConfirmPassword)}
                        >
                        {showNewConfirmPassword ? <FaEye /> : <FaEyeSlash />}
                        </button>
                    </div>

                    <PasswordChecklist
                        rules={["minLength", "specialChar", "number", "capital", "match"]}
                        minLength={8}
                        value={newPassword}
                        valueAgain={newConfirmPassword}
                        onChange={() => {}}
                        style={{ marginTop: '10px' }}
                        messages={{specialChar: "Password has a special character."}}
                    />

                    <LoadingButton isLoading={busy === 'password'} disabled={busy !== null} loadingText="Updating..." onClick={() => run('password', handleUpdatePassword)} style={{ marginTop: '12px' }}>
                        Update Password
                    </LoadingButton>

                    {passwordUpdateStatus && <p className={passwordUpdateStatus.isError ? 'error-text' : 'success-text'} style={{ marginTop: '10px' }}>{passwordUpdateStatus.text}</p>}
                </div>
            </div>
        </div>
    );
};