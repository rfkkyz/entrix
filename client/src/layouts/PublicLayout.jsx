import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Ticket,
  LogOut,
  LayoutDashboard,
  ShieldCheck,
  QrCode,
  Menu,
  X,
  Search,
  Home,
  Compass,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';
import { LiquidGlassTabBar } from '../components/ui/LiquidGlassTabBar';

export function PublicLayout() {
  const {
    user,
    isAuthenticated,
    platformConfig,
    tenantMemberships,
    hasPlatformPermission,
    hasTenantPermission,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');

  const canAccessAdmin = hasPlatformPermission('platform.dashboard.read');
  const canAccessTenantDashboard =
    tenantMemberships.length > 0 && hasTenantPermission('tenant.dashboard.read');
  const canAccessScanner =
    tenantMemberships.length > 0 && hasTenantPermission('scanner.access');

  const tabItems = [
    { id: '/', label: 'Beranda', icon: <Home className="h-[18px] w-[18px]" /> },
    { id: '/events', label: 'Event', icon: <Compass className="h-[18px] w-[18px]" /> },
    { id: '/cek-tiket', label: 'Pesanan', icon: <Receipt className="h-[18px] w-[18px]" /> },
    ...(isAuthenticated
      ? [{ id: '/my-tickets', label: 'Tiket', icon: <Ticket className="h-[18px] w-[18px]" /> }]
      : []),
  ];

  const activeTabId =
    tabItems.find((t) =>
      t.id === '/' ? location.pathname === '/' : location.pathname.startsWith(t.id)
    )?.id || '/';

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  function handleNavSearch(e) {
    e.preventDefault();
    navigate(navSearch.trim() ? `/events?q=${encodeURIComponent(navSearch.trim())}` : '/events');
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0b0f] text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0b0f]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2 font-extrabold">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E50914] text-white shadow-sm shadow-red-600/40">
              <Ticket className="h-5 w-5" />
            </span>
            <span className="text-lg tracking-tight text-white">
              {platformConfig.appName}
            </span>
          </Link>

          {/* Liquid Glass Navbar Tab Bar (Desktop) */}
          <div className="hidden w-full max-w-[380px] md:block">
            <LiquidGlassTabBar
              items={tabItems}
              value={activeTabId}
              height={50}
              onChange={(path) => navigate(path)}
            />
          </div>

          <form onSubmit={handleNavSearch} className="hidden max-w-xs flex-1 xl:flex">
            <div className="relative w-full">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <input
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Cari event atau kota..."
                className="w-full rounded-full border border-white/20 bg-white/10 py-2 pl-9 pr-4 text-xs text-white placeholder:text-zinc-300 backdrop-blur-md transition focus:border-red-500 focus:bg-white/15 focus:outline-none"
              />
            </div>
          </form>

          <div className="hidden items-center gap-2 md:flex">
            {canAccessTenantDashboard && (
              <Link to="/tenant">
                <Button variant="secondary" size="sm">
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  Promotor
                </Button>
              </Link>
            )}
            {canAccessScanner && (
              <Link to="/scanner">
                <Button variant="secondary" size="sm">
                  <QrCode className="h-3.5 w-3.5" />
                  Scanner
                </Button>
              </Link>
            )}
            {canAccessAdmin && (
              <Link to="/admin">
                <Button variant="secondary" size="sm">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin
                </Button>
              </Link>
            )}

            {isAuthenticated ? (
              <>
                <span className="hidden text-xs text-zinc-300 lg:inline">
                  <strong className="text-white">{user.name}</strong>
                </span>
                <Button variant="secondary" size="sm" onClick={handleLogout}>
                  <LogOut className="h-3.5 w-3.5" />
                  Keluar
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="!border-white/25 !bg-white/10 !text-white hover:!bg-white/20"
                  >
                    Masuk
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Daftar</Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-xl border border-white/15 bg-white/10 p-2 text-white backdrop-blur-md hover:bg-white/20 md:hidden"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-white/10 bg-[#141418] px-4 py-4 md:hidden">
            <div className="mb-3">
              <LiquidGlassTabBar
                items={tabItems}
                value={activeTabId}
                height={52}
                onChange={(path) => {
                  setMobileOpen(false);
                  navigate(path);
                }}
              />
            </div>
            <div className="flex flex-col gap-2">
              {canAccessTenantDashboard && (
                <Link to="/tenant" onClick={() => setMobileOpen(false)}>
                  <Button variant="secondary" size="sm" className="w-full">
                    Dashboard Promotor
                  </Button>
                </Link>
              )}
              {!isAuthenticated ? (
                <div className="flex gap-2 pt-1">
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button variant="secondary" size="sm" className="w-full">
                      Masuk
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1">
                    <Button size="sm" className="w-full">
                      Daftar
                    </Button>
                  </Link>
                </div>
              ) : (
                <Button variant="secondary" size="sm" onClick={handleLogout} className="w-full">
                  Keluar
                </Button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Seluruh halaman publik konsisten memakai tema gelap Netflix tanpa warna putih */}
      <main className="netflix-theme flex-1 bg-[#0b0b0f] text-zinc-100">
        <Outlet />
      </main>

      <footer className="border-t border-white/10 bg-[#07070a] py-10 text-zinc-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E50914] text-white">
                <Ticket className="h-4 w-4" />
              </span>
              <span className="text-base font-bold text-white">{platformConfig.appName}</span>
            </div>
            <p className="text-xs leading-relaxed text-zinc-400">
              Platform tiket event & hiburan terintegrasi dengan pembayaran otomatis ala KiosTix, kunci stok anti-overselling, dan E-Ticket QR dinamis.
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-bold uppercase tracking-wider text-white">Kategori</p>
            <div className="flex flex-col gap-1.5 text-zinc-400">
              <Link to="/events?category=concert" className="hover:text-white">Konser Musik</Link>
              <Link to="/events?category=festival" className="hover:text-white">Festival</Link>
              <Link to="/events?category=seminar" className="hover:text-white">Seminar & Workshop</Link>
              <Link to="/events?category=exhibition" className="hover:text-white">Pameran & Atraksi</Link>
            </div>
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-bold uppercase tracking-wider text-white">Layanan</p>
            <div className="flex flex-col gap-1.5 text-zinc-400">
              <Link to="/cek-tiket" className="hover:text-white">Cek Pesanan & Struk</Link>
              <Link to="/events" className="hover:text-white">Jelajah Event</Link>
              <Link to="/register" className="hover:text-white">Daftar Promotor (EO)</Link>
            </div>
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-bold uppercase tracking-wider text-white">Pembayaran</p>
            <p className="text-zinc-400">
              Mendukung QRIS, Virtual Account, E-Wallet, dan Kartu Kredit/Debit dengan struk & E-Ticket QR otomatis.
            </p>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-7xl border-t border-white/10 px-4 pt-6 text-center text-xs text-zinc-500 sm:px-6">
          © {new Date().getFullYear()} {platformConfig.appName}. Seluruh hak cipta dilindungi.
        </div>
      </footer>
    </div>
  );
}
