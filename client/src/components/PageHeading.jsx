export const PageHeading = ({ title, level: Title = 'h1', children }) => (
    <div className="page-heading">
        <Title>{title}</Title>
        {children && <p className="muted">{children}</p>}
    </div>
);
