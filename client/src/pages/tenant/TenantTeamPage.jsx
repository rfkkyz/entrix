import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  fetchTenantMembers,
  inviteTenantMember,
  updateTenantMember,
} from '../../services/tenantService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function TenantTeamPage() {
  const { activeTenantSlug, hasTenantPermission } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');

  const membersQuery = useQuery({
    queryKey: ['tenant-members', activeTenantSlug],
    queryFn: () => fetchTenantMembers(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const canManageTeam = hasTenantPermission('tenant.team.manage');
  const { register, handleSubmit, reset } = useForm({
    defaultValues: { roleCode: 'tenant_admin' },
  });

  const inviteMutation = useMutation({
    mutationFn: (payload) => inviteTenantMember(activeTenantSlug, payload),
    onSuccess: () => {
      setFeedback('Anggota tim berhasil ditambahkan.');
      reset({ email: '', name: '', roleCode: 'tenant_admin' });
      queryClient.invalidateQueries({ queryKey: ['tenant-members', activeTenantSlug] });
    },
    onError: (err) => {
      setFeedback(err.response?.data?.message || 'Gagal menambah anggota tim.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ membershipId, payload }) =>
      updateTenantMember(activeTenantSlug, membershipId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-members', activeTenantSlug] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tim & Hak Akses Organisasi</h1>
        <p className="text-sm text-slate-500">
          Kelola Tenant Owner, Admin, Finance, dan Gate Staff khusus untuk organisasi ini.
        </p>
      </div>

      {canManageTeam && (
        <Card title="Tambah / Undang Anggota Tim">
          {feedback && (
            <div className="mb-4 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
              {feedback}
            </div>
          )}
          <form
            onSubmit={handleSubmit((values) => inviteMutation.mutate(values))}
            className="grid gap-4 sm:grid-cols-4 sm:items-end"
          >
            <Input
              label="Nama"
              placeholder="Nama staf"
              {...register('name')}
            />
            <Input
              label="Email"
              type="email"
              placeholder="staf@organisasi.id"
              {...register('email', { required: true })}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Role</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...register('roleCode')}
              >
                <option value="tenant_admin">Tenant Admin</option>
                <option value="tenant_finance">Tenant Finance</option>
                <option value="gate_staff">Gate Staff / Scanner</option>
                <option value="tenant_owner">Tenant Owner</option>
              </select>
            </div>
            <Button type="submit" disabled={inviteMutation.isPending}>
              <UserPlus className="h-4 w-4" />
              Tambah Staf
            </Button>
          </form>
        </Card>
      )}

      <Card title="Daftar Anggota Tim">
        {membersQuery.isLoading ? (
          <p className="text-sm text-slate-500">Memuat daftar tim...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Nama</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  {canManageTeam && <th className="py-2">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {membersQuery.data?.map((member) => (
                  <tr key={member.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {member.user?.name}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{member.user?.email}</td>
                    <td className="py-3 pr-4">
                      <Badge color="indigo">{member.role?.name}</Badge>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge color={member.status === 'active' ? 'emerald' : 'rose'}>
                        {member.status}
                      </Badge>
                    </td>
                    {canManageTeam && (
                      <td className="py-3">
                        <select
                          value={member.role?.code}
                          onChange={(e) =>
                            updateMutation.mutate({
                              membershipId: member.id,
                              payload: { roleCode: e.target.value },
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="tenant_owner">Tenant Owner</option>
                          <option value="tenant_admin">Tenant Admin</option>
                          <option value="tenant_finance">Tenant Finance</option>
                          <option value="gate_staff">Gate Staff</option>
                        </select>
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
