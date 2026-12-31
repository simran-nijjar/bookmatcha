export const Settings = ({ title, text, children }) => (
    <section className="settings">
        <div className="settings-heading">
            <h2>{title}</h2>
            <p className="muted">{text}</p>
        </div>
        <div className="settings-content">{children}</div>
    </section>
);
