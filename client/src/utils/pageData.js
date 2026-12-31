const PAGE_DATA_ID = 'page-data';
const NOT_FOUND_PATH = '/404';

export const readPageData = () => {
    try {
        const data = JSON.parse(document.getElementById(PAGE_DATA_ID)?.textContent ?? 'null');
        return [window.location.pathname, NOT_FOUND_PATH].includes(data?.path) ? data : null;
    } catch {
        return null;
    }
};

const LOGIN_HINT = 'bookmatcha-logged-in';

export const wasLoggedIn = () => {
    try {
        return localStorage.getItem(LOGIN_HINT) === 'yes';
    } catch {
        return false;
    }
};

export const rememberLogin = (isLoggedIn) => {
    try {
        if (isLoggedIn) localStorage.setItem(LOGIN_HINT, 'yes');
        else localStorage.removeItem(LOGIN_HINT);
    } catch {}
};
