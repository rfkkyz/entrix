import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Star, XCircle } from 'lucide-react';
import { fetchAdminEventsQueue, moderateAdminEvent } from '../../services/eventService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const eventsQuery = useQuery({
    queryKey: ['admin-events', statusFilter],
    queryFn: () => fetchAdminEventsQueue(statusFilter),
  });

  const moderateMutation = useMutation({
    mutationFn: ({ eventId, payload }) => moderateAdminEvent(eventId, payload),
    onSuccess: () => {
      setErrorMsg('');
      setFeedback('Status moderasi event berhasil diperbarui.');
      queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      queryClient.invalidateQueries({ queryKey: ['admin-summary'] });
    },
    onError: (err) => {
      setFeedback('');
      setErrorMsg(err.response?.data?.message || 'Gagal memproses moderasi.');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Moderasi Event</h1>
          <p className="text-sm text-slate-500">
            Review event yang diajukan oleh penyelenggara sebelum resmi tayang di marketplace ENTRIX.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Semua Status</option>
          <option value="pending_review">Menunggu Review</option>
          <option value="published">Tayang</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{feedback}</div>
      )}
      {errorMsg && (
        <div className="rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700">{errorMsg}</div>
      )}

      <div className="space-y-4">
        {eventsQuery.data?.map((ev) => (
          <Card key={ev.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">{ev.title}</h2>
                  <Badge
                    color={
                      ev.status === 'published'
                        ? 'emerald'
                        : ev.status === 'pending_review'
                          ? 'amber'
                          : 'slate'
                    }
                  >
                    {ev.status}
                  </Badge>
                  {ev.is_featured && <Badge color="indigo">Unggulan</Badge>}
                </div>
                <p className="text-xs text-slate-500">
                  EO: <strong>{ev.tenant?.name}</strong> (KYC: {ev.tenant?.kyc_status}) •{' '}
                  {ev.venue ? `${ev.venue.name}, ${ev.venue.city}` : 'Online'} •{' '}
                  {ev.ticketTypes?.length || 0} kategori tiket
                </p>
                <p className="line-clamp-2 text-sm text-slate-600">{ev.description}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {ev.status !== 'published' && (
                  <>
                    <Button
                      size="sm"
                      onClick={() =>
                        moderateMutation.mutate({
                          eventId: ev.id,
                          payload: { decision: 'approve', is_featured: false },
                        })
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Setujui Tayang
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        moderateMutation.mutate({
                          eventId: ev.id,
                          payload: { decision: 'approve', is_featured: true },
                        })
                      }
                    >
                      <Star className="h-4 w-4 text-amber-500" />
                      Tayang + Unggulan
                    </Button>
                  </>
                )}
                {ev.status === 'pending_review' && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      const reason = window.prompt('Alasan penolakan event:') || 'Perlu melengkapi informasi event.';
                      moderateMutation.mutate({
                        eventId: ev.id,
                        payload: { decision: 'reject', rejection_reason: reason },
                      });
                    }}
                  >
                    <XCircle className="h-4 w-4" />
                    Tolak
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
