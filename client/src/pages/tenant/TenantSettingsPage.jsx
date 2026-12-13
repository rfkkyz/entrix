import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useAuth } from '../../hooks/useAuth';
import {
  addTenantDomain,
  fetchTenantDomains,
  fetchTenantSummary,
  updateTenantProfile,
} from '../../services/tenantService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function TenantSettingsPage() {
  const { activeTenantSlug } = useAuth();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');

  const summaryQuery = useQuery({
    queryKey: ['tenant-summary', activeTenantSlug],
    queryFn: () => fetchTenantSummary(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const domainsQuery = useQuery({
    queryKey: ['tenant-domains', activeTenantSlug],
    queryFn: () => fetchTenantDomains(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const profileForm = useForm();
  const domainForm = useForm({ defaultValues: { type: 'subdomain' } });

  useEffect(() => {
    if (summaryQuery.data?.tenant) {
      profileForm.reset({
        name: summaryQuery.data.tenant.name || '',
        city: summaryQuery.data.tenant.city || '',
        primary_color: summaryQuery.data.tenant.primary_color || '#4F46E5',
        description: summaryQuery.data.tenant.description || '',
        instagram_url: summaryQuery.data.tenant.instagram_url || '',
        tiktok_url: summaryQuery.data.tenant.tiktok_url || '',
        website_url: summaryQuery.data.tenant.website_url || '',
        whatsapp_contact: summaryQuery.data.tenant.whatsapp_contact || '',
      });
    }
  }, [summaryQuery.data, profileForm]);

  const updateProfileMutation = useMutation({
    mutationFn: (payload) => updateTenantProfile(activeTenantSlug, payload),
    onSuccess: () => {
      setMessage('Profil etalase berhasil disimpan.');
      queryClient.invalidateQueries({ queryKey: ['tenant-summary', activeTenantSlug] });
    },
    onError: (err) => {
      setMessage(err.response?.data?.message || 'Gagal menyimpan profil.');
    },
  });

  const addDomainMutation = useMutation({
    mutationFn: (payload) => addTenantDomain(activeTenantSlug, payload),
    onSuccess: () => {
      domainForm.reset({ domain: '', type: 'subdomain' });
      queryClient.invalidateQueries({ queryKey: ['tenant-domains', activeTenantSlug] });
    },
    onError: (err) => {
      setMessage(err.response?.data?.message || 'Gagal menambah domain.');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pengaturan Etalase & Domain</h1>
        <p className="text-sm text-slate-500">
          Atur identitas white-label dan alamat akses etalase penyelenggara Anda.
        </p>
      </div>

      {message && (
        <div className="rounded-lg bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profil Organisasi">
          <form
            onSubmit={profileForm.handleSubmit((v) => updateProfileMutation.mutate(v))}
            className="space-y-4"
          >
            <Input label="Nama Penyelenggara" {...profileForm.register('name', { required: true })} />
            <Input label="Kota" {...profileForm.register('city')} />
            <Input
              label="Warna Tema (Hex)"
              placeholder="#4F46E5"
              {...profileForm.register('primary_color')}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Deskripsi</label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...profileForm.register('description')}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Instagram URL" placeholder="https://instagram.com/..." {...profileForm.register('instagram_url')} />
              <Input label="TikTok URL" placeholder="https://tiktok.com/@..." {...profileForm.register('tiktok_url')} />
              <Input label="Website" placeholder="https://..." {...profileForm.register('website_url')} />
              <Input label="WhatsApp CS (628...)" placeholder="62812..." {...profileForm.register('whatsapp_contact')} />
            </div>
            <Button type="submit" disabled={updateProfileMutation.isPending}>
              Simpan Perubahan
            </Button>
          </form>
        </Card>

        <Card title="Domain & Subdomain">
          <ul className="mb-4 space-y-2">
            {domainsQuery.data?.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <span className="font-mono text-xs">{d.domain}</span>
                <div className="flex items-center gap-2">
                  <Badge color="slate">{d.type}</Badge>
                  <Badge color={d.is_verified ? 'emerald' : 'amber'}>
                    {d.is_verified ? 'Aktif' : 'Menunggu Verifikasi'}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>

          <form
            onSubmit={domainForm.handleSubmit((v) => addDomainMutation.mutate(v))}
            className="space-y-3 border-t border-slate-100 pt-4"
          >
            <Input
              label="Tambah Domain Baru"
              placeholder="tiket.eventanda.com"
              {...domainForm.register('domain', { required: true })}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Tipe</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...domainForm.register('type')}
              >
                <option value="subdomain">Subdomain</option>
                <option value="custom">Custom Domain (Paket Pro)</option>
              </select>
            </div>
            <Button type="submit" variant="secondary" disabled={addDomainMutation.isPending}>
              Tambah Domain
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
