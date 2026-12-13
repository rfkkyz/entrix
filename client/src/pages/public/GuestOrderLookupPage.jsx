import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Search, Ticket } from 'lucide-react';
import { lookupGuestOrderRequest } from '../../services/checkoutService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

export function GuestOrderLookupPage() {
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();

  async function onSubmit(values) {
    setErrorMsg('');
    try {
      const res = await lookupGuestOrderRequest({
        order_number: values.order_number.trim().toUpperCase(),
        email: values.email.trim().toLowerCase(),
      });
      sessionStorage.setItem(`order_token_${res.orderNumber}`, res.guestAccessToken);
      navigate(`/checkout/order/${res.orderNumber}?token=${encodeURIComponent(res.guestAccessToken)}`);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Pesanan tidak ditemukan. Periksa kembali nomor pesanan & email Anda.'
      );
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card
        title="Cek Pesanan & E-Tiket Tamu"
        subtitle="Beli tanpa login? Masukkan nomor pesanan dan email Anda untuk membuka e-tiket & unduh PDF."
      >
        {errorMsg && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nomor Pesanan"
            placeholder="Contoh: ORD-20261213-A1B2C3"
            error={errors.order_number?.message}
            {...register('order_number', { required: 'Nomor pesanan wajib diisi.' })}
          />
          <Input
            label="Email Pemesan"
            type="email"
            placeholder="nama@email.com"
            error={errors.email?.message}
            {...register('email', { required: 'Email pemesan wajib diisi.' })}
          />
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            <Search className="h-4 w-4" />
            {isSubmitting ? 'Mencari...' : 'Buka E-Tiket Saya'}
          </Button>
        </form>

        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <Ticket className="h-4 w-4 text-indigo-500" />
          Pembeli tidak wajib membuat akun untuk cek pesanan maupun unduh e-tiket PDF.
        </div>
      </Card>
    </div>
  );
}
