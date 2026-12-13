import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Building2, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

export function RegisterPage() {
  const { registerBuyer, registerOrganizer } = useAuth();
  const navigate = useNavigate();
  const [accountType, setAccountType] = useState('buyer'); // 'buyer' | 'organizer'
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm();

  async function onSubmit(values) {
    setServerError('');
    try {
      if (accountType === 'buyer') {
        await registerBuyer(values);
        navigate('/', { replace: true });
      } else {
        await registerOrganizer(values);
        navigate('/tenant', { replace: true });
      }
    } catch (err) {
      setServerError(err.response?.data?.message || 'Pendaftaran gagal.');
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <Card
        title="Buat Akun Baru"
        subtitle="Daftar sebagai pembeli tiket atau langsung buka akun penyelenggara (EO)"
      >
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setAccountType('buyer')}
            className={`rounded-md py-2 text-xs font-semibold transition ${
              accountType === 'buyer' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <User className="mr-1 inline h-3.5 w-3.5" />
            Pembeli Tiket
          </button>
          <button
            type="button"
            onClick={() => setAccountType('organizer')}
            className={`rounded-md py-2 text-xs font-semibold transition ${
              accountType === 'organizer' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Building2 className="mr-1 inline h-3.5 w-3.5" />
            Penyelenggara (EO)
          </button>
        </div>

        {serverError && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Nama Lengkap"
            placeholder="Contoh: Budi Santoso"
            error={errors.name?.message}
            {...register('name', { required: 'Nama wajib diisi.' })}
          />
          <Input
            label="Email"
            type="email"
            placeholder="budi@email.com"
            error={errors.email?.message}
            {...register('email', { required: 'Email wajib diisi.' })}
          />
          <Input
            label="Nomor WhatsApp"
            placeholder="081234567890"
            {...register('phone')}
          />
          <Input
            label="Kata Sandi (minimal 8 karakter)"
            type="password"
            placeholder="••••••••"
            error={errors.password?.message}
            {...register('password', {
              required: 'Kata sandi wajib diisi.',
              minLength: { value: 8, message: 'Minimal 8 karakter.' },
            })}
          />

          {accountType === 'organizer' && (
            <div className="space-y-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                Profil Organisasi / Tenant
              </p>
              <Input
                label="Nama Organisasi / Event Organizer"
                placeholder="Contoh: Kreasi Panggung Indonesia"
                error={errors.organizationName?.message}
                {...register('organizationName', {
                  required: 'Nama organisasi wajib diisi.',
                })}
              />
              <Input
                label="Slug URL Etalase"
                placeholder="kreasi-panggung"
                helperText="Akan menjadi entrix.id/o/slug-anda dan slug-anda.localhost"
                error={errors.organizationSlug?.message}
                {...register('organizationSlug', {
                  required: 'Slug wajib diisi.',
                  pattern: {
                    value: /^[a-z0-9-]+$/i,
                    message: 'Hanya huruf, angka, dan tanda hubung (-).',
                  },
                })}
              />
              <Input label="Kota Asal" placeholder="Jakarta" {...register('city')} />
            </div>
          )}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting
              ? 'Mendaftarkan...'
              : accountType === 'organizer'
                ? 'Daftar & Buka Dashboard EO'
                : 'Daftar Akun Pembeli'}
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-600">
          Sudah punya akun?{' '}
          <Link to="/login" className="font-semibold text-indigo-600 hover:underline">
            Masuk di sini
          </Link>
        </p>
      </Card>
    </div>
  );
}
