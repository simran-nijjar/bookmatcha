import { useEffect, useRef } from 'react';
import { FormMessage } from './FormMessage';
import { InviteFriend } from './InviteFriend';
import { LoadingButton } from './LoadingButton';

export const MAX_USERNAME_LENGTH = 30;

export const AddFriend = ({ id, username, status, busy, isFirst, shouldFocus, onChange, onSubmit }) => {
    const input = useRef(null);

    useEffect(() => {
        if (shouldFocus) input.current.focus();
    }, [shouldFocus]);

    return (
        <div id={id} className="add-friend">
            <section>
                <div>
                    <h2>{isFirst ? 'Add your first friend' : 'Add by username'}</h2>
                    <p className="muted">Once they accept, you’ll see each other’s shelves, ratings, and reviews.</p>
                </div>
                <form className="friend-form" onSubmit={onSubmit} noValidate>
                    <div className="field">
                        <label htmlFor="friend-username">Their username</label>
                        <div>
                            <input
                                ref={input}
                                id="friend-username"
                                type="text"
                                autoComplete="off"
                                autoCapitalize="none"
                                autoCorrect="off"
                                spellCheck={false}
                                maxLength={MAX_USERNAME_LENGTH}
                                value={username}
                                onChange={(event) => onChange(event.target.value)}
                            />
                            <LoadingButton type="submit" isLoading={busy === 'add'} disabled={busy !== null} loadingText="Sending...">Send request</LoadingButton>
                        </div>
                    </div>
                    <FormMessage {...status} />
                </form>
            </section>
            <InviteFriend />
        </div>
    );
};
