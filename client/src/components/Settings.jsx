export const Settings = ({ title, text, headingRef, children }) => (
    <section className="settings">
        <div className="settings-heading">
            <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h2>
            <p className="muted">{text}</p>
        </div>
        <div className="settings-content">{children}</div>
    </section>
);
