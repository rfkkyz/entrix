import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchAdminTenants,
  updateAdminTenantStatus,
} from '../../services/adminService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../hooks/useAuth';

export function AdminTenantsPage() {
  const { hasPlatformPermission } = useAuth();
  const queryClient = useQueryClient();
  const canManage = hasPlatformPermission('platform.tenant.manage');

  const tenantsQuery = useQuery({
    queryKey: ['admin-tenants'],
    queryFn: fetchAdminTenants,
  });

  const statusMutation = useMutation({
    mutationFn: ({ tenantId, payload }) => updateAdminTenantStatus(tenantId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-tenants'] });
      queryClient.invalidateQueries({ queryKey: ['admin-summary'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Kelola Penyelenggara (Tenant)</h1>
        <p className="text-sm text-slate-500">
          Daftar seluruh EO yang terdaftar di platform beserta status KYC dan paket langganannya.
        </p>
      </div>

      <Card>
        {tenantsQuery.isLoading ? (
          <p className="text-sm text-slate-500">Memuat daftar tenant...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Organisasi</th>
                  <th className="py-2 pr-4">Paket</th>
                  <th className="py-2 pr-4">KYC</th>
                  <th className="py-2 pr-4">Status</th>
                  {canManage && <th className="py-2">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tenantsQuery.data?.map((tenant) => (
                  <tr key={tenant.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{tenant.name}</p>
                      <p className="text-xs text-slate-500">/o/{tenant.slug}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{tenant.plan?.name}</td>
                    <td className="py-3 pr-4">
                      <Badge color={tenant.kyc_status === 'verified' ? 'emerald' : 'amber'}>
                        {tenant.kyc_status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        color={
                          tenant.status === 'active'
                            ? 'emerald'
                            : tenant.status === 'suspended'
                              ? 'rose'
                              : 'amber'
                        }
                      >
                        {tenant.status}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="py-3">
                        <div className="flex flex-wrap gap-2">
                          {tenant.status !== 'active' && (
                            <Button
                              size="sm"
                              onClick={() =>
                                statusMutation.mutate({
                                  tenantId: tenant.id,
                                  payload: { status: 'active', kyc_status: 'verified' },
                                })
                              }
                            >
                              Aktifkan
                            </Button>
                          )}
                          {tenant.status !== 'suspended' && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() =>
                                statusMutation.mutate({
                                  tenantId: tenant.id,
                                  payload: { status: 'suspended' },
                                })
                              }
                            >
                              Tangguhkan
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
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
