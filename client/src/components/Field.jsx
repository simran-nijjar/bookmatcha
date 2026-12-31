export const Field = ({ id, label, as: Input = 'input', children, ...props }) => (
    <div className="field">
        <label htmlFor={id}>{label}</label>
        <Input id={id} {...props}>{children}</Input>
    </div>
);
