import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Ticket } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchTenantEvents } from '../../services/eventService';
import { fetchLiveCheckInStats } from '../../services/scannerService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function TenantCheckInLivePage() {
  const { activeTenantSlug } = useAuth();
  const [selectedEventId, setSelectedEventId] = useState('');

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

  const statsQuery = useQuery({
    queryKey: ['tenant-checkin-live', activeTenantSlug, selectedEventId],
    queryFn: () => fetchLiveCheckInStats(activeTenantSlug, selectedEventId),
    enabled: Boolean(activeTenantSlug && selectedEventId),
    refetchInterval: 5000,
  });

  const data = statsQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Check-in Live</h1>
          <p className="text-sm text-slate-500">
            Pantau arus masuk per gerbang secara real-time (otomatis refresh setiap 5 detik).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {eventsQuery.data?.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={() => statsQuery.refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Sudah Check-in</p>
                  <p className="text-2xl font-bold text-emerald-700">{data.summary.checkedInCount}</p>
                </div>
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Belum Datang</p>
                  <p className="text-2xl font-bold text-slate-900">{data.summary.remainingNotCheckedIn}</p>
                </div>
                <Clock className="h-6 w-6 text-indigo-500" />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Gelang Ditukar</p>
                  <p className="text-2xl font-bold text-indigo-700">{data.summary.wristbandRedeemedCount}</p>
                </div>
                <Ticket className="h-6 w-6 text-indigo-500" />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">Konflik Offline</p>
                  <p className="text-2xl font-bold text-rose-600">{data.summary.conflictsCount}</p>
                </div>
                <AlertTriangle className="h-6 w-6 text-rose-500" />
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Jumlah Masuk per Gerbang">
              <div className="space-y-2">
                {data.perGateStats.map((g) => (
                  <div
                    key={g.gateId}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                  >
                    <span>
                      <strong>{g.gateName}</strong>{' '}
                      <Badge color="slate">{g.gateType}</Badge>
                    </span>
                    <span className="font-bold text-indigo-700">{g.validCount} scan valid</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Laju Masuk per Menit">
              {data.velocityPerMinute.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada scan valid tercatat.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {data.velocityPerMinute.map((v) => (
                    <div key={v.minute} className="flex items-center gap-3">
                      <span className="w-28 font-mono text-slate-500">{v.minute.replace('T', ' ')}</span>
                      <div className="flex-1 rounded bg-slate-100">
                        <div
                          className="h-4 rounded bg-indigo-600 text-right text-[10px] leading-4 text-white px-1"
                          style={{ width: `${Math.min(100, v.count * 12)}%` }}
                        >
                          {v.count}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card title="Riwayat Scan Terbaru">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">Kode Tiket</th>
                    <th className="py-2 pr-3">Gerbang</th>
                    <th className="py-2 pr-3">Aksi</th>
                    <th className="py-2 pr-3">Hasil</th>
                    <th className="py-2">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-3 text-slate-500">
                        {new Date(l.scanned_at).toLocaleTimeString('id-ID')}
                        {l.is_offline_scan ? ' (Offline)' : ''}
                      </td>
                      <td className="py-2 pr-3 font-mono font-semibold">{l.ticket_code || '-'}</td>
                      <td className="py-2 pr-3">{l.gate?.name}</td>
                      <td className="py-2 pr-3">{l.action}</td>
                      <td className="py-2 pr-3">
                        <Badge
                          color={
                            l.result === 'valid'
                              ? 'emerald'
                              : l.result === 'already_used' || l.result === 'conflict'
                                ? 'amber'
                                : 'rose'
                          }
                        >
                          {l.result}
                        </Badge>
                      </td>
                      <td className="py-2 text-slate-600">{l.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
