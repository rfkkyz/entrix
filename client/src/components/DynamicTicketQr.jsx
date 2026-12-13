import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { fetchTicketDynamicQr } from '../services/scannerService';
import { buildDynamicQrBrowser, TOTP_WINDOW_SECONDS } from '../utils/totpBrowser';

/**
 * Menampilkan QR Dinamis berbasis TOTP 30 detik yang berputar otomatis di sisi pembeli
 * untuk mencegah penyalahgunaan screenshot.
 */
export function DynamicTicketQr({ ticketCode, accessToken = null, compact = false }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(TOTP_WINDOW_SECONDS);
  const [qrPayloadText, setQrPayloadText] = useState('');

  const qrQuery = useQuery({
    queryKey: ['ticket-dynamic-qr', ticketCode, accessToken],
    queryFn: () => fetchTicketDynamicQr(ticketCode, accessToken),
    enabled: Boolean(ticketCode),
    staleTime: 60 * 1000,
  });

  const totpSecret = qrQuery.data?.totpSecret;

  useEffect(() => {
    if (!totpSecret || !ticketCode) return undefined;

    let lastWindow = -1;
    let cancelled = false;

    async function tick() {
      const now = Date.now();
      const dynamic = await buildDynamicQrBrowser({
        ticketCode,
        rawSecret: totpSecret,
        timestampMs: now,
      });

      if (cancelled) return;
      setSecondsLeft(dynamic.secondsRemaining);

      if (dynamic.timeWindow !== lastWindow) {
        lastWindow = dynamic.timeWindow;
        setQrPayloadText(dynamic.qrString);
        const url = await QRCode.toDataURL(dynamic.qrString, {
          width: compact ? 180 : 220,
          margin: 1,
          color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        if (!cancelled) {
          setQrDataUrl(url);
        }
      }
    }

    tick();
    const timer = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [totpSecret, ticketCode, compact]);

  if (qrQuery.isLoading) {
    return (
      <div className="flex h-44 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
        Memuat QR Dinamis...
      </div>
    );
  }

  if (qrQuery.isError || !qrDataUrl) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
        Gagal memuat QR Dinamis.
      </div>
    );
  }

  const progressPct = Math.round((secondsLeft / TOTP_WINDOW_SECONDS) * 100);

  return (
    <div className="flex flex-col items-center rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 text-center">
      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
        <ShieldCheck className="h-3.5 w-3.5" />
        QR Dinamis Anti-Screenshot
      </div>

      <img
        src={qrDataUrl}
        alt={`QR Dinamis ${ticketCode}`}
        className={`${compact ? 'h-40 w-40' : 'h-48 w-48'} rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm`}
      />

      <div className="mt-3 w-full max-w-[200px] space-y-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-indigo-600 transition-all duration-1000"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="flex items-center justify-center gap-1 text-[11px] text-slate-600">
          <RefreshCw className="h-3 w-3 text-indigo-600" />
          Berganti otomatis dalam <strong>{secondsLeft}s</strong>
        </p>
      </div>

      <p className="mt-1 max-w-full truncate font-mono text-[10px] text-slate-400">
        {qrPayloadText}
      </p>
    </div>
  );
}
