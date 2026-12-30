export const LoadingButton = ({ isLoading, loadingText, disabled, type = 'button', className = 'theme-custom', children, ...props }) => (
    <button type={type} className={className} disabled={disabled || isLoading} aria-busy={isLoading} {...props}>
        {isLoading ? (
            <>
                <span className="button-spinner" aria-hidden="true" />
                {loadingText}
            </>
        ) : children}
    </button>
);
