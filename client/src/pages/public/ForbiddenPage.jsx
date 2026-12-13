import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export function ForbiddenPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <ShieldAlert className="h-12 w-12 text-rose-500" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">Akses Ditolak (403)</h1>
      <p className="mt-2 text-sm text-slate-600">
        Akun Anda tidak memiliki izin (permission) untuk membuka halaman atau tenant ini.
      </p>
      <div className="mt-6">
        <Link to="/">
          <Button variant="secondary">Kembali ke Beranda</Button>
        </Link>
      </div>
    </div>
  );
}
