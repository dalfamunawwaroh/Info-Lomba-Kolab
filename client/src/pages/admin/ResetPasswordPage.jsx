import { useState, useEffect, useCallback } from 'react';
import {
  KeyRound, Mail, Send, XCircle, RefreshCw, Clock, CheckCircle2,
  AlertTriangle, ShieldCheck, User, Search, MailWarning,
} from 'lucide-react';
import useUIStore from '@/store/uiStore';
import resetService from '@/services/resetService';

const STATUS_META = {
  pending: { label: 'Menunggu Dikirim', cls: 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30', icon: Clock },
  sent: { label: 'Kode Terkirim', cls: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30', icon: CheckCircle2 },
  used: { label: 'Sudah Dipakai', cls: 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/15', icon: CheckCircle2 },
  expired: { label: 'Kedaluwarsa', cls: 'bg-orange-100 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30', icon: AlertTriangle },
  cancelled: { label: 'Dibatalkan', cls: 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-white/15', icon: XCircle },
  superseded: { label: 'Digantikan', cls: 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-white/15', icon: XCircle },
};

export default function ResetPasswordPage() {
  const addToast = useUIStore((s) => s.addToast);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState(''); // '' = aktif (pending+sent)
  const [search, setSearch] = useState('');
  const [smtpEnabled, setSmtpEnabled] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await resetService.list(filter || undefined);
      setItems(res.data || []);
      if (typeof res.meta?.smtp_enabled === 'boolean') setSmtpEnabled(res.meta.smtp_enabled);
    } catch (err) {
      addToast({ type: 'error', message: err.response?.data?.message || 'Gagal memuat permintaan reset' });
    } finally {
      setLoading(false);
    }
  }, [filter, addToast]);

  useEffect(() => { load(); }, [load]);

  const handleSend = async (item) => {
    setBusyId(item.id);
    try {
      const res = await resetService.sendCode(item.id);
      addToast({ type: 'success', message: res.message || `Kode terkirim ke ${item.email}` });
      load();
    } catch (err) {
      addToast({ type: 'error', message: err.response?.data?.message || 'Gagal mengirim kode' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (item) => {
    setBusyId(item.id);
    try {
      const res = await resetService.cancel(item.id);
      addToast({ type: 'success', message: res.message || 'Permintaan dibatalkan' });
      load();
    } catch (err) {
      addToast({ type: 'error', message: err.response?.data?.message || 'Gagal membatalkan' });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = items.filter((i) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (i.email || '').toLowerCase().includes(q) || (i.user?.name || '').toLowerCase().includes(q);
  });

  const counts = {
    pending: items.filter((i) => i.status === 'pending').length,
    sent: items.filter((i) => i.status === 'sent').length,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <KeyRound className="text-[#6C1B75] dark:text-purple-300" size={26} />
            Reset Password
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kelola permintaan lupa password dan kirim kode verifikasi 6 digit ke email pengguna.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#15181e] hover:bg-slate-50 dark:hover:bg-white/5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Muat Ulang
        </button>
      </div>

      {/* Peringatan SMTP mati */}
      {!smtpEnabled && (
        <div className="flex items-start gap-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 rounded-xl p-4">
          <MailWarning size={18} className="text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-amber-800 dark:text-amber-200">SMTP belum dikonfigurasi</p>
            <p className="text-amber-700 dark:text-amber-300/90 mt-0.5">
              Lengkapi <code className="bg-amber-100 dark:bg-amber-500/20 px-1 rounded">SMTP_HOST</code>,{' '}
              <code className="bg-amber-100 dark:bg-amber-500/20 px-1 rounded">SMTP_USER</code>, dan{' '}
              <code className="bg-amber-100 dark:bg-amber-500/20 px-1 rounded">SMTP_PASS</code> di <code>.env</code> server
              agar kode bisa dikirim otomatis.
            </p>
          </div>
        </div>
      )}

      {/* Statistik ringkas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <StatBox label="Menunggu Dikirim" value={counts.pending} icon={Clock} color="amber" />
        <StatBox label="Kode Terkirim" value={counts.sent} icon={CheckCircle2} color="emerald" />
        <StatBox label="Total Ditampilkan" value={filtered.length} icon={Mail} color="purple" />
      </div>

      {/* Filter + pencarian */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari email atau nama pengguna..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#15181e] text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-4 focus:ring-[#6C1B75]/10 focus:border-[#6C1B75] dark:focus:border-purple-400"
          />
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#15181e] text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-4 focus:ring-[#6C1B75]/10 focus:border-[#6C1B75] dark:focus:border-purple-400"
        >
          <option value="">Aktif (pending + terkirim)</option>
          <option value="pending">Menunggu dikirim</option>
          <option value="sent">Kode terkirim</option>
          <option value="used">Sudah dipakai</option>
          <option value="expired">Kedaluwarsa</option>
          <option value="all">Semua status</option>
        </select>
      </div>

      {/* Daftar */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-100 dark:bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#15181e] border border-slate-200 dark:border-white/10 rounded-2xl">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck size={26} className="text-slate-400 dark:text-slate-500" />
          </div>
          <p className="font-bold text-slate-700 dark:text-slate-200">Tidak ada permintaan reset</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Permintaan akan muncul di sini saat pengguna menekan &ldquo;Lupa Password&rdquo;.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.pending;
            const StatusIcon = meta.icon;
            const canSend = item.status === 'pending' || item.status === 'sent';
            const busy = busyId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-[#15181e] border border-slate-200 dark:border-white/10 rounded-2xl p-4 sm:p-5 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${meta.cls}`}>
                        <StatusIcon size={12} />
                        {meta.label}
                      </span>
                      {item.is_expired && item.status === 'sent' && (
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30">
                          Kode kedaluwarsa
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                      <User size={14} className="text-slate-400 dark:text-slate-500 shrink-0" />
                      {item.user?.name || item.user_name || 'Pengguna'}
                    </p>
                    <p className="text-sm text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                      <Mail size={13} className="text-slate-400 dark:text-slate-500 shrink-0" />
                      {item.email}
                    </p>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 flex-wrap">
                      <span>Diminta: {fmt(item.created_at)}</span>
                      {item.sent_at && <span>Dikirim: {fmt(item.sent_at)}</span>}
                      {item.attempts > 0 && <span className="text-amber-600 dark:text-amber-400 font-semibold">{item.attempts}x percobaan</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canSend && (
                      <button
                        onClick={() => handleSend(item)}
                        disabled={busy}
                        className="inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-gradient-to-r from-[#6C1B75] to-[#9333EA] text-white text-sm font-bold hover:from-[#5a1663] hover:to-[#7C2D8C] transition-all disabled:opacity-50"
                      >
                        <Send size={15} className={busy ? 'animate-pulse' : ''} />
                        {item.status === 'sent' ? 'Kirim Ulang' : 'Kirim Kode'}
                      </button>
                    )}
                    {canSend && (
                      <button
                        onClick={() => handleCancel(item)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-500/10 hover:border-red-200 dark:hover:border-red-500/30 hover:text-red-600 dark:hover:text-red-300 transition-colors disabled:opacity-50"
                      >
                        <XCircle size={15} />
                        Batal
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value, icon: Icon, color }) {
  const palette = {
    amber: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/25',
    emerald: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/25',
    purple: 'bg-[#6C1B75]/10 dark:bg-[#9333EA]/15 text-[#4A1152] dark:text-purple-200 border-[#6C1B75]/30 dark:border-purple-400/30',
  }[color];

  return (
    <div className={`rounded-xl border p-3.5 ${palette}`}>
      <div className="flex items-center gap-2">
        <Icon size={15} />
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <p className="text-2xl font-extrabold mt-1">{value}</p>
    </div>
  );
}

function fmt(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}
