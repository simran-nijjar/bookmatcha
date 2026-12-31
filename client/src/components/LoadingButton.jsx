export const LoadingButton = ({ isLoading, loadingText, disabled, type = 'button', className = 'button', children, ...props }) => (
    <button type={type} className={className} disabled={disabled || isLoading} aria-busy={isLoading} {...props}>
        {isLoading ? (
            <>
                <span className="button-spinner" aria-hidden="true" />
                {loadingText}
            </>
        ) : children}
    </button>
);
