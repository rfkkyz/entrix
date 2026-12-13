import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Settings,
  ExternalLink,
  QrCode,
  LogOut,
  Building2,
  Calendar,
  FileBadge,
  Tag,
  ShoppingBag,
  DoorOpen,
  Activity,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';

export function TenantLayout() {
  const {
    user,
    tenantMemberships,
    activeTenantSlug,
    selectTenantSlug,
    hasTenantPermission,
    logout,
  } = useAuth();
  const navigate = useNavigate();

  const currentMembership = tenantMemberships.find(
    (m) => m.tenant?.slug === activeTenantSlug
  );

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const navLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <aside className="w-full border-b border-slate-200 bg-white md:w-64 md:border-b-0 md:border-r">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-slate-900">
            <Building2 className="h-5 w-5 text-indigo-600" />
            <span>Dashboard EO</span>
          </Link>
        </div>

        <div className="p-4">
          {tenantMemberships.length > 0 && (
            <div className="mb-4">
              <label className="mb-1 block text-xs font-medium text-slate-500">
                Penyelenggara Aktif
              </label>
              <select
                value={activeTenantSlug}
                onChange={(e) => selectTenantSlug(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800"
              >
                {tenantMemberships.map((m) => (
                  <option key={m.id} value={m.tenant.slug}>
                    {m.tenant.name} ({m.roleName})
                  </option>
                ))}
              </select>
            </div>
          )}

          <nav className="space-y-1">
            <NavLink to="/tenant" end className={navLinkClass}>
              <LayoutDashboard className="h-4 w-4" />
              Ringkasan
            </NavLink>
            {hasTenantPermission('tenant.event.manage') && (
              <NavLink to="/tenant/events" className={navLinkClass}>
                <Calendar className="h-4 w-4" />
                Event Saya
              </NavLink>
            )}
            {hasTenantPermission('tenant.promo.manage') && (
              <NavLink to="/tenant/promos" className={navLinkClass}>
                <Tag className="h-4 w-4" />
                Kode Promo
              </NavLink>
            )}
            <NavLink to="/tenant/orders" className={navLinkClass}>
              <ShoppingBag className="h-4 w-4" />
              Pesanan Masuk
            </NavLink>
            {hasTenantPermission('tenant.event.manage') && (
              <NavLink to="/tenant/gates" className={navLinkClass}>
                <DoorOpen className="h-4 w-4" />
                Gerbang & Staff
              </NavLink>
            )}
            <NavLink to="/tenant/checkin-live" className={navLinkClass}>
              <Activity className="h-4 w-4" />
              Check-in Live
            </NavLink>
            {hasTenantPermission('tenant.team.read') && (
              <NavLink to="/tenant/team" className={navLinkClass}>
                <Users className="h-4 w-4" />
                Tim & Role
              </NavLink>
            )}
            {hasTenantPermission('tenant.settings.manage') && (
              <>
                <NavLink to="/tenant/kyc" className={navLinkClass}>
                  <FileBadge className="h-4 w-4" />
                  Verifikasi KYC
                </NavLink>
                <NavLink to="/tenant/settings" className={navLinkClass}>
                  <Settings className="h-4 w-4" />
                  Pengaturan Etalase
                </NavLink>
              </>
            )}
            {activeTenantSlug && (
              <Link
                to={`/o/${activeTenantSlug}`}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                <ExternalLink className="h-4 w-4" />
                Lihat Etalase Publik
              </Link>
            )}
            {hasTenantPermission('scanner.access') && (
              <Link
                to="/scanner"
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50"
              >
                <QrCode className="h-4 w-4" />
                Buka Scanner Gerbang
              </Link>
            )}
          </nav>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="truncate text-xs font-medium text-slate-900">{user?.name}</p>
            <p className="mb-3 truncate text-xs text-slate-500">
              {currentMembership?.roleName || 'Tim EO'}
            </p>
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
