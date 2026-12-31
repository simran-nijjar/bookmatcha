export const PageHeading = ({ title, children }) => (
    <div className="page-heading">
        <h1>{title}</h1>
        {children && <p className="muted">{children}</p>}
    </div>
);
