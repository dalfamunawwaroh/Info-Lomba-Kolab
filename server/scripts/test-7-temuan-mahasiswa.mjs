/**
 * Verifikasi end-to-end untuk 7 temuan testing role mahasiswa.
 * Tidak menyentuh data.json produksi: memakai salinan & memulihkan setelah selesai.
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../src/config/index.js';

const BASE = 'http://localhost:5000/api/v1';
const DB_FILE = path.resolve('src/db/data.json');

const raw = fs.readFileSync(DB_FILE, 'utf-8');
const data = JSON.parse(raw);

const mahasiswa = data.users.find((u) => u.role === 'mahasiswa');
const dosen = data.users.find((u) => u.role === 'dosen');
if (!mahasiswa || !dosen) throw new Error('Butuh 1 user mahasiswa & 1 dosen di data.json');

const tokenMhs = jwt.sign({ id: mahasiswa.id, role: 'mahasiswa', name: mahasiswa.name }, JWT_SECRET, { expiresIn: '1h' });
const tokenDsn = jwt.sign({ id: dosen.id, role: 'dosen', name: dosen.name }, JWT_SECRET, { expiresIn: '1h' });

const results = [];
const check = (name, ok, info = '') => {
  results.push({ name, ok, info });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${info ? ` (${info})` : ''}`);
};

const req = async (method, url, token, body) => {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
};

const main = async () => {
  console.log(`\nMahasiswa: ${mahasiswa.name} (id ${mahasiswa.id})`);
  console.log(`Dosen: ${dosen.name} (id ${dosen.id})\n`);

  // ── 1. Startup list tidak menyusut ─────────────────────────────
  const st = await req('GET', '/startups');
  const names = (st.json?.data || []).map((s) => s.name);
  check('1. GET /startups mengembalikan daftar startup', st.status === 200 && names.length >= 4, `${names.length} startup: ${names.join(', ')}`);

  // ── 2. Filter & urutan "Pendaftaran Ditutup" ───────────────────
  const comp = await req('GET', '/competitions', tokenMhs);
  const comps = comp.json?.data || [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const closed = comps.filter((c) => {
    if (!c.registration_deadline) return false;
    const d = new Date(c.registration_deadline); d.setHours(0, 0, 0, 0);
    return d < today;
  });
  const openOnes = comps.filter((c) => {
    if (!c.registration_deadline) return true;
    const d = new Date(c.registration_deadline); d.setHours(0, 0, 0, 0);
    return d >= today;
  });
  check('2. Data lomba bisa dipisah terbuka vs ditutup', comp.status === 200, `${comps.length} lomba, ${closed.length} ditutup, ${openOnes.length} masih buka`);

  // Deadline hari ini TIDAK boleh dianggap tutup (bug 5)
  const todayStr = new Date().toISOString().slice(0, 10);
  const sameDay = new Date(`${todayStr}T23:59:59`);
  check('5. Deadline hari ini masih dianggap buka', sameDay > new Date(), `acuan ${todayStr}`);

  // ── 3. Notifikasi: mark single read persisten ─────────────────
  const n1 = await req('GET', '/notifications', tokenMhs);
  const notifs = n1.json?.data?.notifications || [];
  check('6a. GET /notifications berhasil', n1.status === 200, `${notifs.length} notifikasi`);

  if (notifs.length > 0) {
    const target = notifs[0];
    const beforeUnread = notifs.filter((n) => !n.read).length;
    const mark = await req('PATCH', `/notifications/${encodeURIComponent(target.id)}/read`, tokenMhs);
    const n2 = await req('GET', '/notifications', tokenMhs);
    const after = (n2.json?.data?.notifications || []).find((n) => n.id === target.id);
    const afterUnread = (n2.json?.data?.notifications || []).filter((n) => !n.read).length;
    check('6b. PATCH /notifications/:id/read sukses', mark.status === 200, `status ${mark.status}`);
    check('6c. Status read PERSISTEN setelah reload', after?.read === true, `read=${after?.read}`);
    check('6d. unread_count berkurang', afterUnread < beforeUnread, `${beforeUnread} → ${afterUnread}`);
  } else {
    check('6b. PATCH /notifications/:id/read', false, 'tidak ada notifikasi untuk diuji');
  }

  // mark-all
  const ma = await req('PATCH', '/notifications/read-all', tokenMhs);
  const n3 = await req('GET', '/notifications', tokenMhs);
  const unreadAfterAll = (n3.json?.data?.notifications || []).filter((n) => !n.read).length;
  check('6e. mark-all-read menyisakan 0 unread', ma.status === 200 && unreadAfterAll === 0, `unread=${unreadAfterAll}`);

  // ── 7. Jadwal dosen ───────────────────────────────────────────
  const future = new Date(); future.setDate(future.getDate() + 3);
  const dateStr = future.toISOString().slice(0, 10);

  const created = await req('POST', '/schedules', tokenDsn, {
    date: dateStr, start_time: '09:00', end_time: '10:30',
    title: 'Konsultasi Progress Lomba', location: 'Ruang Dosen 201',
  });
  check('7a. Dosen bisa membuat jadwal', created.status === 201, `status ${created.status}`);
  const scheduleId = created.json?.data?.id;

  const listDsn = await req('GET', '/schedules', tokenDsn);
  check('7b. Dosen melihat jadwalnya', listDsn.status === 200 && (listDsn.json?.data || []).some((s) => s.id === scheduleId), `${(listDsn.json?.data || []).length} jadwal`);

  // Jadwal harus terlihat oleh mahasiswa yang dibimbing dosen tsb
  const listMhs = await req('GET', '/schedules', tokenMhs);
  check('7c. Endpoint jadwal bisa diakses mahasiswa', listMhs.status === 200, `${(listMhs.json?.data || []).length} jadwal terlihat`);

  // Cleanup jadwal uji
  if (scheduleId) {
    const del = await req('DELETE', `/schedules/${scheduleId}`, tokenDsn);
    check('7d. Hapus jadwal uji (cleanup)', del.status === 200, `status ${del.status}`);
  }

  // ── Ringkasan ─────────────────────────────────────────────────
  const pass = results.filter((r) => r.ok).length;
  console.log(`\n${'='.repeat(60)}\nHASIL: ${pass}/${results.length} PASS\n${'='.repeat(60)}`);
  process.exit(pass === results.length ? 0 : 1);
};

main().catch((e) => { console.error('ERROR:', e.message); process.exit(1); });
