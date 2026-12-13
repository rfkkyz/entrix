import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  MapPin,
  Share2,
  Copy,
  Check,
  ShieldCheck,
  Info,
  Instagram,
  MessageCircle,
  ArrowLeft,
  X,
  Ticket,
} from 'lucide-react';
import { fetchPublicEventBySlug } from '../../services/eventService';
import { formatEventDate } from '../../components/EventCard';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

const REFUND_LABELS = {
  non_refundable: 'Tiket tidak dapat direfund (Non-refundable)',
  refund_h_minus_7: 'Dapat mengajukan refund maksimal H-7 acara',
  partial_refund: 'Mendukung refund sebagian sesuai ketentuan EO',
  organizer_cancel_only: 'Refund otomatis 100% jika acara dibatalkan penyelenggara',
};

export function EventDetailPage() {
  const { slug } = useParams();
  const [copied, setCopied] = useState(false);
  const [storyModalOpen, setStoryModalOpen] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['public-event-detail', slug],
    queryFn: () => fetchPublicEventBySlug(slug),
    enabled: Boolean(slug),
  });

  if (eventQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-slate-500">
        Memuat detail event...
      </div>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Card>
          <h1 className="text-lg font-bold text-slate-900">Event Tidak Ditemukan</h1>
          <p className="mt-1 text-sm text-slate-600">
            Event dengan slug <code>{slug}</code> tidak ditemukan atau belum tayang.
          </p>
          <Link to="/events" className="mt-4 inline-block">
            <Button variant="secondary" size="sm">Kembali ke Jelajah Event</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const event = eventQuery.data;
  const shareUrl = window.location.href;
  const firstSession = event.sessions?.[0];
  const priceText = event.is_free_event
    ? 'Gratis'
    : `Mulai Rp ${Number(event.starting_price_all_in || 0).toLocaleString('id-ID')} (All-in)`;

  const waShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Yuk datang ke ${event.title} (${formatEventDate(firstSession?.start_at, event.timezone)})! ${priceText}. Cek tiketnya di: ${shareUrl}`
  )}`;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback jika clipboard diblokir
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Semua Event
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Kolom Kiri: Poster & Informasi Event */}
        <div className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <img
              src={event.og_image_url || event.poster_url || '/favicon.svg'}
              alt={event.title}
              className="aspect-[1200/630] w-full object-cover"
            />
            <div className="space-y-4 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge color="indigo">{event.category}</Badge>
                <Badge color="slate">{event.event_format}</Badge>
                {event.min_age && <Badge color="amber">Usia {event.min_age}+</Badge>}
                {event.is_sold_out && <Badge color="rose">Sold Out</Badge>}
              </div>

              <h1 className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{event.title}</h1>

              {/* Baris Tombol Bagikan */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <Share2 className="h-3.5 w-3.5" />
                  Bagikan:
                </span>
                <a href={waShareHref} target="_blank" rel="noreferrer">
                  <Button variant="secondary" size="sm">
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                    WhatsApp
                  </Button>
                </a>
                <Button variant="secondary" size="sm" onClick={handleCopyLink}>
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Link Tersalin!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Salin Link
                    </>
                  )}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setStoryModalOpen(true)}>
                  <Instagram className="h-3.5 w-3.5 text-pink-600" />
                  Instagram Story
                </Button>
              </div>
            </div>
          </div>

          <Card title="Deskripsi Acara">
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {event.description}
            </p>
          </Card>

          <Card title="Jadwal Sesi & Lokasi">
            <div className="space-y-4 text-sm">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Jadwal ({event.timezone})
                </p>
                {event.sessions?.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <span className="font-medium text-slate-900">{s.title}</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                      {formatEventDate(s.start_at, event.timezone)} —{' '}
                      {formatEventDate(s.end_at, event.timezone)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Lokasi</p>
                {event.event_format === 'online' ? (
                  <p className="mt-1 text-slate-700">
                    Acara Online (link streaming eksklusif hanya tersedia untuk pemilik tiket sah).
                  </p>
                ) : event.venue ? (
                  <div className="mt-1 flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 text-indigo-500" />
                    <div>
                      <p className="font-semibold text-slate-900">{event.venue.name}</p>
                      <p className="text-xs text-slate-600">
                        {event.venue.address}, {event.venue.city}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </Card>

          <Card title="Kebijakan Event & Syarat Ketentuan">
            <div className="space-y-3 text-sm">
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 p-3">
                <p className="font-semibold text-indigo-900">
                  Kebijakan Refund: {REFUND_LABELS[event.refund_policy_type] || event.refund_policy_type}
                </p>
                {event.refund_policy_notes && (
                  <p className="mt-1 text-xs text-indigo-800">{event.refund_policy_notes}</p>
                )}
              </div>

              {event.terms_and_conditions && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                    Syarat & Ketentuan
                  </p>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-600">
                    {event.terms_and_conditions}
                  </p>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Kolom Kanan: Pilihan Tiket All-In Transparan & Penyelenggara */}
        <div className="space-y-6">
          <Card
            title="Kategori Tiket (Harga All-In)"
            subtitle="Transparan sejak awal — tanpa biaya tersembunyi di akhir"
          >
            <div className="space-y-3">
              {event.ticketTypes?.map((tt) => (
                <div
                  key={tt.id}
                  className="rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{tt.name}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Badge color="indigo">{tt.sale_stage}</Badge>
                        {tt.bundle_size > 1 && (
                          <Badge color="emerald">Paket {tt.bundle_size} Orang</Badge>
                        )}
                      </div>
                    </div>
                    <Badge color={tt.is_sold_out ? 'rose' : 'emerald'}>
                      {tt.is_sold_out ? 'Habis' : `Sisa ${tt.remaining_quota}`}
                    </Badge>
                  </div>

                  {tt.description && (
                    <p className="mt-2 text-xs text-slate-600">{tt.description}</p>
                  )}

                  <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs">
                    {tt.pricing_type === 'free' ? (
                      <p className="text-sm font-bold text-emerald-700">Gratis</p>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-600">
                          <span>
                            {tt.pricing_type === 'pay_what_you_want' ? 'Minimal Donasi' : 'Harga Tiket'}
                          </span>
                          <span>Rp {Number(tt.pricing.basePrice).toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>Biaya Platform</span>
                          <span>
                            {tt.pricing.feePayer === 'organizer'
                              ? 'Rp 0 (Ditanggung EO)'
                              : `Rp ${Number(tt.pricing.platformFee).toLocaleString('id-ID')}`}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold text-indigo-700">
                          <span>Total All-In</span>
                          <span>Rp {Number(tt.pricing.totalBuyerPrice).toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <Link to={event.is_sold_out ? '#' : `/checkout/${event.slug}`}>
                <Button className="w-full" disabled={event.is_sold_out}>
                  <Ticket className="h-4 w-4" />
                  {event.is_sold_out ? 'Tiket Habis (Sold Out)' : 'Beli Tiket Sekarang →'}
                </Button>
              </Link>
            </div>
          </Card>

          {event.tenant && (
            <Card title="Diselenggarakan Oleh">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900">{event.tenant.name}</p>
                    <p className="text-xs text-slate-500">{event.tenant.city || 'Indonesia'}</p>
                  </div>
                  {event.tenant.kyc_status === 'verified' && (
                    <Badge color="emerald">
                      <ShieldCheck className="mr-1 h-3 w-3" />
                      Terverifikasi
                    </Badge>
                  )}
                </div>
                <Link to={`/o/${event.tenant.slug}`}>
                  <Button variant="secondary" size="sm" className="w-full">
                    Lihat Etalase Penyelenggara
                  </Button>
                </Link>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Modal Preview Instagram Story */}
      {storyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Bagikan ke Instagram Story</h3>
              <button type="button" onClick={() => setStoryModalOpen(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <div
              className="overflow-hidden rounded-xl p-4 text-white"
              style={{ backgroundColor: event.tenant?.primary_color || '#4F46E5' }}
            >
              <img
                src={event.og_image_url || event.poster_url || '/favicon.svg'}
                alt={event.title}
                className="aspect-[1200/630] w-full rounded-lg object-cover"
              />
              <p className="mt-3 text-xs uppercase opacity-80">{event.tenant?.name}</p>
              <p className="text-lg font-extrabold leading-tight">{event.title}</p>
              <p className="mt-1 text-xs opacity-90">
                {formatEventDate(firstSession?.start_at, event.timezone)} • {priceText}
              </p>
              <div className="mt-3 rounded-lg bg-white px-3 py-1.5 text-center text-xs font-bold text-slate-900">
                Beli Tiket Resmi di ENTRIX
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Screenshot kartu di atas lalu tempelkan Link Sticker dengan URL yang sudah disalin.
            </p>
            <Button className="mt-3 w-full" size="sm" onClick={handleCopyLink}>
              {copied ? 'Link Tersalin!' : 'Salin Link untuk Story Sticker'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
