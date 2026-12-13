import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ShieldCheck, Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchTenantKyc, submitTenantKyc } from '../../services/eventService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function TenantKycPage() {
  const { activeTenantSlug } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const kycQuery = useQuery({
    queryKey: ['tenant-kyc', activeTenantSlug],
    queryFn: () => fetchTenantKyc(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const { register, handleSubmit } = useForm({
    defaultValues: { legal_type: 'individual' },
  });

  const submitMutation = useMutation({
    mutationFn: (values) => {
      const formData = new FormData();
      formData.append('legal_type', values.legal_type);
      formData.append('owner_name', values.owner_name);
      if (values.id_number) formData.append('id_number', values.id_number);
      if (values.npwp_number) formData.append('npwp_number', values.npwp_number);
      if (values.id_card?.[0]) formData.append('id_card', values.id_card[0]);
      if (values.npwp_doc?.[0]) formData.append('npwp_doc', values.npwp_doc[0]);
      if (values.nib_doc?.[0]) formData.append('nib_doc', values.nib_doc[0]);
      return submitTenantKyc(activeTenantSlug, formData);
    },
    onSuccess: () => {
      setErrorMsg('');
      setFeedback('Dokumen KYC berhasil dikirim. Tim Finance ENTRIX akan memverifikasi.');
      queryClient.invalidateQueries({ queryKey: ['tenant-kyc', activeTenantSlug] });
      queryClient.invalidateQueries({ queryKey: ['tenant-summary', activeTenantSlug] });
    },
    onError: (err) => {
      setFeedback('');
      setErrorMsg(err.response?.data?.message || 'Gagal mengirim dokumen KYC.');
    },
  });

  const kycStatus = kycQuery.data?.kycStatus || 'unsubmitted';
  const kycRecord = kycQuery.data?.kyc;

  const badgeColor =
    kycStatus === 'verified' ? 'emerald' : kycStatus === 'rejected' ? 'rose' : 'amber';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Verifikasi KYC Penyelenggara</h1>
          <p className="text-sm text-slate-500">
            Wajib untuk menayangkan event berbayar. Event gratis tetap dapat tayang sebelum KYC selesai (maks 200 tiket/event).
          </p>
        </div>
        <Badge color={badgeColor}>Status KYC: {kycStatus}</Badge>
      </div>

      {kycRecord?.rejection_reason && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Pengajuan KYC Ditolak</p>
            <p>{kycRecord.rejection_reason}</p>
          </div>
        </div>
      )}

      {kycStatus === 'verified' && kycRecord && (
        <Card title="Ringkasan KYC Terverifikasi">
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">Nama Penanggung Jawab</p>
              <p className="font-medium text-slate-900">{kycRecord.owner_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Tipe Badan Usaha</p>
              <p className="font-medium text-slate-900">{kycRecord.legal_type}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">NIK / No. Identitas (Termasking UU PDP)</p>
              <p className="font-mono text-slate-900">{kycRecord.id_number_masked}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">NPWP</p>
              <p className="font-mono text-slate-900">{kycRecord.npwp_number || '-'}</p>
            </div>
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Akun Anda sudah dapat menayangkan event berbayar maupun gratis.
          </div>
        </Card>
      )}

      <Card title={kycRecord ? 'Perbarui Dokumen KYC' : 'Formulir Pengajuan KYC'}>
        {feedback && (
          <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit((v) => submitMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Tipe Penyelenggara</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...register('legal_type')}
              >
                <option value="individual">Perorangan / Komunitas</option>
                <option value="company">Badan Usaha (PT / CV / Yayasan)</option>
              </select>
            </div>

            <Input
              label="Nama Lengkap Penanggung Jawab (sesuai KTP)"
              placeholder="Contoh: Rama Wijaya"
              defaultValue={kycRecord?.owner_name || ''}
              {...register('owner_name', { required: true })}
            />

            <Input
              label="NIK / Nomor KTP"
              placeholder="16 digit NIK (akan dimasking otomatis)"
              {...register('id_number', { required: !kycRecord })}
            />

            <Input
              label="Nomor NPWP (Opsional)"
              placeholder="01.234.567.8-011.000"
              defaultValue={kycRecord?.npwp_number || ''}
              {...register('npwp_number')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">
                Foto KTP (JPG/PNG/PDF)
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="w-full text-xs text-slate-600"
                {...register('id_card', { required: !kycRecord })}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">
                Dokumen NPWP (Opsional)
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="w-full text-xs text-slate-600"
                {...register('npwp_doc')}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">
                NIB / Akta Pendirian (Opsional)
              </label>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="w-full text-xs text-slate-600"
                {...register('nib_doc')}
              />
            </div>
          </div>

          <Button type="submit" disabled={submitMutation.isPending}>
            <Upload className="h-4 w-4" />
            {submitMutation.isPending ? 'Mengunggah...' : 'Kirim Pengajuan KYC'}
          </Button>
        </form>
      </Card>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <ShieldCheck className="h-4 w-4 text-indigo-500" />
        Sesuai UU PDP, nomor KTP/NIK disimpan dan ditampilkan dalam bentuk termasking.
      </div>
    </div>
  );
}
