import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Tag } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  createTenantPromo,
  fetchTenantPromos,
  updateTenantPromo,
} from '../../services/checkoutService';
import { fetchTenantEvents } from '../../services/eventService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function TenantPromosPage() {
  const { activeTenantSlug } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const promosQuery = useQuery({
    queryKey: ['tenant-promos', activeTenantSlug],
    queryFn: () => fetchTenantPromos(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const eventsQuery = useQuery({
    queryKey: ['tenant-events', activeTenantSlug],
    queryFn: () => fetchTenantEvents(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const { register, handleSubmit, reset } = useForm({
    defaultValues: { discount_type: 'percent', quota: 100, min_order_amount: 0 },
  });

  const createMutation = useMutation({
    mutationFn: (values) => createTenantPromo(activeTenantSlug, values),
    onSuccess: () => {
      setErrorMsg('');
      setFeedback('Kode promo baru berhasil dibuat.');
      reset({ code: '', discount_type: 'percent', discount_value: '', quota: 100, min_order_amount: 0 });
      queryClient.invalidateQueries({ queryKey: ['tenant-promos', activeTenantSlug] });
    },
    onError: (err) => {
      setFeedback('');
      setErrorMsg(err.response?.data?.message || 'Gagal membuat kode promo.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ promoId, is_active }) =>
      updateTenantPromo(activeTenantSlug, promoId, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-promos', activeTenantSlug] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Kode Promo & Voucher</h1>
        <p className="text-sm text-slate-500">
          Buat diskon persentase atau nominal dengan batas kuota per event atau seluruh event Anda.
        </p>
      </div>

      <Card title="Buat Kode Promo">
        {feedback && (
          <div className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{feedback}</div>
        )}
        {errorMsg && (
          <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorMsg}</div>
        )}

        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="grid gap-4 sm:grid-cols-3">
          <Input label="Kode Promo" placeholder="DISKON20" {...register('code', { required: true })} />
          <div className="space-y-1">
            <label className="block text-sm font-medium text-slate-700">Tipe Diskon</label>
            <select
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              {...register('discount_type')}
            >
              <option value="percent">Persentase (%)</option>
              <option value="fixed">Nominal Tetap (IDR)</option>
            </select>
          </div>
          <Input label="Nilai Diskon" type="number" {...register('discount_value', { required: true })} />
          <Input label="Maks Potongan (Opsional)" type="number" {...register('max_discount_amount')} />
          <Input label="Minimal Transaksi (IDR)" type="number" {...register('min_order_amount')} />
          <Input label="Kuota Pemakaian" type="number" {...register('quota', { required: true })} />
          <div className="space-y-1 sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">Berlaku untuk Event (Opsional)</label>
            <select
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              {...register('event_id')}
            >
              <option value="">Semua Event Organisasi Ini</option>
              {eventsQuery.data?.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.title}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button type="submit" className="w-full" disabled={createMutation.isPending}>
              <Tag className="h-4 w-4" />
              Simpan Promo
            </Button>
          </div>
        </form>
      </Card>

      <Card title="Daftar Promo">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4">Kode</th>
                <th className="py-2 pr-4">Diskon</th>
                <th className="py-2 pr-4">Event</th>
                <th className="py-2 pr-4">Terpakai</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {promosQuery.data?.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-4 font-mono font-bold text-indigo-700">{p.code}</td>
                  <td className="py-3 pr-4">
                    {p.discount_type === 'percent'
                      ? `${p.discount_value}%`
                      : `Rp ${Number(p.discount_value).toLocaleString('id-ID')}`}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600">
                    {p.event?.title || 'Semua Event'}
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    {p.used_count} / {p.quota}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge color={p.is_active ? 'emerald' : 'slate'}>
                      {p.is_active ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </td>
                  <td className="py-3">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        toggleMutation.mutate({ promoId: p.id, is_active: !p.is_active })
                      }
                    >
                      {p.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
