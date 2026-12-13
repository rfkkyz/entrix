import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LayoutDashboard,
  Building2,
  KeyRound,
  FileClock,
  LogOut,
  ArrowLeft,
  CalendarCheck,
  FileCheck2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';

export function AdminLayout() {
  const { user, hasPlatformPermission, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-amber-50 text-amber-800'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <aside className="w-full border-b border-slate-200 bg-white md:w-64 md:border-b-0 md:border-r">
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-4 font-bold text-slate-900">
          <ShieldCheck className="h-5 w-5 text-amber-600" />
          <span>Panel Super Admin</span>
        </div>

        <div className="p-4">
          <nav className="space-y-1">
            <NavLink to="/admin" end className={navLinkClass}>
              <LayoutDashboard className="h-4 w-4" />
              Dashboard Platform
            </NavLink>
            {hasPlatformPermission('platform.tenant.read') && (
              <NavLink to="/admin/tenants" className={navLinkClass}>
                <Building2 className="h-4 w-4" />
                Kelola Tenant
              </NavLink>
            )}
            {hasPlatformPermission('platform.event.moderate') && (
              <NavLink to="/admin/events" className={navLinkClass}>
                <CalendarCheck className="h-4 w-4" />
                Moderasi Event
              </NavLink>
            )}
            {hasPlatformPermission('platform.kyc.verify') && (
              <NavLink to="/admin/kyc" className={navLinkClass}>
                <FileCheck2 className="h-4 w-4" />
                Verifikasi KYC
              </NavLink>
            )}
            {hasPlatformPermission('platform.role.manage') && (
              <NavLink to="/admin/rbac" className={navLinkClass}>
                <KeyRound className="h-4 w-4" />
                Staf & Role RBAC
              </NavLink>
            )}
            {hasPlatformPermission('platform.audit.read') && (
              <NavLink to="/admin/audit-logs" className={navLinkClass}>
                <FileClock className="h-4 w-4" />
                Audit Log
              </NavLink>
            )}
            <Link
              to="/"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Publik
            </Link>
          </nav>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="truncate text-xs font-medium text-slate-900">{user?.name}</p>
            <p className="mb-3 truncate text-xs text-slate-500">{user?.email}</p>
            <Button variant="secondary" size="sm" className="w-full" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Keluar
            </Button>
          </div>
        </div>
      </aside>

      <main className="flex-1 p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
