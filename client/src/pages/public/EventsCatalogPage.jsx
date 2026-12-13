import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { fetchPublicEvents } from '../../services/eventService';
import { EventCard } from '../../components/EventCard';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';

export function EventsCatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [priceType, setPriceType] = useState(searchParams.get('priceType') || '');
  const [dateFrom, setDateFrom] = useState(searchParams.get('dateFrom') || '');

  const page = Number(searchParams.get('page') || 1);

  const queryFilters = {
    q: searchParams.get('q') || '',
    city: searchParams.get('city') || '',
    category: searchParams.get('category') || '',
    priceType: searchParams.get('priceType') || '',
    dateFrom: searchParams.get('dateFrom') || '',
    page,
    limit: 9,
  };

  const eventsQuery = useQuery({
    queryKey: ['public-events-catalog', queryFilters],
    queryFn: () => fetchPublicEvents(queryFilters),
  });

  function applyFilters(e) {
    e.preventDefault();
    const next = {};
    if (q.trim()) next.q = q.trim();
    if (city.trim()) next.city = city.trim();
    if (category) next.category = category;
    if (priceType) next.priceType = priceType;
    if (dateFrom) next.dateFrom = dateFrom;
    setSearchParams(next);
  }

  function resetFilters() {
    setQ('');
    setCity('');
    setCategory('');
    setPriceType('');
    setDateFrom('');
    setSearchParams({});
  }

  const items = eventsQuery.data?.items || [];
  const pagination = eventsQuery.data?.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Jelajah & Cari Event</h1>
        <p className="text-sm text-slate-500">
          Filter event berdasarkan kota, kategori, tanggal, maupun harga tiket.
        </p>
      </div>

      <Card>
        <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">Kata Kunci</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Nama event atau topik..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Kota</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Bandung, Jakarta..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Kategori</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Semua Kategori</option>
              <option value="concert">Konser</option>
              <option value="festival">Festival</option>
              <option value="seminar">Seminar / Workshop</option>
              <option value="sports">Olahraga</option>
              <option value="exhibition">Pameran</option>
              <option value="online">Online</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Harga</label>
            <select
              value={priceType}
              onChange={(e) => setPriceType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Semua Harga</option>
              <option value="free">Gratis</option>
              <option value="paid">Berbayar</option>
            </select>
          </div>

          <div className="flex gap-2">
            <Button type="submit" className="flex-1">
              <SlidersHorizontal className="h-4 w-4" />
              Filter
            </Button>
            <Button type="button" variant="secondary" onClick={resetFilters}>
              Reset
            </Button>
          </div>
        </form>
      </Card>

      {eventsQuery.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-slate-600">
            Tidak ditemukan event yang cocok dengan filter Anda.
          </p>
        </Card>
      ) : (
        <>
          <p className="text-xs text-slate-500">Menampilkan {pagination.total} event tayang</p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setSearchParams({ ...queryFilters, page: String(page - 1) })}
              >
                Sebelumnya
              </Button>
              <span className="text-xs text-slate-600">
                Halaman {pagination.page} dari {pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setSearchParams({ ...queryFilters, page: String(page + 1) })}
              >
                Berikutnya
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
