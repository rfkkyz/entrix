import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { fetchAdminKycQueue, reviewAdminKyc } from '../../services/eventService';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function AdminKycPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [feedback, setFeedback] = useState('');

  const kycQuery = useQuery({
    queryKey: ['admin-kyc', statusFilter],
    queryFn: () => fetchAdminKycQueue(statusFilter),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ kycId, payload }) => reviewAdminKyc(kycId, payload),
    onSuccess: () => {
      setFeedback('Keputusan verifikasi KYC berhasil disimpan.');
      queryClient.invalidateQueries({ queryKey: ['admin-kyc'] });
      queryClient.invalidateQueries({ queryKey: ['admin-summary'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Antrian Verifikasi KYC</h1>
          <p className="text-sm text-slate-500">
            Verifikasi identitas & legalitas EO sebelum diizinkan menayangkan event berbayar.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Semua Status</option>
          <option value="pending">Menunggu Verifikasi</option>
          <option value="verified">Terverifikasi</option>
          <option value="rejected">Ditolak</option>
        </select>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{feedback}</div>
      )}

      <div className="space-y-4">
        {kycQuery.data?.map((item) => (
          <Card key={item.id}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">{item.tenant?.name}</h2>
                  <Badge
                    color={
                      item.status === 'verified'
                        ? 'emerald'
                        : item.status === 'rejected'
                          ? 'rose'
                          : 'amber'
                    }
                  >
                    {item.status}
                  </Badge>
                </div>
                <p className="text-sm text-slate-600">
                  Penanggung Jawab: <strong>{item.owner_name}</strong> ({item.legal_type}) • NIK:{' '}
                  <code>{item.id_number_masked}</code>
                </p>
                <div className="flex flex-wrap gap-3 text-xs">
                  <a
                    href={item.id_card_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    Lihat KTP
                  </a>
                  {item.npwp_url && (
                    <a
                      href={item.npwp_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-indigo-600 hover:underline"
                    >
                      Lihat NPWP
                    </a>
                  )}
                  {item.nib_or_deed_url && (
                    <a
                      href={item.nib_or_deed_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-indigo-600 hover:underline"
                    >
                      Lihat NIB/Akta
                    </a>
                  )}
                </div>
              </div>

              {item.status !== 'verified' && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      reviewMutation.mutate({
                        kycId: item.id,
                        payload: { decision: 'verified' },
                      })
                    }
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Setujui KYC
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      const reason = window.prompt('Alasan penolakan KYC:') || 'Dokumen kurang jelas.';
                      reviewMutation.mutate({
                        kycId: item.id,
                        payload: { decision: 'rejected', rejection_reason: reason },
                      });
                    }}
                  >
                    <XCircle className="h-4 w-4" />
                    Tolak
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
