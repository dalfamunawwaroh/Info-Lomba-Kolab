import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Lock, Eye, EyeOff, CheckCircle2, ArrowRight, ArrowLeft, ShieldCheck,
  Mail, KeyRound, AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { validateEmail, validatePassword } from '@/utils/validators';
import authService from '@/services/authService';

function ResetPasswordForm() {
  const [searchParams] = useSearchParams();

  // step 1 = verifikasi kode OTP · step 2 = buat password baru · done = sukses
  const [step, setStep] = useState('verify');
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [form, setForm] = useState({ password: '', password_confirm: '' });

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const passwordChecks = {
    length: form.password.length >= 8,
    upper: /[A-Z]/.test(form.password),
    number: /[0-9]/.test(form.password),
    symbol: /[^A-Za-z0-9]/.test(form.password),
    match: form.password.length > 0 && form.password === form.password_confirm,
  };

  const clearError = (name) => {
    if (errors[name]) setErrors((p) => ({ ...p, [name]: '' }));
    if (serverError) setServerError('');
  };

  /* ── Langkah 1: verifikasi kode OTP ── */
  const handleVerify = async (e) => {
    e.preventDefault();
    const errs = {};
    const emailErr = validateEmail(email);
    if (emailErr) errs.email = emailErr;
    if (!code.trim()) errs.code = 'Kode verifikasi wajib diisi';
    else if (!/^\d{6}$/.test(code.trim())) errs.code = 'Kode verifikasi terdiri dari 6 angka';
    setErrors(errs);
    setServerError('');
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const res = await authService.verifyResetCode({ email: email.trim(), code: code.trim() });
      setResetToken(res.data.reset_token);
      setStep('password');
    } catch (err) {
      setServerError(err.response?.data?.message || 'Verifikasi gagal. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  /* ── Langkah 2: simpan password baru ── */
  const handleReset = async (e) => {
    e.preventDefault();
    const errs = {};
    const p = validatePassword(form.password);
    if (p) errs.password = p;
    if (form.password !== form.password_confirm) errs.password_confirm = 'Password tidak cocok';
    setErrors(errs);
    setServerError('');
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      await authService.resetPassword({
        email: email.trim(),
        reset_token: resetToken,
        password: form.password,
      });
      setStep('done');
    } catch (err) {
      setServerError(err.response?.data?.message || 'Gagal menyimpan password. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  /* ── Sukses ── */
  if (step === 'done') {
    return (
      <div className="text-center animate-fade-in py-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-100 flex items-center justify-center mx-auto mb-4 animate-bounce-in">
          <CheckCircle2 className="w-7 h-7 text-emerald-600" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2 tracking-tight">Password Berhasil Diubah!</h2>
        <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
          Password akun <span className="font-semibold text-slate-900">{email}</span> sudah diperbarui.
          Silakan login dengan password baru.
        </p>
        <Link to="/login">
          <Button className="w-full h-12 sm:h-13 rounded-xl sm:rounded-2xl font-bold text-sm bg-gradient-to-r from-[#6C1B75] to-[#9333EA] hover:from-[#5a1663] hover:to-[#7C2D8C] transition-all duration-300 hover:shadow-xl hover:shadow-[#6C1B75]/25">
            <span className="flex items-center justify-center">
              Login Sekarang
              <ArrowRight size={16} className="ml-2" />
            </span>
          </Button>
        </Link>
      </div>
    );
  }

  /* ── Langkah 2: form password baru ── */
  if (step === 'password') {
    return (
      <div className="w-full">
        <div className="mb-5 text-center">
          <div className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-700 text-[11px] sm:text-xs font-semibold px-3 py-1 rounded-full mb-3">
            <CheckCircle2 size={13} /> Kode Terverifikasi
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Buat Password Baru</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
            Kode untuk <span className="font-semibold text-slate-700">{email}</span> sudah benar.
            Sekarang tentukan password baru kamu.
          </p>
        </div>

        <form onSubmit={handleReset} className="space-y-4 sm:space-y-5">
          {serverError && (
            <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl p-3.5 animate-fade-in">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span className="font-medium">{serverError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-700 ml-1">Password Baru</label>
            <div className="relative group">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 sm:h-5 sm:w-5 text-slate-400 group-focus-within:text-[#6C1B75] transition-colors" />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Password baru"
                value={form.password}
                onChange={(e) => { setForm((p) => ({ ...p, password: e.target.value })); clearError('password'); }}
                className={`w-full h-12 sm:h-13 pl-11 pr-11 rounded-xl sm:rounded-2xl border text-sm transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-[#6C1B75]/10 focus:border-[#6C1B75] focus:bg-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)] ${errors.password ? 'border-red-300 bg-red-50 text-red-900' : 'border-slate-200 bg-slate-50 hover:bg-slate-100/50 text-slate-800'}`}
                autoFocus
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#6C1B75] transition-colors p-1 rounded-md hover:bg-slate-100">
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-red-500 animate-fade-in ml-1 font-medium">{errors.password}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs sm:text-sm font-bold text-slate-700 ml-1">Konfirmasi Password Baru</label>
            <div className="relative group">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 sm:h-5 sm:w-5 text-slate-400 group-focus-within:text-[#6C1B75] transition-colors" />
              <input
                type="password"
                placeholder="Ulangi password baru"
                value={form.password_confirm}
                onChange={(e) => { setForm((p) => ({ ...p, password_confirm: e.target.value })); clearError('password_confirm'); }}
                className={`w-full h-12 sm:h-13 pl-11 pr-4 rounded-xl sm:rounded-2xl border text-sm transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-[#6C1B75]/10 focus:border-[#6C1B75] focus:bg-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)] ${errors.password_confirm ? 'border-red-300 bg-red-50 text-red-900' : 'border-slate-200 bg-slate-50 hover:bg-slate-100/50 text-slate-800'}`}
              />
            </div>
            {errors.password_confirm && <p className="text-xs text-red-500 animate-fade-in ml-1 font-medium">{errors.password_confirm}</p>}
          </div>

          <div className="bg-slate-50 border border-slate-200/50 rounded-xl sm:rounded-2xl p-3.5 sm:p-4 space-y-2">
            <p className="text-xs font-bold text-slate-700 mb-1.5">Kekuatan Password</p>
            <div className="grid grid-cols-2 gap-2">
              <PasswordCheck label="Min 8 karakter" ok={passwordChecks.length} />
              <PasswordCheck label="1 huruf besar" ok={passwordChecks.upper} />
              <PasswordCheck label="1 angka" ok={passwordChecks.number} />
              <PasswordCheck label="1 simbol" ok={passwordChecks.symbol} />
              <PasswordCheck label="Password cocok" ok={passwordChecks.match} />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-12 sm:h-13 mt-2 rounded-xl sm:rounded-2xl font-bold text-sm bg-gradient-to-r from-[#6C1B75] to-[#9333EA] hover:from-[#5a1663] hover:to-[#7C2D8C] transition-all duration-300 hover:shadow-xl hover:shadow-[#6C1B75]/25 active:scale-[0.98]"
          >
            {loading ? (
              <span className="flex items-center gap-2 justify-center">
                <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Menyimpan...
              </span>
            ) : (
              <span className="flex items-center justify-center">
                Simpan Password Baru
                <ArrowRight size={16} className="ml-2" />
              </span>
            )}
          </Button>

          <button
            type="button"
            onClick={() => { setStep('verify'); setResetToken(''); setCode(''); setServerError(''); }}
            className="w-full text-xs sm:text-sm text-slate-500 hover:text-[#6C1B75] inline-flex items-center justify-center gap-1.5 font-bold transition-colors"
          >
            <ArrowLeft size={14} />
            Kembali ke verifikasi kode
          </button>
        </form>
      </div>
    );
  }

  /* ── Langkah 1: verifikasi kode OTP ── */
  return (
    <div className="w-full">
      <div className="mb-5 text-center">
        <div className="inline-flex items-center gap-1.5 bg-[#6C1B75]/10 text-[#6C1B75] text-[11px] sm:text-xs font-semibold px-3 py-1 rounded-full mb-3">
          <ShieldCheck size={13} /> Langkah 1 dari 2
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Masukkan Kode Verifikasi</h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
          Masukkan kode 6 digit yang kami kirim ke emailmu. Setelah kode benar, kamu bisa membuat password baru.
        </p>
      </div>

      <form onSubmit={handleVerify} className="space-y-4 sm:space-y-5">
        {serverError && (
          <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl p-3.5 animate-fade-in">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span className="font-medium">{serverError}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs sm:text-sm font-bold text-slate-700 ml-1">Email Terdaftar</label>
          <div className="relative group">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 sm:h-5 sm:w-5 text-slate-400 group-focus-within:text-[#6C1B75] transition-colors" />
            <input
              type="email"
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => { setEmail(e.target.value); clearError('email'); }}
              className={`w-full h-12 sm:h-13 pl-11 pr-4 rounded-xl sm:rounded-2xl border text-sm transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-[#6C1B75]/10 focus:border-[#6C1B75] focus:bg-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)] ${
                errors.email ? 'border-red-300 bg-red-50 text-red-900' : 'border-slate-200 bg-slate-50 hover:bg-slate-100/50 text-slate-800'
              }`}
            />
          </div>
          {errors.email && <p className="text-xs text-red-500 animate-fade-in ml-1 font-medium">{errors.email}</p>}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs sm:text-sm font-bold text-slate-700 ml-1">Kode Verifikasi (6 Digit)</label>
          <div className="relative group">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 sm:h-5 sm:w-5 text-slate-400 group-focus-within:text-[#6C1B75] transition-colors" />
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="Contoh: 483920"
              value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); clearError('code'); }}
              className={`w-full h-12 sm:h-13 pl-11 pr-4 rounded-xl sm:rounded-2xl border text-sm font-bold text-center tracking-[0.5em] transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-[#6C1B75]/10 focus:border-[#6C1B75] focus:bg-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)] ${
                errors.code ? 'border-red-300 bg-red-50 text-red-900' : 'border-slate-200 bg-slate-50 hover:bg-slate-100/50 text-slate-800'
              }`}
              autoFocus
            />
          </div>
          {errors.code && <p className="text-xs text-red-500 animate-fade-in ml-1 font-medium">{errors.code}</p>}
          <p className="text-[11px] text-slate-400 ml-1">
            Kode berlaku 10 menit dan bisa dicoba maksimal 5 kali.
          </p>
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="w-full h-12 sm:h-13 mt-2 rounded-xl sm:rounded-2xl font-bold text-sm bg-gradient-to-r from-[#6C1B75] to-[#9333EA] hover:from-[#5a1663] hover:to-[#7C2D8C] transition-all duration-300 hover:shadow-xl hover:shadow-[#6C1B75]/25 active:scale-[0.98]"
        >
          {loading ? (
            <span className="flex items-center gap-2 justify-center">
              <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Memverifikasi...
            </span>
          ) : (
            <span className="flex items-center justify-center">
              Verifikasi Kode
              <ArrowRight size={16} className="ml-2" />
            </span>
          )}
        </Button>
      </form>

      <div className="relative my-5 sm:my-6">
        <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200/60" /></div>
      </div>

      <div className="text-center space-y-2">
        <Link to="/forgot-password" className="block text-xs sm:text-sm text-slate-500 hover:text-[#6C1B75] font-bold transition-colors">
          Belum punya kode? Ajukan permintaan ulang
        </Link>
        <Link to="/login" className="block text-xs sm:text-sm text-slate-500 hover:text-[#6C1B75] inline-flex items-center gap-1.5 font-bold transition-colors">
          <ArrowRight size={14} className="rotate-180" />
          Kembali ke Login
        </Link>
      </div>
    </div>
  );
}

function PasswordCheck({ label, ok }) {
  return (
    <div className="flex items-center gap-2.5 text-xs">
      <div className={`w-5 h-5 rounded-full flex items-center justify-center transition-all duration-300 ${ok ? 'bg-emerald-100' : 'bg-gray-100'}`}>
        <CheckCircle2 size={12} className={`transition-colors duration-200 ${ok ? 'text-emerald-600' : 'text-gray-300'}`} />
      </div>
      <span className={`transition-colors duration-200 ${ok ? 'text-emerald-700 font-medium' : 'text-gray-500'}`}>{label}</span>
    </div>
  );
}

export { ResetPasswordForm };
