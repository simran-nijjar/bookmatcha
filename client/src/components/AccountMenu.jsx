import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';
import { LoadingButton } from './LoadingButton';
import { RequestCount } from './RequestCount';
import { useBusy } from './useBusy';
import { useDropdown } from './useDropdown';
import { countOf } from '../utils/format';

const CLOSE_DELAY_MS = 200;
const HOVER_DEVICE = '(hover: hover) and (pointer: fine)';

export const AccountMenu = ({ initial, requestCount = 0, onLogout }) => {
    const { pathname } = useLocation();
    const { isOpen, setOpenedBy, toggle, close, handleBlur, container, button } = useDropdown();
    const { busy, run } = useBusy();
    const panel = useRef(null);
    const closeTimer = useRef(null);

    useEffect(() => () => clearTimeout(closeTimer.current), []);

    const handlePointerEnter = (event) => {
        clearTimeout(closeTimer.current);
        if (event.pointerType !== 'touch' && window.matchMedia(HOVER_DEVICE).matches) {
            setOpenedBy((current) => current ?? 'hover');
        }
    };

    const handlePointerLeave = () => {
        clearTimeout(closeTimer.current);
        closeTimer.current = setTimeout(() => {
            if (panel.current.contains(document.activeElement)) return;
            setOpenedBy((current) => (current === 'hover' ? null : current));
        }, CLOSE_DELAY_MS);
    };

    const choose = () => {
        close();
        button.current.focus();
    };

    const logOut = () => {
        choose();
        run('logout', onLogout);
    };

    return (
        <div ref={container} className="account-menu" onPointerEnter={handlePointerEnter} onPointerLeave={handlePointerLeave} onBlur={handleBlur}>
            <button
                ref={button}
                type="button"
                className={`avatar ${pathname === '/account' ? 'avatar-current' : ''}`}
                aria-label={requestCount > 0 ? `Account menu, ${countOf(requestCount, 'friend request')}` : 'Account menu'}
                aria-expanded={isOpen}
                aria-controls="account-menu"
                onClick={toggle}
            >
                {initial}
                <RequestCount count={requestCount} />
            </button>
            <div ref={panel} id="account-menu" className="account-menu-panel" hidden={!isOpen}>
                <ul>
                    <li><NavLink to="/account" onClick={choose}>Account settings</NavLink></li>
                    <li><NavLink to="/friends" onClick={choose}>Friends <RequestCount count={requestCount} /></NavLink></li>
                    <li><LoadingButton className="" isLoading={busy !== null} loadingText="Logging out..." onClick={logOut}>Log out</LoadingButton></li>
                </ul>
            </div>
        </div>
    );
};
