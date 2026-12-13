import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  CreditCard,
  Lock,
  Minus,
  Plus,
  Tag,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { fetchPublicEventBySlug } from '../../services/eventService';
import { createOrderRequest, quoteCheckoutRequest } from '../../services/checkoutService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { CheckoutStepper } from '../../components/CheckoutStepper';

const PAYMENT_METHODS = [
  { code: 'qris', label: 'QRIS (Semua E-Wallet & Mobile Banking)' },
  { code: 'va_bca', label: 'Virtual Account BCA' },
  { code: 'va_bni', label: 'Virtual Account BNI' },
  { code: 'va_bri', label: 'Virtual Account BRI' },
  { code: 'va_mandiri', label: 'Virtual Account Mandiri' },
  { code: 'gopay', label: 'GoPay' },
  { code: 'ovo', label: 'OVO' },
  { code: 'dana', label: 'DANA' },
  { code: 'shopeepay', label: 'ShopeePay' },
  { code: 'credit_card', label: 'Kartu Kredit / Debit Online (Visa / Mastercard)' },
];

export function CheckoutPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [quantities, setQuantities] = useState({});
  const [pwywPrices, setPwywPrices] = useState({});
  const [step, setStep] = useState(1);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [customAnswers, setCustomAnswers] = useState({});
  const [promoError, setPromoError] = useState('');
  const [submitError, setSubmitError] = useState('');

  const eventQuery = useQuery({
    queryKey: ['public-event-detail', slug],
    queryFn: () => fetchPublicEventBySlug(slug),
    enabled: Boolean(slug),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm();

  useEffect(() => {
    if (user) {
      reset({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
      });
    }
  }, [user, reset]);

  const selectedItems = useMemo(() => {
    if (!eventQuery.data?.ticketTypes) return [];
    return eventQuery.data.ticketTypes
      .filter((tt) => (quantities[tt.id] || 0) > 0)
      .map((tt) => ({
        ticket_type_id: tt.id,
        quantity: quantities[tt.id],
        ...(tt.pricing_type === 'pay_what_you_want'
          ? { custom_price: Number(pwywPrices[tt.id] ?? tt.price) }
          : {}),
        attendees: [
          {
            custom_answers: customAnswers,
          },
        ],
      }));
  }, [eventQuery.data, quantities, pwywPrices, customAnswers]);

  const quoteQuery = useQuery({
    queryKey: ['checkout-quote', slug, selectedItems, appliedPromo],
    queryFn: () =>
      quoteCheckoutRequest({
        event_slug: slug,
        items: selectedItems,
        promo_code: appliedPromo || null,
      }),
    enabled: selectedItems.length > 0,
    retry: false,
  });

  const createOrderMutation = useMutation({
    mutationFn: (buyer) =>
      createOrderRequest({
        event_slug: slug,
        items: selectedItems,
        promo_code: appliedPromo || null,
        buyer,
        payment_method: paymentMethod,
      }),
    onSuccess: (data) => {
      if (data.guestAccessToken) {
        sessionStorage.setItem(`order_token_${data.order.order_number}`, data.guestAccessToken);
      }
      const tokenQuery = data.guestAccessToken && !user ? `?token=${data.guestAccessToken}` : '';
      navigate(`/checkout/order/${data.order.order_number}${tokenQuery}`, { replace: true });
    },
    onError: (err) => {
      setSubmitError(err.response?.data?.message || 'Gagal membuat pesanan.');
    },
  });

  function updateQty(ticketType, delta) {
    setQuantities((prev) => {
      const current = prev[ticketType.id] || 0;
      const maxAllowed = Math.min(ticketType.max_per_order, ticketType.remaining_quota);
      const next = Math.max(0, Math.min(maxAllowed, current + delta));
      return { ...prev, [ticketType.id]: next };
    });
  }

  async function handleApplyPromo() {
    setPromoError('');
    if (selectedItems.length === 0) {
      setPromoError('Pilih minimal 1 tiket terlebih dahulu.');
      return;
    }
    try {
      await quoteCheckoutRequest({
        event_slug: slug,
        items: selectedItems,
        promo_code: promoInput.trim(),
      });
      setAppliedPromo(promoInput.trim().toUpperCase());
    } catch (err) {
      setAppliedPromo('');
      setPromoError(err.response?.data?.message || 'Kode promo tidak valid.');
    }
  }

  if (eventQuery.isLoading) {
    return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-slate-500">Memuat checkout...</div>;
  }

  const event = eventQuery.data;
  if (!event) {
    return <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-rose-600">Event tidak ditemukan.</div>;
  }

  const quote = quoteQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        to={`/event/${slug}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Detail Event
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">Checkout Tiket — {event.title}</h1>
        <p className="text-sm text-slate-500">
          {user
            ? `Membeli sebagai ${user.name} (${user.email})`
            : 'Mode Guest Checkout aktif — Anda tetap bisa beli tanpa login.'}
        </p>
      </div>

      <CheckoutStepper activeStep={step} />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Kolom Kiri: Pilih Tiket (Step 1) atau Data Pemesan & QRIS (Step 2) */}
        <div className="space-y-6 lg:col-span-2">
          {step === 1 && (
            <Card title="Langkah 1: Pilih Kategori Tiket">
            <div className="space-y-3">
              {event.ticketTypes?.map((tt) => {
                const qty = quantities[tt.id] || 0;
                return (
                  <div
                    key={tt.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-slate-900">{tt.name}</p>
                        {tt.bundle_size > 1 && (
                          <Badge color="emerald">Bundling {tt.bundle_size} Tiket</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {tt.pricing_type === 'free'
                          ? 'Gratis'
                          : tt.pricing_type === 'pay_what_you_want'
                            ? `Bayar Sesukanya (min Rp ${Number(tt.min_pwyw_price).toLocaleString('id-ID')})`
                            : `Rp ${Number(tt.pricing.basePrice).toLocaleString('id-ID')}`}{' '}
                        • Sisa: {tt.remaining_quota}
                      </p>
                      {tt.pricing_type === 'pay_what_you_want' && (
                        <div className="pt-1">
                          <input
                            type="number"
                            min={tt.min_pwyw_price}
                            value={pwywPrices[tt.id] ?? tt.price}
                            onChange={(e) =>
                              setPwywPrices((p) => ({ ...p, [tt.id]: e.target.value }))
                            }
                            className="w-44 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                            placeholder="Nominal pilihan Anda"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={qty <= 0}
                        onClick={() => updateQty(tt, -1)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-8 text-center text-sm font-bold">{qty}</span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={tt.is_sold_out || qty >= Math.min(tt.max_per_order, tt.remaining_quota)}
                        onClick={() => updateQty(tt, 1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                className="bg-rose-600 hover:bg-rose-700"
                disabled={selectedItems.length === 0}
                onClick={() => setStep(2)}
              >
                Lanjut ke Data Pemesan →
              </Button>
            </div>
          </Card>
          )}

          {step === 2 && (
          <>
          <Card title="Langkah 2: Data Pemesan & Pengiriman E-Tiket">
            <form id="checkout-form" onSubmit={handleSubmit((v) => createOrderMutation.mutate(v))} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Nama Lengkap"
                  placeholder="Sesuai KTP/identitas"
                  error={errors.name?.message}
                  {...register('name', { required: 'Nama pemesan wajib diisi.' })}
                />
                <Input
                  label="Email (untuk E-Tiket PDF)"
                  type="email"
                  placeholder="nama@email.com"
                  error={errors.email?.message}
                  {...register('email', { required: 'Email wajib diisi.' })}
                />
              </div>
              <Input
                label="Nomor WhatsApp (untuk notifikasi E-Tiket)"
                placeholder="081234567890"
                error={errors.phone?.message}
                {...register('phone', { required: 'Nomor WhatsApp wajib diisi.' })}
              />

              {event.custom_form_fields?.length > 0 && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Data Tambahan Peserta
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {event.custom_form_fields.map((field) => (
                      <div key={field.name} className="space-y-1">
                        <label className="block text-sm font-medium text-slate-700">
                          {field.label}
                        </label>
                        {field.type === 'select' ? (
                          <select
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            value={customAnswers[field.name] || ''}
                            onChange={(e) =>
                              setCustomAnswers((p) => ({ ...p, [field.name]: e.target.value }))
                            }
                          >
                            <option value="">Pilih...</option>
                            {field.options?.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            value={customAnswers[field.name] || ''}
                            onChange={(e) =>
                              setCustomAnswers((p) => ({ ...p, [field.name]: e.target.value }))
                            }
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          </Card>

          {(!quote || quote.totalAmount > 0) && (
            <Card title="3. Metode Pembayaran">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {PAYMENT_METHODS.map((pm) => (
                  <label
                    key={pm.code}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm transition ${
                      paymentMethod === pm.code
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value={pm.code}
                      checked={paymentMethod === pm.code}
                      onChange={() => setPaymentMethod(pm.code)}
                    />
                    <CreditCard className="h-4 w-4 text-indigo-600" />
                    <span className="font-medium">{pm.label}</span>
                  </label>
                ))}
              </div>
            </Card>
          )}
          <div className="flex justify-start">
            <Button type="button" variant="secondary" size="sm" onClick={() => setStep(1)}>
              ← Kembali Ubah Tiket
            </Button>
          </div>
          </>
          )}
        </div>

        {/* Kolom Kanan: Promo & Ringkasan Harga All-In */}
        <div className="space-y-6">
          <Card title="Ringkasan Pesanan">
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Kode promo (mis. ENTRIXHEMAT)"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase"
                />
                <Button type="button" variant="secondary" size="sm" onClick={handleApplyPromo}>
                  <Tag className="h-3.5 w-3.5" />
                  Pakai
                </Button>
              </div>
              {promoError && <p className="text-xs text-rose-600">{promoError}</p>}
              {appliedPromo && (
                <p className="text-xs font-medium text-emerald-700">
                  Promo <strong>{appliedPromo}</strong> diterapkan!
                </p>
              )}

              {selectedItems.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Pilih tiket untuk melihat rincian harga all-in.
                </p>
              ) : quoteQuery.isLoading ? (
                <p className="text-xs text-slate-500">Menghitung rincian...</p>
              ) : quote ? (
                <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
                  {quote.items.map((i) => (
                    <div key={i.ticket_type_id} className="flex justify-between text-xs text-slate-600">
                      <span>
                        {i.name} × {i.quantity}
                      </span>
                      <span>Rp {Number(i.subtotal_amount).toLocaleString('id-ID')}</span>
                    </div>
                  ))}
                  {quote.discountAmount > 0 && (
                    <div className="flex justify-between text-xs font-medium text-emerald-700">
                      <span>Diskon Promo</span>
                      <span>- Rp {Number(quote.discountAmount).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Biaya Platform</span>
                    <span>
                      {quote.feePayer === 'organizer'
                        ? 'Rp 0 (Ditanggung EO)'
                        : `Rp ${Number(quote.platformFeeAmount).toLocaleString('id-ID')}`}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-indigo-700">
                    <span>Total Bayar</span>
                    <span>Rp {Number(quote.totalAmount).toLocaleString('id-ID')}</span>
                  </div>
                </div>
              ) : null}

              {submitError && (
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {submitError}
                </div>
              )}

              {step === 1 ? (
                <Button
                  type="button"
                  className="w-full bg-rose-600 hover:bg-rose-700"
                  disabled={selectedItems.length === 0}
                  onClick={() => setStep(2)}
                >
                  <Ticket className="h-4 w-4" />
                  Lanjut ke Data Pemesan →
                </Button>
              ) : (
                <Button
                  type="submit"
                  form="checkout-form"
                  className="w-full bg-rose-600 hover:bg-rose-700"
                  disabled={selectedItems.length === 0 || createOrderMutation.isPending}
                >
                  <Ticket className="h-4 w-4" />
                  {createOrderMutation.isPending
                    ? 'Mengunci Stok...'
                    : quote?.totalAmount === 0
                      ? 'Ambil Tiket Gratis'
                      : 'Lanjut ke Pembayaran →'}
                </Button>
              )}

              <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500">
                <Lock className="h-3 w-3" />
                Stok dikunci selama 10 menit saat Anda melanjutkan pembayaran.
              </p>
              {user && (
                <p className="flex items-center justify-center gap-1 text-[11px] text-emerald-600">
                  <UserCheck className="h-3 w-3" />
                  Tiket otomatis tersimpan di menu Tiket Saya.
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
