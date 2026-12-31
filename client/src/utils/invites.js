const INVITE_CODE = /^[A-Za-z0-9]{12}$/;

export const getInviteCode = (searchParams) => {
    const code = searchParams.get('invite');
    return code !== null && INVITE_CODE.test(code) ? code : null;
};

export const withInvite = (path, code) => (code ? `${path}?invite=${code}` : path);

export const INVITE_GONE_TITLE = 'This invite link doesn’t work anymore';
