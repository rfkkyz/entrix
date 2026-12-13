import { Link } from 'react-router-dom';
import { Calendar, MapPin } from 'lucide-react';
import { Badge } from './ui/Badge';
import { TiltGlassCard } from './ui/TiltGlassCard';

const CATEGORY_LABELS = {
  concert: 'Konser',
  festival: 'Festival',
  seminar: 'Seminar / Workshop',
  sports: 'Olahraga',
  exhibition: 'Pameran',
  online: 'Online',
};

export function formatEventDate(dateString, timezone = 'Asia/Jakarta') {
  if (!dateString) return 'Jadwal menyusul';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone,
    }).format(new Date(dateString));
  } catch {
    return new Date(dateString).toLocaleDateString('id-ID');
  }
}

export function EventCard({ event }) {
  const firstSession = event.sessions?.[0];
  const locationText =
    event.event_format === 'online'
      ? 'Online Event'
      : [event.venue?.city, event.venue?.name].filter(Boolean).join(' • ') || 'Indonesia';

  const priceText = event.is_free_event
    ? 'Gratis'
    : `Mulai Rp ${Number(event.starting_price_all_in || 0).toLocaleString('id-ID')}`;

  return (
    <TiltGlassCard className="overflow-hidden">
      <Link to={`/event/${event.slug}`} className="group flex h-full flex-col">
        <div className="relative aspect-[1200/630] w-full overflow-hidden bg-zinc-900">
          <img
            src={event.og_image_url || event.poster_url || '/favicon.svg'}
            alt={event.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <div className="absolute left-3 top-3 flex gap-1.5">
            <Badge color="rose">{CATEGORY_LABELS[event.category] || event.category}</Badge>
            {event.is_featured && <Badge color="amber">Unggulan</Badge>}
          </div>
          {event.is_sold_out && (
            <div className="absolute right-3 top-3">
              <Badge color="rose">Sold Out</Badge>
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4 text-zinc-100">
          <div className="space-y-2">
            <h3 className="line-clamp-2 text-base font-bold text-white transition group-hover:text-red-400">
              {event.title}
            </h3>
            <div className="space-y-1 text-xs text-zinc-400">
              <p className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-red-500" />
                {formatEventDate(firstSession?.start_at, event.timezone)}
              </p>
              <p className="flex items-center gap-1.5 truncate">
                <MapPin className="h-3.5 w-3.5 text-red-500" />
                {locationText}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
            <div>
              <p className="text-[11px] text-zinc-400">Mulai dari</p>
              <p className="text-sm font-extrabold text-red-500">{priceText}</p>
            </div>
            <span className="rounded-lg bg-red-600/20 px-3 py-1.5 text-xs font-semibold text-red-300 ring-1 ring-red-500/40 transition group-hover:bg-red-600 group-hover:text-white">
              {event.is_sold_out ? 'Habis' : 'Beli Tiket'}
            </span>
          </div>
        </div>
      </Link>
    </TiltGlassCard>
  );
}
