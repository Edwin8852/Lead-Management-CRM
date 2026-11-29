import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLES, getRoleDashboardPath } from '../utils/constants';
import Spinner from '../components/common/Spinner';

export const RoleProtectedRoute = ({ allowedRoles = null, children = null }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size="lg" label="Verifying session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
  }

  return children || <Outlet />;
};

export const AdminRoute = ({ children = null }) => (
  <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]}>{children}</RoleProtectedRoute>
);

export const ManagerRoute = ({ children = null }) => (
  <RoleProtectedRoute allowedRoles={[ROLES.MANAGER]}>{children}</RoleProtectedRoute>
);

export const SalesExecutiveRoute = ({ children = null }) => (
  <RoleProtectedRoute allowedRoles={[ROLES.SALES_EXECUTIVE]}>{children}</RoleProtectedRoute>
);

export const CustomerRoute = ({ children = null }) => (
  <RoleProtectedRoute allowedRoles={[ROLES.CUSTOMER]}>{children}</RoleProtectedRoute>
);

export const PublicOnlyRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size="lg" label="Loading..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
  }

  return children;
};

export const RoleHomeRedirect = () => {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size="lg" label="Redirecting..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
};
