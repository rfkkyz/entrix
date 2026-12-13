import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Globe, Calendar, ArrowLeft, CheckCircle2, Instagram, MessageCircle } from 'lucide-react';
import { fetchPublicTenantStorefront } from '../../services/tenantService';
import { EventCard } from '../../components/EventCard';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function TenantStorefrontPage() {
  const { tenantSlug } = useParams();

  const storefrontQuery = useQuery({
    queryKey: ['public-storefront', tenantSlug],
    queryFn: () => fetchPublicTenantStorefront(tenantSlug),
    enabled: Boolean(tenantSlug),
  });

  if (storefrontQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-slate-500">
        Memuat etalase penyelenggara...
      </div>
    );
  }

  if (storefrontQuery.isError || !storefrontQuery.data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <Card>
          <h1 className="text-lg font-bold text-slate-900">Etalase Tidak Ditemukan</h1>
          <p className="mt-1 text-sm text-slate-600">
            Penyelenggara dengan slug <code>{tenantSlug}</code> tidak tersedia atau sedang ditangguhkan.
          </p>
          <div className="mt-4">
            <Link to="/">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Beranda
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const tenant = storefrontQuery.data;
  const events = tenant.events || [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Semua Penyelenggara
      </Link>

      {/* Banner Etalase White-Label */}
      <div
        className="rounded-2xl p-6 text-white shadow-md sm:p-8"
        style={{ backgroundColor: tenant.primary_color || '#4F46E5' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold sm:text-3xl">{tenant.name}</h1>
              {tenant.kyc_status === 'verified' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  KYC Terverifikasi
                </span>
              )}
            </div>
            <p className="max-w-2xl text-sm text-white/90">
              {tenant.description || 'Belum ada deskripsi organisasi.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-white/85">
              {tenant.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {tenant.city}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3.5 w-3.5" />
                Slug: {tenant.slug}
              </span>
              {tenant.instagram_url && (
                <a
                  href={tenant.instagram_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  Instagram
                </a>
              )}
              {tenant.whatsapp_contact && (
                <a
                  href={`https://wa.me/${tenant.whatsapp_contact}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          <Badge color="slate" className="bg-white text-slate-900">
            Paket {tenant.plan?.name || 'Starter'}
          </Badge>
        </div>
      </div>

      {/* Daftar Event Milik Tenant */}
      <div className="grid gap-6 md:grid-cols-4">
        <Card title="Domain Etalase" className="md:col-span-1">
          <ul className="space-y-2 text-sm">
            {tenant.domains?.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
              >
                <span className="truncate font-mono text-xs text-slate-700">{d.domain}</span>
                <Badge color={d.is_verified ? 'emerald' : 'amber'}>{d.type}</Badge>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-4 md:col-span-3">
          <h2 className="text-lg font-bold text-slate-900">
            Event dari {tenant.name} ({events.length})
          </h2>
          {events.length === 0 ? (
            <Card>
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Calendar className="h-10 w-10 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  Belum ada event tayang dari penyelenggara ini.
                </p>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {events.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
