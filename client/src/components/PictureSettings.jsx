import { useRef, useState } from 'react';
import api from '../api/api';
import { getPictureUrl, preparePicture } from '../utils/pictures';
import { FormMessage } from './FormMessage';
import { LoadingButton } from './LoadingButton';
import { ProfilePicture } from './ProfilePicture';
import { Settings } from './Settings';

export const PictureSettings = ({ user, busy, run, onUserChange }) => {
    const [status, setStatus] = useState({});
    const input = useRef(null);
    const chooseButton = useRef(null);

    const save = async (file) => {
        setStatus({});
        let picture;
        try {
            picture = await preparePicture(file);
        } catch (error) {
            setStatus({ error: error.message });
            return;
        }
        try {
            const { data } = await api.put('users/picture', picture, { headers: { 'Content-Type': 'image/jpeg' } });
            onUserChange({ ...user, picture: data.picture });
            setStatus({ success: 'Your picture was saved.' });
        } catch (error) {
            setStatus({ error: error.response?.data?.message || 'Your picture could not be saved. Please try again later.' });
        }
    };

    const remove = async () => {
        setStatus({});
        try {
            await api.delete('users/picture');
            onUserChange({ ...user, picture: null });
            setStatus({ success: 'Your picture was removed.' });
            chooseButton.current?.focus();
        } catch {
            setStatus({ error: 'Your picture could not be removed. Please try again later.' });
        }
    };

    const handleChoose = (event) => {
        const [file] = event.target.files;
        event.target.value = '';
        if (file) run('picture', () => save(file));
    };

    return (
        <Settings title="Profile picture" text="Everyone can see it, including next to your reviews.">
            <div className="picture-settings">
                <span className="friend-initial picture-large" aria-hidden="true"><ProfilePicture src={getPictureUrl('users/picture', user.picture)} name={user.firstName || user.username} /></span>
                <div className="person-actions">
                    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Profile picture" hidden onChange={handleChoose} />
                    <button ref={chooseButton} type="button" className="button button-secondary" aria-disabled={busy !== null} aria-busy={busy === 'picture'} onClick={() => busy === null && input.current.click()}>
                        {busy === 'picture' ? 'Saving...' : user.picture ? 'Change picture' : 'Choose a picture'}
                    </button>
                    {user.picture && <LoadingButton className="text-button text-button-danger" isLoading={busy === 'remove-picture'} disabled={busy !== null} loadingText="Removing..." onClick={() => run('remove-picture', remove)}>Remove</LoadingButton>}
                </div>
            </div>
            <FormMessage {...status} />
        </Settings>
    );
};
