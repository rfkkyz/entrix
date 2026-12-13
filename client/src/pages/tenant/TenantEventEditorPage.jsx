import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft, Image as ImageIcon, Plus, Send, Ticket } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import {
  addTenantTicketType,
  createTenantEvent,
  createTenantVenue,
  fetchTenantEventById,
  fetchTenantVenues,
  submitTenantEventReview,
  updateTenantEvent,
  uploadTenantEventPoster,
} from '../../services/eventService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export function TenantEventEditorPage() {
  const { eventId } = useParams();
  const isEdit = Boolean(eventId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeTenantSlug } = useAuth();

  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [sessions, setSessions] = useState([
    { title: 'Sesi Utama', start_at: '2027-08-15T15:00', end_at: '2027-08-15T22:00' },
  ]);
  const [showNewVenue, setShowNewVenue] = useState(false);

  const venuesQuery = useQuery({
    queryKey: ['tenant-venues', activeTenantSlug],
    queryFn: () => fetchTenantVenues(activeTenantSlug),
    enabled: Boolean(activeTenantSlug),
  });

  const eventQuery = useQuery({
    queryKey: ['tenant-event', activeTenantSlug, eventId],
    queryFn: () => fetchTenantEventById(activeTenantSlug, eventId),
    enabled: isEdit && Boolean(activeTenantSlug),
  });

  const eventForm = useForm({
    defaultValues: {
      category: 'concert',
      event_format: 'offline',
      refund_policy_type: 'organizer_cancel_only',
      timezone: 'Asia/Jakarta',
      fee_payer: 'buyer',
      qr_mode: 'dynamic_with_pdf_fallback',
      allow_reentry: false,
    },
  });

  const venueForm = useForm({ defaultValues: { seating_mode: 'standing' } });
  const ticketForm = useForm({
    defaultValues: {
      pricing_type: 'paid',
      sale_stage: 'normal',
      bundle_size: 1,
      max_per_order: 5,
      quota: 100,
      price: 100000,
      min_pwyw_price: 20000,
    },
  });

  useEffect(() => {
    if (eventQuery.data) {
      const ev = eventQuery.data;
      eventForm.reset({
        title: ev.title || '',
        slug: ev.slug || '',
        category: ev.category || 'concert',
        event_format: ev.event_format || 'offline',
        venue_id: ev.venue_id ? String(ev.venue_id) : '',
        description: ev.description || '',
        terms_and_conditions: ev.terms_and_conditions || '',
        min_age: ev.min_age || '',
        refund_policy_type: ev.refund_policy_type || 'organizer_cancel_only',
        refund_policy_notes: ev.refund_policy_notes || '',
        timezone: ev.timezone || 'Asia/Jakarta',
        fee_payer: ev.fee_payer || 'buyer',
        qr_mode: ev.qr_mode || 'dynamic_with_pdf_fallback',
        allow_reentry: Boolean(ev.allow_reentry),
        streaming_url: ev.streaming_url || '',
      });
      if (ev.sessions?.length > 0) {
        setSessions(
          ev.sessions.map((s) => ({
            title: s.title,
            start_at: new Date(s.start_at).toISOString().slice(0, 16),
            end_at: new Date(s.end_at).toISOString().slice(0, 16),
          }))
        );
      }
    }
  }, [eventQuery.data, eventForm]);

  const saveEventMutation = useMutation({
    mutationFn: (values) => {
      const payload = {
        ...values,
        venue_id: values.venue_id ? Number(values.venue_id) : null,
        min_age: values.min_age ? Number(values.min_age) : null,
        sessions,
      };
      return isEdit
        ? updateTenantEvent(activeTenantSlug, eventId, payload)
        : createTenantEvent(activeTenantSlug, payload);
    },
    onSuccess: (saved) => {
      setErrorMsg('');
      setFeedback('Data event berhasil disimpan.');
      queryClient.invalidateQueries({ queryKey: ['tenant-events', activeTenantSlug] });
      if (!isEdit) {
        navigate(`/tenant/events/${saved.id}/edit`, { replace: true });
      } else {
        queryClient.invalidateQueries({ queryKey: ['tenant-event', activeTenantSlug, eventId] });
      }
    },
    onError: (err) => {
      setFeedback('');
      setErrorMsg(err.response?.data?.message || 'Gagal menyimpan event.');
    },
  });

  const createVenueMutation = useMutation({
    mutationFn: (values) => createTenantVenue(activeTenantSlug, values),
    onSuccess: (venue) => {
      setShowNewVenue(false);
      venueForm.reset();
      queryClient.invalidateQueries({ queryKey: ['tenant-venues', activeTenantSlug] });
      eventForm.setValue('venue_id', String(venue.id));
    },
  });

  const uploadPosterMutation = useMutation({
    mutationFn: (file) => uploadTenantEventPoster(activeTenantSlug, eventId, file),
    onSuccess: () => {
      setErrorMsg('');
      setFeedback('Poster & gambar preview Open Graph (1200×630) berhasil diunggah.');
      queryClient.invalidateQueries({ queryKey: ['tenant-event', activeTenantSlug, eventId] });
    },
    onError: (err) => {
      setErrorMsg(err.response?.data?.message || 'Gagal mengunggah poster.');
    },
  });

  const addTicketMutation = useMutation({
    mutationFn: (values) => addTenantTicketType(activeTenantSlug, eventId, values),
    onSuccess: () => {
      setErrorMsg('');
      setFeedback('Kategori tiket ditambahkan.');
      ticketForm.reset({
        name: '',
        description: '',
        pricing_type: 'paid',
        sale_stage: 'normal',
        bundle_size: 1,
        max_per_order: 5,
        quota: 100,
        price: 100000,
        min_pwyw_price: 20000,
      });
      queryClient.invalidateQueries({ queryKey: ['tenant-event', activeTenantSlug, eventId] });
    },
    onError: (err) => {
      setErrorMsg(err.response?.data?.message || 'Gagal menambah kategori tiket.');
    },
  });

  const submitReviewMutation = useMutation({
    mutationFn: () => submitTenantEventReview(activeTenantSlug, eventId),
    onSuccess: () => {
      setErrorMsg('');
      setFeedback('Event berhasil dikirim ke antrean moderasi platform!');
      queryClient.invalidateQueries({ queryKey: ['tenant-event', activeTenantSlug, eventId] });
    },
    onError: (err) => {
      setFeedback('');
      setErrorMsg(err.response?.data?.message || 'Gagal mengajukan review.');
    },
  });

  const currentEvent = eventQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => navigate('/tenant/events')}>
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isEdit ? `Edit Event: ${currentEvent?.title || ''}` : 'Buat Event Baru'}
            </h1>
            {currentEvent && <Badge color="indigo">Status: {currentEvent.status}</Badge>}
          </div>
        </div>

        {isEdit && currentEvent?.status === 'draft' && (
          <Button onClick={() => submitReviewMutation.mutate()} disabled={submitReviewMutation.isPending}>
            <Send className="h-4 w-4" />
            Ajukan ke Moderasi
          </Button>
        )}
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{feedback}</div>
      )}
      {errorMsg && (
        <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{errorMsg}</div>
      )}

      <Card title="1. Informasi Utama, Venue & Jadwal Sesi">
        <form onSubmit={eventForm.handleSubmit((v) => saveEventMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Judul Event"
              placeholder="Contoh: Konser Musik Senja 2027"
              {...eventForm.register('title', { required: true })}
            />
            <Input
              label="Slug URL (Opsional)"
              placeholder="konser-musik-senja-2027"
              {...eventForm.register('slug')}
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Kategori</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...eventForm.register('category')}
              >
                <option value="concert">Konser</option>
                <option value="festival">Festival</option>
                <option value="seminar">Seminar / Workshop</option>
                <option value="sports">Olahraga</option>
                <option value="exhibition">Pameran</option>
                <option value="online">Event Online</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Format Event</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...eventForm.register('event_format')}
              >
                <option value="offline">Offline (Tatap Muka)</option>
                <option value="online">Online (Streaming)</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Venue / Lokasi</label>
              <div className="flex gap-2">
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  {...eventForm.register('venue_id')}
                >
                  <option value="">-- Tanpa Venue (Online) --</option>
                  {venuesQuery.data?.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.city})
                    </option>
                  ))}
                </select>
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowNewVenue((s) => !s)}>
                  + Venue
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Zona Waktu</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...eventForm.register('timezone')}
              >
                <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Penanggung Biaya Platform</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...eventForm.register('fee_payer')}
              >
                <option value="buyer">Pembeli (Ditampilkan transparan sejak awal)</option>
                <option value="organizer">EO / Penyelenggara</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Mode Keamanan QR Tiket</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...eventForm.register('qr_mode')}
              >
                <option value="dynamic_with_pdf_fallback">QR Dinamis 30s + Fallback PDF Statis</option>
                <option value="dynamic_only">Hanya QR Dinamis 30s (Anti-Screenshot Ketat)</option>
              </select>
            </div>
            <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...eventForm.register('allow_reentry')} />
              Izinkan Pengunjung Masuk-Keluar (Re-entry)
            </label>
          </div>

          {showNewVenue && (
            <div className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 sm:grid-cols-4 sm:items-end">
              <Input label="Nama Venue" placeholder="Hall Basket Senayan" {...venueForm.register('name')} />
              <Input label="Alamat" placeholder="Jl. Pintu Satu" {...venueForm.register('address')} />
              <Input label="Kota" placeholder="Jakarta" {...venueForm.register('city')} />
              <Button
                type="button"
                size="sm"
                onClick={venueForm.handleSubmit((v) => createVenueMutation.mutate(v))}
              >
                Simpan Venue
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-slate-700">Jadwal Sesi Event</label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setSessions((prev) => [
                    ...prev,
                    {
                      title: `Sesi ${prev.length + 1}`,
                      start_at: '2027-08-16T15:00',
                      end_at: '2027-08-16T22:00',
                    },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Sesi
              </Button>
            </div>
            {sessions.map((s, idx) => (
              <div key={idx} className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
                <input
                  value={s.title}
                  onChange={(e) => {
                    const copy = [...sessions];
                    copy[idx].title = e.target.value;
                    setSessions(copy);
                  }}
                  placeholder="Nama Sesi"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="datetime-local"
                  value={s.start_at}
                  onChange={(e) => {
                    const copy = [...sessions];
                    copy[idx].start_at = e.target.value;
                    setSessions(copy);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="datetime-local"
                  value={s.end_at}
                  onChange={(e) => {
                    const copy = [...sessions];
                    copy[idx].end_at = e.target.value;
                    setSessions(copy);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-medium text-slate-700">Deskripsi Event</label>
            <textarea
              rows={4}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              {...eventForm.register('description', { required: true })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Kebijakan Refund</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...eventForm.register('refund_policy_type')}
              >
                <option value="organizer_cancel_only">Hanya jika EO membatalkan acara</option>
                <option value="refund_h_minus_7">Bisa refund sampai H-7</option>
                <option value="partial_refund">Refund sebagian</option>
                <option value="non_refundable">Tidak dapat direfund</option>
              </select>
            </div>
            <Input label="Batas Usia Minimal (Opsional)" type="number" {...eventForm.register('min_age')} />
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-medium text-slate-700">Syarat & Ketentuan</label>
            <textarea
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              {...eventForm.register('terms_and_conditions')}
            />
          </div>

          <Button type="submit" disabled={saveEventMutation.isPending}>
            {isEdit ? 'Simpan Perubahan Event' : 'Simpan Draft & Lanjut ke Poster/Tiket'}
          </Button>
        </form>
      </Card>

      {isEdit && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="2. Poster Event & Preview 1200×630 px">
            <div className="space-y-4">
              {currentEvent?.og_image_url ? (
                <img
                  src={currentEvent.og_image_url}
                  alt="Preview Open Graph"
                  className="aspect-[1200/630] w-full rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex aspect-[1200/630] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                  Belum ada poster — unggah gambar agar preview WhatsApp/Google optimal
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Upload Poster (otomatis di-crop 1200×630 px untuk Open Graph)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadPosterMutation.mutate(file);
                  }}
                  className="text-xs text-slate-600"
                />
                {uploadPosterMutation.isPending && (
                  <p className="mt-1 text-xs text-indigo-600">
                    <ImageIcon className="mr-1 inline h-3.5 w-3.5" />
                    Memproses gambar 1200×630...
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card title="3. Kategori Tiket">
            <div className="mb-4 space-y-2">
              {currentEvent?.ticketTypes?.map((tt) => (
                <div
                  key={tt.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {tt.name}{' '}
                      <Badge color="slate">{tt.sale_stage}</Badge>
                    </p>
                    <p className="text-xs text-slate-500">
                      {tt.pricing_type === 'free'
                        ? 'Gratis'
                        : tt.pricing_type === 'pay_what_you_want'
                          ? `Bayar Sesukanya (min Rp ${Number(tt.min_pwyw_price).toLocaleString('id-ID')})`
                          : `Rp ${Number(tt.price).toLocaleString('id-ID')}`}{' '}
                      • Kuota: {tt.quota} • Bundling: {tt.bundle_size}x
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={ticketForm.handleSubmit((v) => addTicketMutation.mutate(v))}
              className="space-y-3 border-t border-slate-100 pt-4"
            >
              <Input
                label="Nama Kategori Tiket"
                placeholder="Early Bird / VIP / Gratis"
                {...ticketForm.register('name', { required: true })}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-slate-700">Tipe Harga</label>
                  <select
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                    {...ticketForm.register('pricing_type')}
                  >
                    <option value="paid">Berbayar</option>
                    <option value="free">Gratis</option>
                    <option value="pay_what_you_want">Bayar Sesukanya</option>
                  </select>
                </div>
                <Input label="Harga (IDR)" type="number" {...ticketForm.register('price')} />
                <Input label="Kuota" type="number" {...ticketForm.register('quota', { required: true })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-slate-700">Periode Jual</label>
                  <select
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                    {...ticketForm.register('sale_stage')}
                  >
                    <option value="early_bird">Early Bird</option>
                    <option value="presale">Presale</option>
                    <option value="normal">Normal</option>
                    <option value="on_the_spot">On The Spot</option>
                  </select>
                </div>
                <Input label="Bundling (orang)" type="number" {...ticketForm.register('bundle_size')} />
                <Input label="Maks/Transaksi" type="number" {...ticketForm.register('max_per_order')} />
              </div>
              <Button type="submit" variant="secondary" disabled={addTicketMutation.isPending}>
                <Ticket className="h-4 w-4" />
                Tambah Kategori Tiket
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
