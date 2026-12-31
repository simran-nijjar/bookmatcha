import { PageHeading } from './PageHeading';
import { usePageTitle } from './usePageTitle';

export const AuthPage = ({ title, intro, footer, children }) => {
    usePageTitle(title);

    return (
        <main className="auth">
            <PageHeading title={title}>{intro}</PageHeading>
            {children}
            {footer && <p className="auth-footer">{footer}</p>}
        </main>
    );
};
