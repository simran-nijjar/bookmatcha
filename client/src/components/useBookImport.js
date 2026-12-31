import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import api from '../api/api';

const DELAYS = { running: 3000, runningElsewhere: 15000, paused: 60000 };

export const isActive = (bookImport) => ['running', 'paused'].includes(bookImport?.status);

export const useBookImport = (isLoggedIn) => {
    const { pathname } = useLocation();
    const [bookImport, setBookImport] = useState(undefined);
    const [hasFailed, setHasFailed] = useState(false);
    const [checks, setChecks] = useState(0);
    const version = useRef(0);
    const isOnImportPage = pathname === '/import';

    const showImport = useCallback((value) => {
        version.current += 1;
        setHasFailed(false);
        setBookImport(value);
    }, []);

    const loadImport = useCallback(async () => {
        const startVersion = version.current;
        try {
            const { data } = await api.get('imports/current');
            if (startVersion === version.current) showImport(data);
        } catch {
            if (startVersion === version.current) setHasFailed(true);
        } finally {
            setChecks((count) => count + 1);
        }
    }, [showImport]);

    useEffect(() => {
        if (isLoggedIn) loadImport();
    }, [isLoggedIn, loadImport]);

    const status = bookImport?.status;
    useEffect(() => {
        if (!isLoggedIn || !isActive({ status })) return undefined;
        const delay = status === 'running' && !isOnImportPage ? DELAYS.runningElsewhere : DELAYS[status];
        const timer = setTimeout(loadImport, delay);
        return () => clearTimeout(timer);
    }, [isLoggedIn, status, isOnImportPage, checks, loadImport]);

    const id = bookImport?.id;
    const markSeen = useCallback(() => {
        version.current += 1;
        setBookImport((current) => current && { ...current, isSeen: true });
        api.post(`imports/${id}/seen`).catch(() => {});
    }, [id]);

    return { bookImport, hasFailed, showImport, loadImport, markSeen };
};
