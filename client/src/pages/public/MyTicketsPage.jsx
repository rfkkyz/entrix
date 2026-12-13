import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Download, QrCode, Ticket, Tv } from 'lucide-react';
import {
  fetchMyTicketsAndOrders,
  getTicketPdfDownloadUrl,
} from '../../services/checkoutService';
import { formatEventDate } from '../../components/EventCard';
import { DynamicTicketQr } from '../../components/DynamicTicketQr';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function MyTicketsPage() {
  const query = useQuery({
    queryKey: ['buyer-my-tickets'],
    queryFn: fetchMyTicketsAndOrders,
  });

  if (query.isLoading) {
    return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-slate-500">Memuat tiket saya...</div>;
  }

  const { tickets = [], orders = [] } = query.data || {};

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tiket Saya & Riwayat Pesanan</h1>
        <p className="text-sm text-slate-500">
          Lihat seluruh e-tiket aktif, unduh PDF, dan pantau status pesanan Anda.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">E-Tiket Aktif ({tickets.length})</h2>
        {tickets.length === 0 ? (
          <Card>
            <div className="py-8 text-center">
              <Ticket className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm text-slate-600">Anda belum memiliki tiket aktif.</p>
              <Link to="/events" className="mt-4 inline-block">
                <Button size="sm">Jelajah Event</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {tickets.map((t) => (
              <Card key={t.id}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-indigo-600">{t.ticket_code}</p>
                      <h3 className="text-base font-bold text-slate-900">{t.event?.title}</h3>
                      <p className="text-xs text-slate-500">{t.ticketType?.name}</p>
                    </div>
                    <Badge color={t.status === 'active' ? 'emerald' : 'slate'}>{t.status}</Badge>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                    <p>
                      <Calendar className="mr-1 inline h-3.5 w-3.5 text-indigo-500" />
                      {formatEventDate(t.event?.sessions?.[0]?.start_at, t.event?.timezone)}
                    </p>
                    <p>Pemegang: <strong>{t.holder_name}</strong></p>
                  </div>

                  {['active', 'checked_in'].includes(t.status) && (
                    <DynamicTicketQr ticketCode={t.ticket_code} compact />
                  )}

                  {t.event?.streaming_url && (
                    <a
                      href={t.event.streaming_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <Tv className="h-3.5 w-3.5" />
                      Buka Link Streaming Acara
                    </a>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <a href={getTicketPdfDownloadUrl(t.ticket_code)} target="_blank" rel="noreferrer">
                      <Button variant="secondary" size="sm">
                        <Download className="h-3.5 w-3.5" />
                        Unduh PDF
                      </Button>
                    </a>
                    {t.order?.order_number && (
                      <Link to={`/checkout/order/${t.order.order_number}`}>
                        <Button variant="ghost" size="sm">Detail Pesanan</Button>
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Riwayat Pesanan ({orders.length})</h2>
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">No. Pesanan</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold">{o.order_number}</td>
                    <td className="py-3 pr-4 text-slate-800">{o.event?.title}</td>
                    <td className="py-3 pr-4 font-medium">
                      Rp {Number(o.total_amount).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        color={
                          o.status === 'paid'
                            ? 'emerald'
                            : o.status === 'pending_payment'
                              ? 'amber'
                              : 'rose'
                        }
                      >
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <Link
                        to={`/checkout/order/${o.order_number}`}
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        Lihat Detail
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </div>
  );
}
