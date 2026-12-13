import { useQuery } from '@tanstack/react-query';
import { Users, Globe, Calendar, Ticket } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchTenantSummary } from '../../services/tenantService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';

export function TenantDashboardPage() {
  const { activeTenantSlug } = useAuth();

  const summaryQuery = useQuery({
    queryKey: ['tenant-summary', activeTenantSlug],
    queryFn: () => fetchTenantSummary(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  if (summaryQuery.isLoading) {
    return <p className="text-sm text-slate-500">Memuat ringkasan penyelenggara...</p>;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <Card>
        <p className="text-sm text-rose-600">
          Gagal memuat data tenant. Pastikan Anda terdaftar sebagai anggota organisasi.
        </p>
      </Card>
    );
  }

  const { tenant, stats } = summaryQuery.data;

  const statItems = [
    { label: 'Anggota Tim Aktif', value: stats.activeTeamMembers, icon: Users },
    { label: 'Domain Terpasang', value: stats.configuredDomains, icon: Globe },
    { label: 'Event Aktif (Fase 2)', value: stats.activeEvents, icon: Calendar },
    { label: 'Tiket Terjual (Fase 3)', value: stats.ticketsSold, icon: Ticket },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{tenant.name}</h1>
          <p className="text-sm text-slate-500">
            Slug: <code>{tenant.slug}</code> • Paket: <strong>{tenant.plan?.name}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge color={tenant.status === 'active' ? 'emerald' : 'amber'}>
            Status: {tenant.status}
          </Badge>
          <Badge color={tenant.kyc_status === 'verified' ? 'indigo' : 'slate'}>
            KYC: {tenant.kyc_status}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">{item.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{item.value}</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card title="Status Fondasi Multi-Tenant">
        <p className="text-sm text-slate-600">
          Seluruh permintaan ke dashboard ini otomatis terisolasi dengan header{' '}
          <code>X-Tenant-Slug: {tenant.slug}</code> dan hook database <code>tenant_id = {tenant.id}</code>.
        </p>
      </Card>
    </div>
  );
}
