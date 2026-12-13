import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Image as ImageIcon,
  MapPin,
  Mic,
  Monitor,
  Music,
  QrCode,
  Receipt,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchPublicTenants } from '../../services/tenantService';
import { fetchPublicEvents } from '../../services/eventService';
import { EventCard } from '../../components/EventCard';
import { ColdEmailCrowdHero } from '../../components/ui/ColdEmailCrowdHero';
import { TiltGlassCard } from '../../components/ui/TiltGlassCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

const CATEGORIES = [
  { code: 'concert', label: 'Konser Musik', icon: Music },
  { code: 'festival', label: 'Festival', icon: Sparkles },
  { code: 'seminar', label: 'Seminar', icon: Mic },
  { code: 'sports', label: 'Olahraga', icon: Trophy },
  { code: 'exhibition', label: 'Pameran', icon: ImageIcon },
  { code: 'online', label: 'Event Online', icon: Monitor },
];

export function HomePage() {
  const { platformConfig, isAuthenticated } = useAuth();

  const tenantsQuery = useQuery({
    queryKey: ['public-tenants'],
    queryFn: fetchPublicTenants,
  });

  const eventsQuery = useQuery({
    queryKey: ['public-events-home'],
    queryFn: () => fetchPublicEvents({ limit: 6 }),
  });

  const activeSubdomainTenant = platformConfig.activeTenant;
  const allEvents = eventsQuery.data?.items || [];

  return (
    <div className="bg-[#0b0b0f] text-zinc-100">
      {/* Animated Signal-led Crowd Hero (Netflix Dark & Red Theme) */}
      <ColdEmailCrowdHero brand={platformConfig.appName || 'ENTRIX'} />

      <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6">
        {activeSubdomainTenant && (
          <TiltGlassCard className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-red-400">
                  Etalase Resmi Promotor
                </p>
                <h2 className="text-lg font-bold text-white">{activeSubdomainTenant.name}</h2>
              </div>
              <Link to={`/o/${activeSubdomainTenant.slug}`}>
                <Button className="bg-[#E50914] hover:bg-[#b20710]" size="sm">
                  Buka Etalase {activeSubdomainTenant.name}
                </Button>
              </Link>
            </div>
          </TiltGlassCard>
        )}

        {/* Kategori Event (Glassmorph + Tilt) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white">Jelajah Kategori Hiburan</h2>
            <Link to="/events" className="text-sm font-semibold text-red-400 hover:underline">
              Lihat Semua Event →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <TiltGlassCard key={cat.code} maxTilt={10}>
                  <Link
                    to={`/events?category=${cat.code}`}
                    className="flex flex-col items-center gap-2.5 px-4 py-5 text-center text-sm font-semibold text-zinc-200 transition hover:text-white"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600/20 text-red-400 ring-1 ring-red-500/30">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span>{cat.label}</span>
                  </Link>
                </TiltGlassCard>
              );
            })}
          </div>
        </section>

        {/* Event Pilihan (Glassmorph 3D Tilt Cards) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-white">Event Pilihan & Terbaru</h2>
              <p className="text-sm text-zinc-400">
                Pesan tiket resmi 4 langkah cepat ala KiosTix dengan E-Ticket QR dinamis.
              </p>
            </div>
            <Link to="/events">
              <Button variant="secondary" size="sm">
                Semua Event
              </Button>
            </Link>
          </div>

          {eventsQuery.isLoading ? (
            <p className="text-sm text-zinc-400">Memuat daftar event...</p>
          ) : allEvents.length === 0 ? (
            <TiltGlassCard className="p-6">
              <p className="text-sm text-zinc-400">Belum ada event yang dipublikasikan.</p>
            </TiltGlassCard>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {allEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </section>

        {/* Keunggulan Glassmorphism */}
        <section className="grid gap-5 sm:grid-cols-3">
          <TiltGlassCard className="p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600/20 text-red-400 ring-1 ring-red-500/30">
                <QrCode className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Pembayaran Otomatis</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Mendukung QRIS, Virtual Account, E-Wallet, dan Kartu Kredit dengan penguncian stok 10 menit anti-overselling.
                </p>
              </div>
            </div>
          </TiltGlassCard>

          <TiltGlassCard className="p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400 ring-1 ring-emerald-500/30">
                <Receipt className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Struk & E-Tiket Instan</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Setelah pembayaran lunas, bukti struk pembayaran siap cetak & E-Ticket QR langsung terbit otomatis.
                </p>
              </div>
            </div>
          </TiltGlassCard>

          <TiltGlassCard className="p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600/20 text-red-400 ring-1 ring-red-500/30">
                <ScanLine className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Gate Scanner Anti-Calo</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  QR Dinamis berotasi tiap 30 detik dengan validasi gerbang & sinkronisasi offline di venue.
                </p>
              </div>
            </div>
          </TiltGlassCard>
        </section>

        {/* Promotor Terverifikasi */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white">Promotor & Penyelenggara Resmi</h2>
            <Badge color="emerald">
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              Multi-Tenant Terisolasi
            </Badge>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {tenantsQuery.data?.map((tenant) => (
              <TiltGlassCard key={tenant.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: tenant.primary_color || '#E50914' }}
                      >
                        <Building2 className="h-4 w-4" />
                      </span>
                      <h3 className="text-lg font-bold text-white">{tenant.name}</h3>
                    </div>
                    <p className="text-sm text-zinc-400">{tenant.description}</p>
                    {tenant.city && (
                      <p className="flex items-center gap-1 text-xs text-zinc-400">
                        <MapPin className="h-3.5 w-3.5 text-red-500" />
                        {tenant.city}
                      </p>
                    )}
                  </div>
                  <Badge color={tenant.kyc_status === 'verified' ? 'emerald' : 'amber'}>
                    {tenant.kyc_status === 'verified' ? 'Terverifikasi' : 'KYC'}
                  </Badge>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="font-mono text-xs text-zinc-500">/o/{tenant.slug}</span>
                  <Link to={`/o/${tenant.slug}`}>
                    <Button size="sm" className="bg-[#E50914] hover:bg-[#b20710]">
                      Lihat Event Promotor
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </TiltGlassCard>
            ))}
          </div>
        </section>

        {/* CTA Promotor */}
        <TiltGlassCard className="bg-gradient-to-r from-red-950/70 via-zinc-900/90 to-black/80 p-8 sm:p-10">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-red-400">
                Layanan Manajemen Tiket Terintegrasi
              </p>
              <h2 className="text-2xl font-extrabold text-white sm:text-3xl">
                Buat & Kelola Event Anda Bersama {platformConfig.appName}
              </h2>
              <p className="text-sm text-zinc-300">
                Dashboard penjualan real-time, check-in gate scanner, audit hash-chain SHA-256, dan laporan analitik lengkap.
              </p>
            </div>
            <Link to={isAuthenticated ? '/tenant' : '/register'}>
              <Button className="bg-[#E50914] px-6 py-3 text-sm font-bold hover:bg-[#b20710]">
                {isAuthenticated ? 'Buka Dashboard Promotor' : 'Daftarkan Event Sekarang'}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </TiltGlassCard>
      </div>
    </div>
  );
}
