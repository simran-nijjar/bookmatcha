export const StarIcon = ({ size = 14 }) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 20 20">
        <path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" />
    </svg>
);

export const SearchIcon = () => (
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="8.5" cy="8.5" r="6" />
        <path d="M13 13l4.5 4.5" />
    </svg>
);

export const EyeIcon = () => (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
        <circle cx="12" cy="12" r="3" />
    </svg>
);

export const CheckIcon = () => (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" strokeWidth="1.4">
        <circle cx="8" cy="8" r="7" />
        <path d="M4.8 8.2l2.2 2.2 4.2-4.6" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
);

const LineIcon = ({ size = 20, children }) => (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);

export const BookmarkIcon = () => <LineIcon><path d="M6.5 4h11v16L12 15.8 6.5 20z" /></LineIcon>;

export const BookIcon = () => <LineIcon><path d="M12 6.5C10 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.7V4.8C17 4.5 14 5 12 6.5zM12 6.5v13.4" /></LineIcon>;

export const DoneIcon = () => <LineIcon><circle cx="12" cy="12" r="8.5" /><path d="M8.3 12.3l2.6 2.6 4.9-5.4" /></LineIcon>;

export const StopIcon = () => <LineIcon><circle cx="12" cy="12" r="8.5" /><path d="M8.5 12h7" /></LineIcon>;

export const RemoveIcon = () => <LineIcon><path d="M7 7l10 10M17 7L7 17" /></LineIcon>;

export const TickIcon = () => <LineIcon size={18}><path d="M5 12.5l4.5 4.5L19 7.5" /></LineIcon>;

export const BackIcon = () => <LineIcon size={16}><path d="M15 6l-6 6 6 6" /></LineIcon>;

export const UploadIcon = () => <LineIcon size={34}><path d="M12 15.5V4.5M7.5 9L12 4.5 16.5 9M4.5 15.5v4h15v-4" /></LineIcon>;

export const ExternalIcon = () => <LineIcon size={16}><path d="M14 5h5v5M19 5l-8 8M10 6H5v13h13v-5" /></LineIcon>;

export const NextIcon = () => <LineIcon size={16}><path d="M9 6l6 6-6 6" /></LineIcon>;

export const ChevronIcon = () => <LineIcon size={18}><path d="M6 9.5l6 6 6-6" /></LineIcon>;
