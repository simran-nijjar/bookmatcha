import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

export const RequireAuth = ({ isLoggedIn }) => {
    const location = useLocation();

    return isLoggedIn ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />;
};
