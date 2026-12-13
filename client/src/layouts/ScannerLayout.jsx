import { Link, Outlet, useNavigate } from 'react-router-dom';
import { QrCode, LogOut, Wifi } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { Button } from '../components/ui/Button';

export function ScannerLayout() {
  const { user, activeTenantSlug, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-emerald-400" />
          <span className="font-semibold tracking-tight">Gate Scanner PWA</span>
          {activeTenantSlug && (
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-emerald-300">
              {activeTenantSlug}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1 text-xs text-emerald-400 sm:inline-flex">
            <Wifi className="h-3.5 w-3.5" />
            Online
          </span>
          <Link to="/" className="text-xs text-slate-300 hover:text-white">
            Beranda
          </Link>
          {user && (
            <Button
              variant="ghost"
              size="sm"
              className="text-slate-300 hover:bg-slate-800 hover:text-white"
              onClick={handleLogout}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col p-4">
        <Outlet />
      </main>
    </div>
  );
}
