import { Navigate, Outlet, useLocation } from 'react-router';
import { LoadingScreen } from './LoadingScreen';

export const RequireAuth = ({ isLoggedIn, isLoading }) => {
    const location = useLocation();

    if (isLoading) return <LoadingScreen />;

    return isLoggedIn ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />;
};
