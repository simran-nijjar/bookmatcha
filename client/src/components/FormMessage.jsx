export const FormMessage = ({ error, success }) => (
    <div className="form-message" role="alert">
        {error && <p className="error-text">{error}</p>}
        {success && <p className="success-text">{success}</p>}
    </div>
);
