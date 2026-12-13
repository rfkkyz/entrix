import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { createAdminRole, fetchAdminRbac } from '../../services/adminService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

export function AdminRbacPage() {
  const queryClient = useQueryClient();
  const [selectedPerms, setSelectedPerms] = useState([]);
  const [feedback, setFeedback] = useState('');

  const rbacQuery = useQuery({
    queryKey: ['admin-rbac'],
    queryFn: fetchAdminRbac,
  });

  const { register, handleSubmit, reset } = useForm();

  const createRoleMutation = useMutation({
    mutationFn: (values) =>
      createAdminRole({
        ...values,
        permissionCodes: selectedPerms,
      }),
    onSuccess: () => {
      setFeedback('Role platform baru berhasil dibuat.');
      reset();
      setSelectedPerms([]);
      queryClient.invalidateQueries({ queryKey: ['admin-rbac'] });
    },
    onError: (err) => {
      setFeedback(err.response?.data?.message || 'Gagal membuat role.');
    },
  });

  function togglePerm(code) {
    setSelectedPerms((prev) =>
      prev.includes(code) ? prev.filter((p) => p !== code) : [...prev, code]
    );
  }

  const platformPermissions =
    rbacQuery.data?.permissions?.filter((p) => p.module === 'platform') || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Staf & Manajemen RBAC</h1>
        <p className="text-sm text-slate-500">
          Daftar role berbasis permission serta pembuatan role staf platform kustom.
        </p>
      </div>

      <Card title="Buat Role Staf Platform Baru">
        {feedback && (
          <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {feedback}
          </div>
        )}
        <form
          onSubmit={handleSubmit((v) => createRoleMutation.mutate(v))}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Kode Role"
              placeholder="audit_viewer"
              {...register('code', { required: true })}
            />
            <Input
              label="Nama Role"
              placeholder="Auditor Internal"
              {...register('name', { required: true })}
            />
            <Input
              label="Deskripsi"
              placeholder="Hanya lihat log dan tenant"
              {...register('description')}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-slate-700">Pilih Permissions:</p>
            <div className="flex flex-wrap gap-2">
              {platformPermissions.map((perm) => {
                const active = selectedPerms.includes(perm.code);
                return (
                  <button
                    key={perm.id}
                    type="button"
                    onClick={() => togglePerm(perm.code)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-amber-500 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {perm.code}
                  </button>
                );
              })}
            </div>
          </div>

          <Button type="submit" disabled={createRoleMutation.isPending}>
            Simpan Role Baru
          </Button>
        </form>
      </Card>

      <Card title="Daftar Role Terdaftar">
        <div className="space-y-3">
          {rbacQuery.data?.roles?.map((role) => (
            <div key={role.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">{role.name}</span>
                  <span className="ml-2 font-mono text-xs text-slate-500">({role.code})</span>
                </div>
                <Badge color={role.scope === 'platform' ? 'amber' : 'indigo'}>
                  {role.scope}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {role.permissions?.map((p) => (
                  <Badge key={p.id} color="slate">
                    {p.code}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
