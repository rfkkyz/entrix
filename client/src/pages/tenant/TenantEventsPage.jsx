import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Calendar, Edit3, Send, ExternalLink, AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { fetchTenantEvents, submitTenantEventReview } from '../../services/eventService';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

const STATUS_BADGES = {
  draft: { label: 'Draft', color: 'slate' },
  pending_review: { label: 'Menunggu Review', color: 'amber' },
  published: { label: 'Tayang', color: 'emerald' },
  sales_closed: { label: 'Penjualan Ditutup', color: 'indigo' },
  completed: { label: 'Selesai', color: 'slate' },
  cancelled: { label: 'Dibatalkan', color: 'rose' },
};

export function TenantEventsPage() {
  const { activeTenantSlug } = useAuth();
  const queryClient = useQueryClient();
  const [actionMsg, setActionMsg] = useState('');
  const [actionErr, setActionErr] = useState('');

  const eventsQuery = useQuery({
    queryKey: ['tenant-events', activeTenantSlug],
    queryFn: () => fetchTenantEvents(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const submitReviewMutation = useMutation({
    mutationFn: (eventId) => submitTenantEventReview(activeTenantSlug, eventId),
    onSuccess: () => {
      setActionErr('');
      setActionMsg('Event berhasil diajukan ke antrean moderasi platform.');
      queryClient.invalidateQueries({ queryKey: ['tenant-events', activeTenantSlug] });
    },
    onError: (err) => {
      setActionMsg('');
      setActionErr(err.response?.data?.message || 'Gagal mengajukan review event.');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kelola Event</h1>
          <p className="text-sm text-slate-500">
            Buat event, atur jadwal sesi, upload poster 1200×630, dan kelola kategori tiket.
          </p>
        </div>
        <Link to="/tenant/events/new">
          <Button>
            <Plus className="h-4 w-4" />
            Buat Event Baru
          </Button>
        </Link>
      </div>

      {actionMsg && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {actionMsg}
        </div>
      )}
      {actionErr && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {actionErr}
        </div>
      )}

      {eventsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Memuat daftar event...</p>
      ) : eventsQuery.data?.length === 0 ? (
        <Card>
          <div className="py-10 text-center">
            <Calendar className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">Belum ada event dibuat.</p>
            <Link to="/tenant/events/new" className="mt-4 inline-block">
              <Button size="sm">Buat Event Pertama</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4">
          {eventsQuery.data?.map((ev) => {
            const badge = STATUS_BADGES[ev.status] || { label: ev.status, color: 'slate' };
            const totalQuota = (ev.ticketTypes || []).reduce((sum, t) => sum + Number(t.quota), 0);

            return (
              <Card key={ev.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex gap-4">
                    <img
                      src={ev.og_image_url || ev.poster_url || '/favicon.svg'}
                      alt={ev.title}
                      className="h-20 w-32 rounded-lg border border-slate-200 object-cover bg-slate-100"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{ev.title}</h2>
                        <Badge color={badge.color}>{badge.label}</Badge>
                        <Badge color="indigo">{ev.category}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {ev.venue ? `${ev.venue.name}, ${ev.venue.city}` : 'Event Online'} •{' '}
                        {ev.sessions?.length || 0} sesi • {ev.ticketTypes?.length || 0} kategori tiket (Total kuota: {totalQuota})
                      </p>
                      {ev.rejection_reason && (
                        <p className="text-xs font-medium text-rose-600">
                          Catatan Moderasi: {ev.rejection_reason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/tenant/events/${ev.id}/edit`}>
                      <Button variant="secondary" size="sm">
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit & Tiket
                      </Button>
                    </Link>

                    {ev.status === 'draft' && (
                      <Button
                        size="sm"
                        onClick={() => submitReviewMutation.mutate(ev.id)}
                        disabled={submitReviewMutation.isPending}
                      >
                        <Send className="h-3.5 w-3.5" />
                        Ajukan Review
                      </Button>
                    )}

                    {ev.status === 'published' && (
                      <Link to={`/event/${ev.slug}`}>
                        <Button variant="ghost" size="sm">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Lihat Publik
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
