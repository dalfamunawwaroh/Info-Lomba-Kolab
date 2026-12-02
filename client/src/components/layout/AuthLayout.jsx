import { Link, Outlet } from 'react-router-dom';
import { Trophy, ArrowLeft, Users, Rocket, Award, Sparkles } from 'lucide-react';

export function AuthLayout() {
  return (
    <div className="min-h-screen w-full flex font-sans relative bg-white">
      {/* Top Navigation — hanya logo di mobile */}
      <div className="fixed top-0 left-0 right-0 z-50 flex justify-end items-center px-6 py-4 md:hidden">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#6C1B75] to-[#9333EA] flex items-center justify-center text-white">
            <Trophy size={16} />
          </div>
          <span className="text-xl font-extrabold text-slate-800">Ko+Lab</span>
        </Link>
      </div>

      {/* Left Side Panel — purple gradient */}
      <div className="hidden md:flex md:w-5/12 lg:w-[42%] xl:w-2/5 bg-gradient-to-br from-[#2D1B4E] via-[#1E112A] to-[#0F0A1A] text-white flex-col justify-between relative p-8 lg:p-10 overflow-hidden">
        {/* Decorative orbs */}
        <div className="absolute -top-20 -left-20 w-72 h-72 bg-purple-500/20 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute top-1/3 -right-20 w-64 h-64 bg-indigo-500/15 rounded-full blur-[90px] pointer-events-none" />
        <div className="absolute -bottom-20 left-1/4 w-80 h-80 bg-fuchsia-500/10 rounded-full blur-[110px] pointer-events-none" />

        {/* Top Logo */}
        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-3 group">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#6C1B75] flex items-center justify-center shadow-lg shadow-purple-500/30 group-hover:scale-105 transition-transform ring-4 ring-white/10">
              <Trophy className="w-6 h-6 text-white" />
            </div>
            <span className="text-2xl font-black tracking-tight text-white">
              Ko<span className="text-purple-400">+</span>Lab
            </span>
          </Link>
        </div>

        {/* Middle Content */}
        <div className="relative z-10 my-8 space-y-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-1.5 bg-purple-500/15 text-purple-200 border border-purple-400/25 text-xs font-semibold px-3.5 py-1.5 rounded-full">
              <Sparkles size={12} /> Platform #1 Mahasiswa
            </div>
            <h2 className="text-3xl lg:text-4xl font-bold text-white leading-[1.15]">
              Wujudkan Karya &<br />Prestasi Kompetisimu
            </h2>
            <p className="text-sm text-purple-200/70 leading-relaxed max-w-sm">
              Bentuk tim impian, temukan kompetisi terbaik, dan dapatkan bimbingan dosen mentor terpercaya.
            </p>
          </div>

          {/* Feature Highlights */}
          <div className="space-y-4">
            {[
              { icon: Users, text: 'Cari Anggota Tim & Kolaborasi Antar Jurusan' },
              { icon: Award, text: 'Bimbingan Langsung dari Dosen Mentor' },
              { icon: Rocket, text: 'Terhubung dengan Ekosistem Startup' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3.5 text-sm text-purple-100/80">
                <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-400/20 flex items-center justify-center shrink-0 text-purple-300">
                  <item.icon size={16} />
                </div>
                <span className="font-medium leading-snug">{item.text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="relative z-10 pt-4 border-t border-white/10 text-xs text-purple-300/50">
          Platform Kolaborasi Lomba & Startup Indonesia
        </div>
      </div>

      {/* Right Side Panel — clean white */}
      <div className="flex-1 min-h-screen bg-white overflow-y-auto relative">
        {/* Subtle left border/shadow from purple panel */}
        <div className="hidden md:block absolute left-0 top-0 bottom-0 w-px bg-slate-200/60" />

        <div className="min-h-screen flex flex-col justify-center px-6 sm:px-12 lg:px-20 pt-16 pb-24 max-w-xl mx-auto">
          {/* Back link — di atas judul form */}
          <div className="mb-6">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-purple-700 transition-colors group"
            >
              <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
              Kembali ke Beranda
            </Link>
          </div>
          <Outlet />
        </div>

        {/* Footer */}
        <div className="pb-8 pt-4">
          <p className="text-xs text-slate-400 font-medium text-center">
            © {new Date().getFullYear()} Ko+Lab. Platform #1 Mahasiswa Berkarya.
          </p>
        </div>
      </div>
    </div>
  );
}
