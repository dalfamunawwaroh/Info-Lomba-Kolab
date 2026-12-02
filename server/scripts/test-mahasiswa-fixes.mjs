/**
 * Uji 3 perbaikan role mahasiswa:
 *  1. Direktori hanya mahasiswa
 *  2. Register tanpa startup
 *  3. Foto profil (avatar base64)
 * data.json di-backup & dipulihkan otomatis.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB = path.join(__dirname, '../src/db/data.json');
const BASE = process.env.API || 'http://localhost:5000/api/v1';

const backup = fs.readFileSync(DB);
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' :: ' + detail : ''}`);
};

const api = async (method, p, body, token) => {
  const r = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let j = null;
  try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
};

try {
  const login = await api('POST', '/auth/login', { email: 'admin@kolab.id', password: 'KoLab2026!' });
  const A = login.body?.data?.access_token;
  const mhsLogin = await api('POST', '/auth/login', { email: 'dewi.lestari@student.kolab.id', password: 'KoLab2026!' });
  const M = mhsLogin.body?.data?.access_token;
  const mhsId = mhsLogin.body?.data?.user?.id;

  console.log('\n=== 1. DIREKTORI HANYA MAHASISWA ===');
  const dir = await api('GET', '/directory?role=mahasiswa&limit=100', null, M);
  const roles = [...new Set((dir.body?.data || []).map((p) => p.role))];
  check('GET /directory?role=mahasiswa → 200', dir.status === 200, `${dir.body?.data?.length} orang`);
  check('Semua hasil role mahasiswa', roles.length === 1 && roles[0] === 'mahasiswa', `role: ${roles.join(', ')}`);
  check('Tidak ada dosen/admin di hasil', !roles.includes('dosen') && !roles.includes('admin'));

  console.log('\n=== 2. REGISTER TANPA STARTUP ===');
  const stamp = Date.now();
  const noStartup = await api('POST', '/auth/register', {
    name: 'Uji Tanpa Startup',
    email: `tanpa.startup.${stamp}@example.com`,
    password: 'Testing123!',
    role: 'mahasiswa',
    nip_nim: `T${stamp}`,
    // startup_id sengaja tidak dikirim
  });
  check('Register tanpa startup → 201', noStartup.status === 201, noStartup.body?.message);
  check('startup_id null', noStartup.body?.data?.user?.startup_id === null,
    `startup_id=${JSON.stringify(noStartup.body?.data?.user?.startup_id)}`);
  check('startup_name null', noStartup.body?.data?.user?.startup_name === null);

  const badStartup = await api('POST', '/auth/register', {
    name: 'Uji Startup Palsu',
    email: `palsu.${stamp}@example.com`,
    password: 'Testing123!',
    role: 'mahasiswa',
    nip_nim: `P${stamp}`,
    startup_id: 99999,
  });
  check('Startup tidak valid ditolak', badStartup.status === 400, badStartup.body?.message);

  // Ambil ID startup yang benar-benar ada di DB
  const su = await api('GET', '/startups');
  const realStartupId = (su.body?.data || [])[0]?.id;

  const withStartup = await api('POST', '/auth/register', {
    name: 'Uji Dengan Startup',
    email: `dengan.startup.${stamp}@example.com`,
    password: 'Testing123!',
    role: 'mahasiswa',
    nip_nim: `D${stamp}`,
    startup_id: realStartupId,
  });
  check('Register dengan startup tetap jalan → 201', withStartup.status === 201,
    withStartup.body?.message || '');
  check('startup_id terisi', withStartup.body?.data?.user?.startup_id === realStartupId,
    `startup_id=${withStartup.body?.data?.user?.startup_id} vs ${realStartupId}`);

  console.log('\n=== 3. FOTO PROFIL ===');
  // PNG 1x1 transparan
  const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const setAvatar = await api('PATCH', `/users/${mhsId}`, { avatar: png1x1 }, M);
  check('Simpan avatar → 200', setAvatar.status === 200, setAvatar.body?.message);
  check('avatar tersimpan', String(setAvatar.body?.data?.avatar || '').startsWith('data:image/png;base64,'));

  const getAfter = await api('GET', `/users/${mhsId}`, null, M);
  check('avatar terbaca ulang dari DB',
    String(getAfter.body?.data?.avatar || '').startsWith('data:image/png;base64,'));

  const badFormat = await api('PATCH', `/users/${mhsId}`, { avatar: 'bukan-gambar' }, M);
  check('Format bukan gambar ditolak', badFormat.status === 400, badFormat.body?.message);

  const tooBig = await api('PATCH', `/users/${mhsId}`, {
    avatar: 'data:image/jpeg;base64,' + 'A'.repeat(600 * 1024),
  }, M);
  check('Foto >400KB ditolak (413)', tooBig.status === 413, tooBig.body?.message);

  const clearAvatar = await api('PATCH', `/users/${mhsId}`, { avatar: null }, M);
  check('Hapus avatar → 200', clearAvatar.status === 200);
  check('avatar jadi null', clearAvatar.body?.data?.avatar === null);

  console.log('\n=== 4. KEAMANAN: user tak bisa ubah avatar orang lain ===');
  const other = await api('GET', '/users?role=mahasiswa&limit=5', null, M);
  const otherId = (other.body?.data || []).find((u) => u.id !== mhsId)?.id;
  if (otherId) {
    const hijack = await api('PATCH', `/users/${otherId}`, { avatar: png1x1 }, M);
    check('Ubah avatar user lain ditolak', hijack.status === 403, `status ${hijack.status}`);
  }

  console.log('\n=== 5. ADMIN TETAP LIHAT SEMUA ROLE DI KELOLA USER ===');
  const adminUsers = await api('GET', '/users?limit=100', null, A);
  const adminRoles = [...new Set((adminUsers.body?.data || []).map((u) => u.role))];
  check('Admin tetap lihat dosen & admin', adminRoles.includes('dosen') && adminRoles.includes('admin'),
    `role: ${adminRoles.join(', ')}`);
} catch (e) {
  check('Test tanpa exception', false, e.message);
} finally {
  fs.writeFileSync(DB, backup);
  console.log('\n✓ data.json dipulihkan');
}

const fail = results.filter((r) => !r.ok);
console.log(`\n=== RINGKASAN: ${results.length - fail.length}/${results.length} PASS ===`);
fail.forEach((f) => console.log(`  ✗ ${f.name} :: ${f.detail}`));
process.exit(fail.length ? 1 : 0);
