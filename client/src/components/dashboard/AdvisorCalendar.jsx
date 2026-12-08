import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CalendarDays, Clock, MapPin, UserCheck } from 'lucide-react';
import {
  startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval,
  isSameMonth, isSameDay, isToday, addMonths, subMonths, format, parseISO, isValid,
} from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/**
 * Kalender bulanan jadwal dosen pembimbing.
 * Dipakai di dashboard mahasiswa & dosen.
 */
export function AdvisorCalendar({ schedules = [], loading = false, compact = false }) {
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(null);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const s of schedules) {
      const d = s.date ? parseISO(String(s.date)) : null;
      if (!d || !isValid(d)) continue;
      const key = format(d, 'yyyy-MM-dd');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(s);
    }
    return map;
  }, [schedules]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const selectedItems = selected ? byDay.get(format(selected, 'yyyy-MM-dd')) || [] : [];
  const monthCount = useMemo(
    () => schedules.filter((s) => {
      const d = s.date ? parseISO(String(s.date)) : null;
      return d && isValid(d) && isSameMonth(d, cursor);
    }).length,
    [schedules, cursor]
  );

  return (
    <div className="space-y-4">
      {/* Header: navigasi bulan */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[15px] font-black text-slate-900 dark:text-white capitalize">
            {format(cursor, 'MMMM yyyy', { locale: localeId })}
          </p>
          <p className="text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
            {monthCount > 0 ? `${monthCount} jadwal bulan ini` : 'Tidak ada jadwal bulan ini'}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCursor((c) => subMonths(c, 1))}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date())}
            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
          >
            Hari ini
          </button>
          <button
            type="button"
            onClick={() => setCursor((c) => addMonths(c, 1))}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Grid kalender */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden bg-white dark:bg-slate-900/40">
        <div className="grid grid-cols-7 bg-slate-50 dark:bg-white/5 border-b border-slate-200 dark:border-white/10">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1.5 text-center text-[10px] font-black uppercase tracking-wider text-slate-400">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const key = format(d, 'yyyy-MM-dd');
            const items = byDay.get(key) || [];
            const outside = !isSameMonth(d, cursor);
            const active = selected && isSameDay(d, selected);
            return (
              <button
                type="button"
                key={key}
                onClick={() => setSelected(items.length ? d : null)}
                className={cn(
                  'relative aspect-square flex flex-col items-center justify-center text-[12px] font-bold transition-colors border-b border-r border-slate-100 dark:border-white/5 last:border-r-0',
                  outside && 'text-slate-300 dark:text-slate-600',
                  !outside && 'text-slate-700 dark:text-slate-200',
                  items.length > 0 && !active && 'hover:bg-purple-50 dark:hover:bg-purple-500/10',
                  active && 'bg-[#9333EA] text-white',
                  isToday(d) && !active && 'ring-2 ring-inset ring-purple-400/60'
                )}
                title={items.length ? items.map((i) => i.title).join(', ') : undefined}
              >
                <span className={cn(isToday(d) && !active && 'text-purple-700 dark:text-purple-300')}>
                  {format(d, 'd')}
                </span>
                {items.length > 0 && (
                  <span className={cn('mt-0.5 h-1 w-1 rounded-full', active ? 'bg-white' : 'bg-[#9333EA]')} />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Detail jadwal terpilih / daftar berikutnya */}
      {!compact && (
        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
            {selected ? format(selected, 'EEEE, dd MMMM yyyy', { locale: localeId }) : 'Jadwal Terdekat'}
          </p>
          {loading ? (
            <div className="h-16 rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse" />
          ) : (selected ? selectedItems : schedules.slice(0, 3)).length === 0 ? (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400">
              <CalendarDays size={15} className="shrink-0" />
              <p className="text-[12px] font-semibold">Belum ada jadwal dosen.</p>
            </div>
          ) : (
            (selected ? selectedItems : schedules.slice(0, 3)).map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/50"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100 leading-snug">{s.title}</p>
                  {s.date && (
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 bg-purple-500/10 px-1.5 py-0.5 rounded shrink-0">
                      {format(parseISO(String(s.date)), 'dd MMM')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {(s.start_time || s.end_time) && (
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} />
                      {s.start_time || '—'}{s.end_time ? `–${s.end_time}` : ''}
                    </span>
                  )}
                  {s.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={11} />
                      {s.location}
                    </span>
                  )}
                  {s.advisor_name && (
                    <span className="inline-flex items-center gap-1">
                      <UserCheck size={11} />
                      {s.advisor_name}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default AdvisorCalendar;
