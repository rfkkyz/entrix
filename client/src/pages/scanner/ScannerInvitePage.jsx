import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { QrCode, ShieldCheck } from 'lucide-react';
import { acceptGateInviteRequest } from '../../services/scannerService';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function ScannerInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { selectTenantSlug } = useAuth();

  const token = searchParams.get('token') || '';
  const tenantSlug = searchParams.get('tenant') || '';
  const [staffName, setStaffName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleAccept(e) {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      await acceptGateInviteRequest({ token, staff_name: staffName || undefined });
      if (tenantSlug) {
        selectTenantSlug(tenantSlug);
      }
      await queryClient.invalidateQueries({ queryKey: ['auth-me'] });
      navigate('/scanner', { replace: true });
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Link undangan tidak valid atau sudah kedaluwarsa.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-400">
            <QrCode className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Aktivasi Petugas Gerbang</h1>
            <p className="text-xs text-slate-400">
              Akses Scanner sementara tanpa registrasi akun penuh.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleAccept} className="mt-5 space-y-4">
          <Input
            label={<span className="text-slate-300">Nama Petugas (Opsional)</span>}
            placeholder="Masukkan nama Anda di gerbang"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className="border-slate-700 bg-slate-950 text-white"
          />

          <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={loading || !token}>
            {loading ? 'Mengaktifkan...' : 'Aktifkan & Buka Scanner'}
          </Button>
        </form>

        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          Akses ini otomatis kedaluwarsa setelah event selesai dan tidak bisa melihat data penjualan.
        </p>
      </div>
    </div>
  );
}
