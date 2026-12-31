import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

const PUBLIC_PAGES = /^\/(privacy|books\/.+)?$/;

export const PageHead = () => {
    const { pathname } = useLocation();
    const firstPath = useRef(pathname);

    useEffect(() => {
        if (pathname === firstPath.current) return;
        firstPath.current = null;
        const oldTags = PUBLIC_PAGES.test(pathname) ? '[data-page]' : '[data-page]:not([name="robots"])';
        document.head.querySelectorAll(oldTags).forEach((tag) => tag.remove());
    }, [pathname]);

    return null;
};
