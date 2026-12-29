import { Navigate, Outlet, useLocation } from 'react-router';

export const RequireAuth = ({ isLoggedIn }) => {
    const location = useLocation();

    return isLoggedIn ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />;
};
