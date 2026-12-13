import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

/**
 * Melindungi halaman React berdasarkan status login dan permission RBAC.
 */
export function ProtectedRoute({ children, permission = null }) {
  const location = useLocation();
  const {
    isAuthenticated,
    isAuthLoading,
    hasPlatformPermission,
    hasTenantPermission,
  } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        Memuat sesi pengguna...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (permission) {
    let allowed = false;
    if (permission.startsWith('platform.')) {
      allowed = hasPlatformPermission(permission);
    } else if (permission.startsWith('tenant.') || permission.startsWith('scanner.')) {
      allowed = hasTenantPermission(permission);
    }

    if (!allowed) {
      return <Navigate to="/forbidden" replace />;
    }
  }

  return children;
}
