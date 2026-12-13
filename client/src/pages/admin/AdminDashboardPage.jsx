import { useQuery } from '@tanstack/react-query';
import { Building2, Users, CheckCircle2, Clock, Calendar } from 'lucide-react';
import { fetchAdminSummary } from '../../services/adminService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';

export function AdminDashboardPage() {
  const summaryQuery = useQuery({
    queryKey: ['admin-summary'],
    queryFn: fetchAdminSummary,
  });

  if (summaryQuery.isLoading) {
    return <p className="text-sm text-slate-500">Memuat statistik platform...</p>;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <Card>
        <p className="text-sm text-rose-600">Gagal memuat dashboard Super Admin.</p>
      </Card>
    );
  }

  const { stats, recentAuditLogs } = summaryQuery.data;
  const kpis = [
    { label: 'Total Tenant', value: stats.totalTenants, icon: Building2 },
    { label: 'Event Menunggu Moderasi', value: stats.pendingEventsQueue ?? 0, icon: Calendar },
    { label: 'Antrian Verifikasi KYC', value: stats.pendingKycQueue ?? stats.pendingKycTenants, icon: Clock },
    { label: 'Total Pengguna', value: stats.totalUsers, icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard Super Admin</h1>
        <p className="text-sm text-slate-500">
          Ringkasan operasional seluruh tenant dan aktivitas platform.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{item.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{item.value}</p>
                </div>
                <div className="rounded-lg bg-amber-50 p-2.5 text-amber-600">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card title="Aktivitas Audit Terbaru">
        <div className="space-y-2">
          {recentAuditLogs?.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div>
                <Badge color="indigo" className="mr-2">{log.action}</Badge>
                <span className="font-medium text-slate-800">
                  {log.actor?.name || 'Sistem'}
                </span>
                {log.tenant && (
                  <span className="text-slate-500"> • Tenant: {log.tenant.name}</span>
                )}
              </div>
              <span className="text-slate-400">
                {new Date(log.createdAt).toLocaleString('id-ID')}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
