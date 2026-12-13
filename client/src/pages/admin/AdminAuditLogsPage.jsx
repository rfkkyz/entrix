import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAdminAuditLogs } from '../../services/adminService';
import { api } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function AdminAuditLogsPage() {
  const [verifyResult, setVerifyResult] = useState(null);
  const [anomalyResult, setAnomalyResult] = useState(null);

  const logsQuery = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => fetchAdminAuditLogs({ limit: 50 }),
  });

  async function handleVerifyChain() {
    const res = await api.get('/admin/audit-logs/verify');
    setVerifyResult(res.data.data);
  }

  async function handleCheckAnomalies() {
    const res = await api.get('/admin/audit-logs/anomalies');
    setAnomalyResult(res.data.data);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit Log Platform</h1>
          <p className="text-sm text-slate-500">
            Rekam jejak berantai SHA-256 (tamper-evident) seluruh aksi penting.
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" onClick={handleVerifyChain}>
            Verifikasi Hash-Chain
          </Button>
          <Button type="button" variant="secondary" onClick={handleCheckAnomalies}>
            Deteksi Anomali
          </Button>
        </div>
      </div>

      {verifyResult && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            verifyResult.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {verifyResult.valid
            ? `Rantai hash SHA-256 VALID (${verifyResult.totalChecked} entri diperiksa, 0 manipulasi).`
            : `PERINGATAN: Rantai hash rusak pada ID: ${verifyResult.brokenIds.join(', ')}`}
        </div>
      )}

      {anomalyResult && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Anomali 24 jam terakhir: {anomalyResult.suspiciousIps.length} IP mencurigakan,{' '}
          {anomalyResult.recentCancellations} pembatalan pesanan.
        </div>
      )}

      <Card>
        {logsQuery.isLoading ? (
          <p className="text-sm text-slate-500">Memuat audit log...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Waktu</th>
                  <th className="py-2 pr-3">Aksi</th>
                  <th className="py-2 pr-3">Aktor</th>
                  <th className="py-2 pr-3">Tenant</th>
                  <th className="py-2">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logsQuery.data?.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-3 text-slate-500">
                      {new Date(log.createdAt).toLocaleString('id-ID')}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge color="indigo">{log.action}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800">
                      {log.actor ? `${log.actor.name} (${log.actor.email})` : 'Sistem'}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {log.tenant ? log.tenant.slug : '-'}
                    </td>
                    <td className="py-2.5 font-mono text-slate-500">{log.ip_address || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
