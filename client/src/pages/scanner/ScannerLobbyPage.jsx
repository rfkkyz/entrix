import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  CloudOff,
  Download,
  RefreshCw,
  Search,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  downloadOfflineBundle,
  fetchScannerEvents,
  scanTicketRequest,
  searchScannerManual,
  syncOfflineScansRequest,
} from '../../services/scannerService';
import {
  getOfflineBundleMeta,
  getOrCreateDeviceUid,
  listPendingScans,
  markScansSynced,
  saveOfflineBundleToDexie,
  searchOfflineTicketsDexie,
  validateAndQueueOfflineScan,
} from '../../utils/scannerDb';
import { Button } from '../../components/ui/Button';

function playFeedbackTone(type) {
  try {
    if (navigator.vibrate) {
      navigator.vibrate(type === 'valid' ? 140 : [110, 60, 110]);
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type === 'valid' ? 'sine' : 'square';
    osc.frequency.value = type === 'valid' ? 880 : 240;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    osc.start();
    osc.stop(ctx.currentTime + (type === 'valid' ? 0.16 : 0.28));
  } catch {
    // Abaikan jika browser memblokir audio otomatis
  }
}

export function ScannerLobbyPage() {
  const { activeTenantSlug, tenantMemberships, selectTenantSlug } = useAuth();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [selectedGateId, setSelectedGateId] = useState('');
  const [scanAction, setScanAction] = useState('checkin');
  const [qrInput, setQrInput] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [manualResults, setManualResults] = useState([]);
  const [scanFeedback, setScanFeedback] = useState(null);

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [forceOffline, setForceOffline] = useState(false);
  const [offlineMeta, setOfflineMeta] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncReport, setSyncReport] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);

  const html5QrRef = useRef(null);
  const lastScanRef = useRef({ code: '', time: 0 });
  const effectiveOnline = isOnline && !forceOffline;

  const eventsQuery = useQuery({
    queryKey: ['scanner-events', activeTenantSlug],
    queryFn: () => fetchScannerEvents(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const events = eventsQuery.data || [];
  const activeEvent = useMemo(
    () => events.find((e) => String(e.id) === String(selectedEventId)) || events[0] || null,
    [events, selectedEventId]
  );

  const gates = activeEvent?.gates || [];
  const activeGate = useMemo(
    () => gates.find((g) => String(g.id) === String(selectedGateId)) || gates[0] || null,
    [gates, selectedGateId]
  );

  useEffect(() => {
    if (activeEvent && !selectedEventId) {
      setSelectedEventId(String(activeEvent.id));
    }
  }, [activeEvent, selectedEventId]);

  useEffect(() => {
    if (activeGate && !selectedGateId) {
      setSelectedGateId(String(activeGate.id));
      if (activeGate.gate_type === 'wristband_redeem') {
        setScanAction('wristband_redeem');
      } else {
        setScanAction('checkin');
      }
    }
  }, [activeGate, selectedGateId]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  async function refreshOfflineStats(eventId) {
    if (!eventId) return;
    const [meta, pending] = await Promise.all([
      getOfflineBundleMeta(eventId),
      listPendingScans(eventId),
    ]);
    setOfflineMeta(meta || null);
    setPendingCount(pending.length);
  }

  useEffect(() => {
    if (activeEvent?.id) {
      refreshOfflineStats(activeEvent.id);
    }
  }, [activeEvent?.id]);

  // Cleanup kamera saat komponen unmount
  useEffect(() => {
    return () => {
      if (html5QrRef.current?.isScanning) {
        html5QrRef.current.stop().catch(() => {});
      }
    };
  }, []);

  async function handleDownloadOffline() {
    if (!activeEvent) return;
    const bundle = await downloadOfflineBundle(activeTenantSlug, activeEvent.id);
    await saveOfflineBundleToDexie(bundle);
    await refreshOfflineStats(activeEvent.id);
    setScanFeedback({
      result: 'valid',
      message: `Data offline siap: ${bundle.tickets.length} tiket disimpan di perangkat (IndexedDB).`,
    });
  }

  async function handleSyncPending() {
    if (!activeEvent || !activeGate) return;
    const pending = await listPendingScans(activeEvent.id);
    if (pending.length === 0) return;

    const res = await syncOfflineScansRequest(activeTenantSlug, {
      event_id: activeEvent.id,
      gate_id: activeGate.id,
      device_uid: getOrCreateDeviceUid(),
      device_name: navigator.userAgent.slice(0, 80),
      scans: pending,
    });
    await markScansSynced(pending.map((p) => p.clientScanId));
    await refreshOfflineStats(activeEvent.id);
    setSyncReport(res);
  }

  async function processScanInput({ qrString = null, ticketCode = null, manualLookup = false }) {
    if (!activeEvent || !activeGate) return;

    const dedupKey = qrString || ticketCode || '';
    const now = Date.now();
    if (dedupKey && lastScanRef.current.code === dedupKey && now - lastScanRef.current.time < 2500) {
      return;
    }
    lastScanRef.current = { code: dedupKey, time: now };

    try {
      let outcome;
      if (effectiveOnline) {
        outcome = await scanTicketRequest(activeTenantSlug, {
          event_id: activeEvent.id,
          gate_id: activeGate.id,
          qr_string: qrString,
          ticket_code: ticketCode,
          action: scanAction,
          manual_lookup: manualLookup,
        });
      } else {
        outcome = await validateAndQueueOfflineScan({
          eventId: activeEvent.id,
          gate: activeGate,
          qrString,
          ticketCode,
          action: scanAction,
          manualLookup,
        });
        await refreshOfflineStats(activeEvent.id);
      }

      setScanFeedback(outcome);
      playFeedbackTone(outcome.result === 'valid' ? 'valid' : 'error');
    } catch (err) {
      setScanFeedback({
        result: 'invalid',
        message: err.response?.data?.message || 'Gagal memproses scan tiket.',
      });
      playFeedbackTone('error');
    }
  }

  async function toggleCamera() {
    if (cameraActive) {
      if (html5QrRef.current?.isScanning) {
        await html5QrRef.current.stop();
      }
      setCameraActive(false);
      return;
    }

    try {
      if (!html5QrRef.current) {
        html5QrRef.current = new Html5Qrcode('scanner-camera-region');
      }
      await html5QrRef.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          processScanInput({ qrString: decodedText });
        },
        () => {}
      );
      setCameraActive(true);
    } catch {
      setScanFeedback({
        result: 'invalid',
        message: 'Kamera tidak tersedia atau izin kamera ditolak. Gunakan input QR / pencarian manual.',
      });
    }
  }

  async function handleManualSearch(e) {
    e.preventDefault();
    if (!activeEvent || manualQuery.trim().length < 2) return;
    if (effectiveOnline) {
      const res = await searchScannerManual(activeTenantSlug, activeEvent.id, manualQuery.trim());
      setManualResults(res);
    } else {
      const res = await searchOfflineTicketsDexie(activeEvent.id, manualQuery.trim());
      setManualResults(res);
    }
  }

  const bannerStyle =
    scanFeedback?.result === 'valid'
      ? 'border-emerald-500 bg-emerald-950/90 text-emerald-100'
      : scanFeedback?.result === 'already_used' || scanFeedback?.result === 'conflict'
        ? 'border-amber-500 bg-amber-950/90 text-amber-100'
        : 'border-rose-500 bg-rose-950/90 text-rose-100';

  return (
    <div className="space-y-4 py-2">
      {/* Status Koneksi & Pengelola */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900 p-3">
        <div className="flex items-center gap-2 text-xs">
          {effectiveOnline ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
              <Wifi className="h-3.5 w-3.5" />
              Mode Online
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
              <CloudOff className="h-3.5 w-3.5" />
              Mode Offline (IndexedDB)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setForceOffline((v) => !v)}
          className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
        >
          {forceOffline ? 'Kembali Online' : 'Simulasi Offline'}
        </button>
      </div>

      {/* Pilih Organisasi / Event / Gerbang */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-4">
        {tenantMemberships.length > 1 && (
          <select
            value={activeTenantSlug}
            onChange={(e) => {
              selectTenantSlug(e.target.value);
              setSelectedEventId('');
              setSelectedGateId('');
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            {tenantMemberships.map((m) => (
              <option key={m.id} value={m.tenant.slug}>
                {m.tenant.name}
              </option>
            ))}
          </select>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Event Aktif</label>
            <select
              value={activeEvent?.id || ''}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                setSelectedGateId('');
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Gerbang</label>
            <select
              value={activeGate?.id || ''}
              onChange={(e) => {
                setSelectedGateId(e.target.value);
                const g = gates.find((x) => String(x.id) === e.target.value);
                if (g?.gate_type === 'wristband_redeem') setScanAction('wristband_redeem');
                else setScanAction('checkin');
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              {gates.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.gate_type})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] text-slate-400">Mode Aksi Scan</label>
          <select
            value={scanAction}
            onChange={(e) => setScanAction(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="checkin">Check-in Masuk Utama</option>
            <option value="wristband_redeem">Penukaran Gelang (Redeem)</option>
            <option value="reentry_out">Re-entry Keluar Sementara</option>
            <option value="reentry_in">Re-entry Masuk Kembali</option>
          </select>
        </div>
      </div>

      {/* Hasil Scan Layar Penuh */}
      {scanFeedback && (
        <div className={`rounded-2xl border-2 p-4 shadow-lg ${bannerStyle}`}>
          <div className="flex items-start gap-3">
            {scanFeedback.result === 'valid' ? (
              <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-400" />
            ) : scanFeedback.result === 'already_used' || scanFeedback.result === 'conflict' ? (
              <AlertTriangle className="h-7 w-7 shrink-0 text-amber-400" />
            ) : (
              <XCircle className="h-7 w-7 shrink-0 text-rose-400" />
            )}
            <div className="space-y-1 text-sm">
              <p className="font-bold">{scanFeedback.message}</p>
              {scanFeedback.ticket && (
                <p className="text-xs opacity-85">
                  {scanFeedback.ticket.ticket_code} • {scanFeedback.ticket.holder_name} (
                  {scanFeedback.ticket.ticket_type_name})
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Kamera Scanner & Input String QR */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">Pemindai Kamera QR</span>
          <Button
            size="sm"
            variant={cameraActive ? 'danger' : 'primary'}
            onClick={toggleCamera}
            disabled={!activeGate}
          >
            {cameraActive ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            {cameraActive ? 'Matikan Kamera' : 'Buka Kamera HP'}
          </Button>
        </div>

        <div
          id="scanner-camera-region"
          className={`overflow-hidden rounded-xl bg-slate-950 ${cameraActive ? 'min-h-[220px]' : 'hidden'}`}
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (qrInput.trim()) {
              processScanInput({ qrString: qrInput.trim() });
              setQrInput('');
            }
          }}
          className="flex gap-2"
        >
          <input
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="Paste payload QR (ENTRIX-D1:...) atau kode ENT-..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <Button type="submit" size="sm" disabled={!activeGate}>
            Scan
          </Button>
        </form>
      </div>

      {/* Mode Offline IndexedDB & Sinkronisasi */}
      <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-200">Data Offline (IndexedDB Dexie)</p>
            <p className="text-[11px] text-slate-400">
              {offlineMeta
                ? `${offlineMeta.ticketCount} tiket tersimpan (${new Date(
                    offlineMeta.downloadedAt
                  ).toLocaleTimeString('id-ID')})`
                : 'Belum mengunduh data tiket offline'}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={handleDownloadOffline}
            disabled={!activeEvent || !effectiveOnline}
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Offline
          </Button>
        </div>

        {pendingCount > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-amber-950/60 px-3 py-2 text-amber-200">
            <span>{pendingCount} hasil scan offline menunggu sinkronisasi</span>
            <Button
              size="sm"
              onClick={handleSyncPending}
              disabled={!effectiveOnline}
              className="bg-amber-600 hover:bg-amber-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sinkron
            </Button>
          </div>
        )}

        {syncReport && (
          <div className="rounded-lg bg-slate-950 p-2.5 text-[11px]">
            <p className="text-emerald-400">
              Tersinkron: {syncReport.syncedCount} scan • Konflik: {syncReport.conflictsCount}
            </p>
            {syncReport.conflicts?.map((c) => (
              <p key={c.clientScanId} className="mt-1 text-rose-400">
                ⚠ {c.message}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Pencarian Manual (Pengunjung HP Mati) */}
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
        <p className="text-xs font-semibold text-slate-300">
          Pencarian Manual (HP Pengunjung Mati / Verifikasi Identitas)
        </p>
        <form onSubmit={handleManualSearch} className="flex gap-2">
          <input
            value={manualQuery}
            onChange={(e) => setManualQuery(e.target.value)}
            placeholder="Cari nama, email, kode tiket, atau ORD-..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <Button type="submit" size="sm" variant="secondary">
            <Search className="h-3.5 w-3.5" />
          </Button>
        </form>

        {manualResults.length > 0 && (
          <div className="space-y-2">
            {manualResults.map((t) => (
              <div
                key={t.ticket_code}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-white">{t.holder_name}</p>
                  <p className="font-mono text-[11px] text-emerald-400">
                    {t.ticket_code} • {t.ticketType?.name || t.ticket_type_name}
                  </p>
                  {t.holder_id_number_masked && (
                    <p className="text-[11px] text-slate-400">NIK: {t.holder_id_number_masked}</p>
                  )}
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    processScanInput({ ticketCode: t.ticket_code, manualLookup: true })
                  }
                >
                  Check-in
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
