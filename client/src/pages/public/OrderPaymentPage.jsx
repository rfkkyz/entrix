import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, Clock, Copy, Download, Printer, QrCode, Receipt, Tv, XCircle } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  fetchOrderDetail,
  getTicketPdfDownloadUrl,
  simulateSandboxPayRequest,
} from '../../services/checkoutService';
import { DynamicTicketQr } from '../../components/DynamicTicketQr';
import { CheckoutStepper } from '../../components/CheckoutStepper';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function OrderPaymentPage() {
  const { orderNumber } = useParams();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [copiedLink, setCopiedLink] = useState(false);

  const urlToken = searchParams.get('token');
  const accessToken =
    urlToken || sessionStorage.getItem(`order_token_${orderNumber}`) || null;

  const [secondsLeft, setSecondsLeft] = useState(null);

  const orderQuery = useQuery({
    queryKey: ['checkout-order', orderNumber, accessToken],
    queryFn: () => fetchOrderDetail(orderNumber, accessToken),
    refetchInterval: (query) =>
      query.state.data?.status === 'pending_payment' ? 5000 : false,
  });

  useEffect(() => {
    if (orderQuery.data?.status !== 'pending_payment' || !orderQuery.data?.expires_at) {
      return undefined;
    }
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(orderQuery.data.expires_at).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [orderQuery.data]);

  const simulateMutation = useMutation({
    mutationFn: (action) => simulateSandboxPayRequest(orderNumber, { action, accessToken }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checkout-order', orderNumber] });
      queryClient.invalidateQueries({ queryKey: ['buyer-my-tickets'] });
    },
  });

  if (orderQuery.isLoading) {
    return <div className="mx-auto max-w-3xl px-4 py-10 text-sm text-slate-500">Memuat pesanan...</div>;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <p className="text-sm text-rose-600">
            Pesanan tidak ditemukan atau akses ditolak.
          </p>
        </Card>
      </div>
    );
  }

  const order = orderQuery.data;
  const payment = order.payments?.[0];
  let instruction = null;
  if (payment?.payment_instruction_json) {
    try {
      instruction = JSON.parse(payment.payment_instruction_json);
    } catch {
      instruction = null;
    }
  }

  const mins = secondsLeft !== null ? String(Math.floor(secondsLeft / 60)).padStart(2, '0') : '00';
  const secs = secondsLeft !== null ? String(secondsLeft % 60).padStart(2, '0') : '00';

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <CheckoutStepper activeStep={order.status === 'paid' ? 4 : 3} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Nomor Pesanan</p>
            <h1 className="text-xl font-extrabold text-slate-900">{order.order_number}</h1>
            <p className="text-sm text-slate-600">{order.event?.title}</p>
          </div>
          <Badge
            color={
              order.status === 'paid'
                ? 'emerald'
                : order.status === 'pending_payment'
                  ? 'amber'
                  : 'rose'
            }
          >
            {order.status === 'paid'
              ? 'LUNAS • E-Tiket Terbit'
              : order.status === 'pending_payment'
                ? 'Menunggu Pembayaran'
                : order.status}
          </Badge>
        </div>
      </Card>

      {order.status === 'pending_payment' && (
        <Card title="Instruksi Pembayaran">
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span className="flex items-center gap-2 font-medium">
                <Clock className="h-4 w-4" />
                Sisa waktu penguncian stok
              </span>
              <span className="font-mono text-lg font-bold">
                {mins}:{secs}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 text-center space-y-3">
              <p className="text-xs uppercase text-slate-500">
                Total yang harus dibayar ({payment?.payment_method?.toUpperCase()})
              </p>
              <p className="text-2xl font-extrabold text-indigo-700">
                Rp {Number(order.total_amount).toLocaleString('id-ID')}
              </p>

              {instruction?.qrisImageDataUrl && (
                <div className="flex flex-col items-center space-y-2 pt-2">
                  <img
                    src={instruction.qrisImageDataUrl}
                    alt="QRIS Pembayaran"
                    className="h-52 w-52 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <p className="text-xs text-slate-600">
                    Scan kode QRIS di atas dengan aplikasi e-wallet atau mobile banking Anda.
                  </p>
                </div>
              )}

              {instruction?.vaNumber && (
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">Nomor Virtual Account {instruction.bank}</p>
                  <p className="font-mono text-xl font-bold text-slate-900">{instruction.vaNumber}</p>
                </div>
              )}

              {instruction?.wallet && (
                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  Selesaikan pembayaran melalui aplikasi <strong>{instruction.wallet}</strong> sebelum batas waktu berakhir.
                </div>
              )}
            </div>

            {payment?.provider === 'sandbox' && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-3">
                <p className="text-xs font-semibold text-indigo-900">
                  Mode Sandbox Lokal — Simulasi Webhook Payment Gateway
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    onClick={() => simulateMutation.mutate('paid')}
                    disabled={simulateMutation.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Simulasi Bayar Lunas
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => simulateMutation.mutate('fail')}
                    disabled={simulateMutation.isPending}
                  >
                    <XCircle className="h-4 w-4" />
                    Batalkan & Kembalikan Stok
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {order.status === 'paid' && (
        <>
          <Card title="Bukti Struk Pembayaran">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Receipt className="h-4 w-4" />
                  Pembayaran Otomatis Terkonfirmasi (LUNAS)
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => window.print()}
                  className="print:hidden"
                >
                  <Printer className="h-4 w-4" />
                  Cetak / Simpan Struk
                </Button>
              </div>

              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-slate-500">No. Struk / Pesanan</p>
                  <p className="font-mono font-bold text-slate-900">{order.order_number}</p>
                </div>
                <div>
                  <p className="text-slate-500">Waktu Lunas</p>
                  <p className="font-semibold text-slate-900">
                    {payment?.paid_at
                      ? new Date(payment.paid_at).toLocaleString('id-ID')
                      : new Date(order.updatedAt || Date.now()).toLocaleString('id-ID')}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Pembeli</p>
                  <p className="font-semibold text-slate-900">{order.buyer_name}</p>
                  <p className="text-slate-600">{order.buyer_email} • {order.buyer_phone}</p>
                </div>
                <div>
                  <p className="text-slate-500">Metode Pembayaran</p>
                  <p className="font-semibold text-slate-900">
                    {(payment?.payment_method || 'qris').toUpperCase()}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 p-4 text-xs">
                {order.items?.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2">
                    <span className="text-slate-700">
                      {item.ticket_name_snapshot || 'Tiket'} × {item.quantity}
                    </span>
                    <span className="font-semibold text-slate-900">
                      Rp {Number(item.subtotal_amount).toLocaleString('id-ID')}
                    </span>
                  </div>
                ))}
                {Number(order.discount_amount) > 0 && (
                  <div className="flex items-center justify-between py-2 text-emerald-700">
                    <span>Diskon Promo</span>
                    <span>-Rp {Number(order.discount_amount).toLocaleString('id-ID')}</span>
                  </div>
                )}
                {Number(order.platform_fee_amount) > 0 && (
                  <div className="flex items-center justify-between py-2 text-slate-600">
                    <span>Biaya Layanan Platform</span>
                    <span>Rp {Number(order.platform_fee_amount).toLocaleString('id-ID')}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-3 text-sm font-bold text-indigo-700">
                  <span>Total Dibayar</span>
                  <span>Rp {Number(order.total_amount).toLocaleString('id-ID')}</span>
                </div>
              </div>
            </div>
          </Card>

          <Card title={`E-Tiket Anda (${order.tickets?.length || 0} Tiket)`}>
            <div className="space-y-4">
              <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
                Pembayaran berhasil! E-tiket juga telah dikirim ke <strong>{order.buyer_email}</strong> & WhatsApp <strong>{order.buyer_phone}</strong>.
              </div>

              {order.event?.streaming_url && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm">
                  <p className="flex items-center gap-1.5 font-semibold text-indigo-900">
                    <Tv className="h-4 w-4" />
                    Akses Live Streaming Eksklusif Pemilik Tiket:
                  </p>
                  <a
                    href={order.event.streaming_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs font-medium text-indigo-700 underline"
                  >
                    {order.event.streaming_url}
                  </a>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {order.tickets?.map((t) => (
                  <div
                    key={t.id}
                    className="space-y-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="font-mono text-sm font-bold text-indigo-700">{t.ticket_code}</p>
                        <p className="text-sm font-semibold text-slate-900">
                          {t.ticketType?.name} — {t.holder_name}
                        </p>
                        <p className="flex items-center gap-1 text-xs text-slate-500">
                          <QrCode className="h-3.5 w-3.5" />
                          Status: {t.status}
                        </p>
                      </div>
                      <a
                        href={getTicketPdfDownloadUrl(t.ticket_code, accessToken)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button variant="secondary" size="sm">
                          <Download className="h-4 w-4" />
                          PDF
                        </Button>
                      </a>
                    </div>

                    {['active', 'checked_in'].includes(t.status) && (
                      <DynamicTicketQr
                        ticketCode={t.ticket_code}
                        accessToken={accessToken}
                        compact
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {isAuthenticated ? (
                  <Link to="/my-tickets">
                    <Button variant="secondary" size="sm">Buka Halaman Tiket Saya</Button>
                  </Link>
                ) : (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await navigator.clipboard.writeText(window.location.href);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      }}
                    >
                      {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      {copiedLink ? 'Link E-Tiket Tersalin!' : 'Salin Link E-Tiket'}
                    </Button>
                    <Link to="/cek-tiket">
                      <Button variant="ghost" size="sm">Cek Pesanan Lain</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
