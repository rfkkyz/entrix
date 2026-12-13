import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { KeyRound, Mail, Smartphone } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { requestOtpCode } from '../../services/authService';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

export function LoginPage() {
  const { login, verifyOtp, platformConfig } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('password'); // 'password' | 'otp'
  const [serverError, setServerError] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpPreview, setOtpPreview] = useState('');

  const passwordForm = useForm();
  const otpForm = useForm({ defaultValues: { channel: 'email' } });

  function redirectAfterLogin(user) {
    const from = location.state?.from;
    if (from && from !== '/login') {
      navigate(from, { replace: true });
      return;
    }

    const hasPlatform = user?.memberships?.some((m) => m.scope === 'platform');
    const hasTenantDashboard = user?.memberships?.some(
      (m) => m.scope === 'tenant' && m.permissions?.includes('tenant.dashboard.read')
    );
    const hasScannerOnly = user?.memberships?.some(
      (m) => m.roleCode === 'gate_staff'
    );

    if (hasPlatform) navigate('/admin', { replace: true });
    else if (hasTenantDashboard) navigate('/tenant', { replace: true });
    else if (hasScannerOnly) navigate('/scanner', { replace: true });
    else navigate('/', { replace: true });
  }

  async function onSubmitPassword(values) {
    setServerError('');
    try {
      const data = await login(values);
      redirectAfterLogin(data.user);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Gagal login.');
    }
  }

  async function onRequestOtp() {
    setServerError('');
    const identifier = otpForm.getValues('identifier');
    const channel = otpForm.getValues('channel');
    if (!identifier) {
      setServerError('Masukkan email atau nomor WhatsApp terlebih dahulu.');
      return;
    }
    try {
      const res = await requestOtpCode({ identifier, channel });
      setOtpRequested(true);
      setOtpPreview(res.devOtpPreview || '');
    } catch (err) {
      setServerError(err.response?.data?.message || 'Gagal mengirim OTP.');
    }
  }

  async function onSubmitOtp(values) {
    setServerError('');
    try {
      const data = await verifyOtp({
        identifier: values.identifier,
        code: values.code,
      });
      redirectAfterLogin(data.user);
    } catch (err) {
      setServerError(err.response?.data?.message || 'Verifikasi OTP gagal.');
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card
        title={`Masuk ke ${platformConfig.appName}`}
        subtitle="Gunakan akun pembeli, penyelenggara EO, Gate Staff, atau Super Admin"
      >
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('password');
              setServerError('');
            }}
            className={`rounded-md py-1.5 text-xs font-semibold transition ${
              mode === 'password' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Mail className="mr-1 inline h-3.5 w-3.5" />
            Email & Sandi
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('otp');
              setServerError('');
            }}
            className={`rounded-md py-1.5 text-xs font-semibold transition ${
              mode === 'otp' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Smartphone className="mr-1 inline h-3.5 w-3.5" />
            Kode OTP
          </button>
        </div>

        {serverError && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {serverError}
          </div>
        )}

        {mode === 'password' ? (
          <form onSubmit={passwordForm.handleSubmit(onSubmitPassword)} className="space-y-4">
            <Input
              label="Email"
              type="email"
              placeholder="nama@domain.com"
              error={passwordForm.formState.errors.email?.message}
              {...passwordForm.register('email', { required: 'Email wajib diisi.' })}
            />
            <Input
              label="Kata Sandi"
              type="password"
              placeholder="••••••••"
              error={passwordForm.formState.errors.password?.message}
              {...passwordForm.register('password', { required: 'Kata sandi wajib diisi.' })}
            />
            <Button
              type="submit"
              className="w-full"
              disabled={passwordForm.formState.isSubmitting}
            >
              <KeyRound className="h-4 w-4" />
              {passwordForm.formState.isSubmitting ? 'Memproses...' : 'Masuk'}
            </Button>
          </form>
        ) : (
          <form onSubmit={otpForm.handleSubmit(onSubmitOtp)} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Kanal OTP</label>
              <select
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                {...otpForm.register('channel')}
              >
                <option value="email">Email</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>
            <Input
              label="Email / Nomor WhatsApp"
              placeholder="pembeli@entrix.id atau 0819..."
              {...otpForm.register('identifier', { required: 'Kontak wajib diisi.' })}
            />

            {!otpRequested ? (
              <Button type="button" variant="secondary" className="w-full" onClick={onRequestOtp}>
                Kirim Kode OTP
              </Button>
            ) : (
              <>
                {otpPreview && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                    Mode Dev Lokal — Kode OTP: <strong>{otpPreview}</strong>
                  </div>
                )}
                <Input
                  label="Kode OTP (6 digit)"
                  placeholder="123456"
                  maxLength={6}
                  {...otpForm.register('code', { required: 'Kode OTP wajib diisi.' })}
                />
                <Button type="submit" className="w-full">
                  Verifikasi & Masuk
                </Button>
              </>
            )}
          </form>
        )}

        <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
          {platformConfig.googleOAuthEnabled ? (
            <a href="/api/v1/auth/google" className="block">
              <Button variant="secondary" className="w-full">
                Masuk dengan Google
              </Button>
            </a>
          ) : (
            <p className="text-center text-xs text-slate-400">
              Login Google siap diaktifkan via <code>GOOGLE_CLIENT_ID</code> di <code>.env</code>.
            </p>
          )}

          <p className="text-center text-xs text-slate-600">
            Belum punya akun?{' '}
            <Link to="/register" className="font-semibold text-indigo-600 hover:underline">
              Daftar sekarang
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
