import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import QRCode from 'qrcode';
import { Copy, DoorOpen, QrCode, UserPlus, Ban } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchTenantEvents } from '../../services/eventService';
import {
  createEventGate,
  inviteGateStaff,
  fetchEventGates,
  revokeGateAssignment,
} from '../../services/scannerService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function TenantGatesPage() {
  const { activeTenantSlug } = useAuth();
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [generatedInvite, setGeneratedInvite] = useState(null);
  const [inviteQrDataUrl, setInviteQrDataUrl] = useState('');

  const eventsQuery = useQuery({
    queryKey: ['tenant-events', activeTenantSlug],
    queryFn: () => fetchTenantEvents(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  useEffect(() => {
    if (eventsQuery.data?.length > 0 && !selectedEventId) {
      setSelectedEventId(String(eventsQuery.data[0].id));
    }
  }, [eventsQuery.data, selectedEventId]);

  const gatesQuery = useQuery({
    queryKey: ['tenant-event-gates', activeTenantSlug, selectedEventId],
    queryFn: () => fetchEventGates(activeTenantSlug, selectedEventId),
    enabled: Boolean(activeTenantSlug && selectedEventId),
  });

  const gateForm = useForm({ defaultValues: { gate_type: 'entry', allow_reentry: false } });
  const inviteForm = useForm();

  const createGateMutation = useMutation({
    mutationFn: (values) => createEventGate(activeTenantSlug, selectedEventId, values),
    onSuccess: () => {
      gateForm.reset({ name: '', gate_type: 'entry', allow_reentry: false });
      queryClient.invalidateQueries({ queryKey: ['tenant-event-gates', activeTenantSlug, selectedEventId] });
    },
  });

  const inviteMutation = useMutation({
    mutationFn: (values) => inviteGateStaff(activeTenantSlug, selectedEventId, values),
    onSuccess: async (res) => {
      inviteForm.reset({ staff_name: '', gate_id: '' });
      setGeneratedInvite(res);
      const qrUrl = await QRCode.toDataURL(res.inviteUrl, { width: 200, margin: 1 });
      setInviteQrDataUrl(qrUrl);
      queryClient.invalidateQueries({ queryKey: ['tenant-event-gates', activeTenantSlug, selectedEventId] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (assignmentId) => revokeGateAssignment(activeTenantSlug, assignmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-event-gates', activeTenantSlug, selectedEventId] });
    },
  });

  const gates = gatesQuery.data?.gates || [];
  const assignments = gatesQuery.data?.assignments || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Gerbang & Petugas Scanner</h1>
          <p className="text-sm text-slate-500">
            Atur pintu masuk, penukaran gelang, re-entry, serta undang petugas lewat link/QR sekali pakai.
          </p>
        </div>
        <select
          value={selectedEventId}
          onChange={(e) => {
            setSelectedEventId(e.target.value);
            setGeneratedInvite(null);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
        >
          {eventsQuery.data?.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Tambah Gerbang Check-in">
          <form
            onSubmit={gateForm.handleSubmit((v) => createGateMutation.mutate(v))}
            className="space-y-3"
          >
            <Input
              label="Nama Gerbang"
              placeholder="Contoh: Pintu Masuk Utama A / Booth Gelang"
              {...gateForm.register('name', { required: true })}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-sm font-medium text-slate-700">Tipe Gerbang</label>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  {...gateForm.register('gate_type')}
                >
                  <option value="entry">Pintu Masuk (Entry)</option>
                  <option value="wristband_redeem">Penukaran Gelang (Redeem)</option>
                  <option value="re_entry">Masuk-Keluar (Re-entry)</option>
                </select>
              </div>
              <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" {...gateForm.register('allow_reentry')} />
                Izinkan Re-Entry (Masuk-Keluar)
              </label>
            </div>
            <Button type="submit" disabled={!selectedEventId || createGateMutation.isPending}>
              <DoorOpen className="h-4 w-4" />
              Tambah Gerbang
            </Button>
          </form>

          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
            {gates.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">{g.name}</p>
                  <p className="text-xs text-slate-500">
                    Tipe: {g.gate_type} {g.allow_reentry ? '• Re-entry aktif' : ''}
                  </p>
                </div>
                <Badge color={g.is_active ? 'emerald' : 'slate'}>
                  {g.is_active ? 'Aktif' : 'Nonaktif'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Undang Gate Staff via Link / QR">
          <form
            onSubmit={inviteForm.handleSubmit((v) => inviteMutation.mutate(v))}
            className="space-y-3"
          >
            <Input
              label="Nama Petugas Gerbang"
              placeholder="Contoh: Petugas Pintu Utara"
              {...inviteForm.register('staff_name', { required: true })}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Gerbang Tugas (Opsional)</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...inviteForm.register('gate_id')}
              >
                <option value="">Semua Gerbang Event Ini</option>
                {gates.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" variant="secondary" disabled={!selectedEventId || inviteMutation.isPending}>
              <UserPlus className="h-4 w-4" />
              Buat Link & QR Undangan
            </Button>
          </form>

          {generatedInvite && (
            <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
              <p className="font-bold text-emerald-900">
                Undangan Siap! Berlaku sampai:{' '}
                {new Date(generatedInvite.assignment.expires_at).toLocaleString('id-ID')}
              </p>
              {inviteQrDataUrl && (
                <img
                  src={inviteQrDataUrl}
                  alt="QR Undangan Gate Staff"
                  className="mx-auto h-36 w-36 rounded-lg border border-emerald-200 bg-white p-1"
                />
              )}
              <div className="flex gap-2">
                <input
                  readOnly
                  value={generatedInvite.inviteUrl}
                  className="flex-1 rounded border border-emerald-200 bg-white px-2 py-1 font-mono text-[11px]"
                />
                <Button
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(generatedInvite.inviteUrl)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin
                </Button>
              </div>
            </div>
          )}

          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-slate-500">Daftar Petugas Undangan</p>
            {assignments.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    <QrCode className="mr-1 inline h-3.5 w-3.5 text-indigo-500" />
                    {a.staff_name}
                  </p>
                  <p className="text-slate-500">
                    {a.gate?.name || 'Semua Gerbang'} • Exp:{' '}
                    {new Date(a.expires_at).toLocaleDateString('id-ID')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge color={a.status === 'active' ? 'emerald' : a.status === 'invited' ? 'amber' : 'rose'}>
                    {a.status}
                  </Badge>
                  {['invited', 'active'].includes(a.status) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => revokeMutation.mutate(a.id)}
                      title="Cabut akses"
                    >
                      <Ban className="h-3.5 w-3.5 text-rose-600" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
