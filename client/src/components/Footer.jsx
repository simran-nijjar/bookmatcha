import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { HELLO_EMAIL } from '../utils/pageInfo';

const getYear = () => String(new Date().getFullYear());

export const Footer = () => {
    const year = useRef(null);

    useEffect(() => {
        year.current.textContent = getYear();
    }, []);

    return (
        <footer className="footer">
            <div className="footer-inner">
                <p>© <span ref={year} suppressHydrationWarning>{getYear()}</span> bookmatcha</p>
                <nav aria-label="Footer">
                    <Link to="/privacy">Privacy</Link>
                    <a href={`mailto:${HELLO_EMAIL}`}>Contact</a>
                </nav>
            </div>
        </footer>
    );
};
