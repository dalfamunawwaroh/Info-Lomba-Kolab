/**
 * Uji END-TO-END alur OTP lewat HTTP sungguhan.
 * Menjalankan server sendiri di port 5100 dengan OTP_DEBUG=1,
 * menangkap kode dari stdout, lalu memakainya untuk reset password.
 *
 * Memakai SALINAN database (DB_FILE tidak bisa di-override), jadi
 * data.json asli di-backup & dipulihkan otomatis di akhir.
 */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.join(__dirname, '..');
const DB = path.join(SERVER_DIR, 'src/db/data.json');
const PORT = 5100;
const BASE = `http://localhost:${PORT}/api/v1`;
const EMAIL = process.env.TEST_EMAIL || 'mahasiswa@kolab.id';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' :: ' + detail : ''}`);
};

const backup = fs.readFileSync(DB);
const restore = () => fs.writeFileSync(DB, backup);

let child;
const waitFor = (re, timeoutMs = 20000) =>
  new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error(`timeout menunggu ${re}`)), timeoutMs);
    const onData = (d) => {
      buf += d.toString();
      if (re.test(buf)) {
        clearTimeout(t);
        child.stdout.off('data', onData);
        resolve(buf);
      }
    };
    child.stdout.on('data', onData);
  });

try {
  console.log(`\n▶ Menjalankan server uji di port ${PORT} (OTP_DEBUG=1)\n`);
  child = spawn(process.execPath, ['src/server.js'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(PORT), OTP_DEBUG: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let allLog = '';
  child.stdout.on('data', (d) => { allLog += d.toString(); });
  child.stderr.on('data', (d) => { allLog += d.toString(); });

  await waitFor(/Backend Server Active/);
  check('Server uji start', true, `port ${PORT}`);

  const api = async (method, p, body) => {
    const r = await fetch(BASE + p, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let j = null;
    try { j = await r.json(); } catch {}
    return { status: r.status, body: j };
  };

  // ── 1. Ajukan reset, tangkap OTP dari console ──
  console.log('\n=== 1. Ajukan lupa password ===');
  const before = allLog.length;
  const r1 = await api('POST', '/auth/forgot-password', { email: EMAIL });
  check('Endpoint membalas 200', r1.status === 200 && r1.body?.success === true);

  // tunggu log OTP muncul
  let otp = null;
  for (let i = 0; i < 40 && !otp; i++) {
    await new Promise((res) => setTimeout(res, 250));
    const m = allLog.slice(before).match(/KODE:\s*(\d{6})/);
    if (m) otp = m[1];
  }
  check('OTP muncul di console (mode debug)', Boolean(otp), otp ? `kode ${otp}` : 'tidak ditemukan');

  // ── 2. Login admin, cek halaman daftar reset ──
  console.log('\n=== 2. Admin melihat permintaan ===');
  const adm = await api('POST', '/auth/login', { email: 'admin@kolab.id', password: 'KoLab2026!' });
  check('Login admin', adm.status === 200, `status ${adm.status}`);
  const tok = adm.body?.data?.access_token;

  const list = await fetch(`${BASE}/admin/resets`, { headers: { Authorization: `Bearer ${tok}` } });
  const listJson = await list.json();
  check('GET /admin/resets', list.status === 200, `${listJson.data?.length ?? 0} permintaan`);
  check('SMTP terdeteksi enabled', listJson.meta?.smtp_enabled === true, `smtp_enabled=${listJson.meta?.smtp_enabled}`);
  const rec = (listJson.data || []).find((r) => r.email === EMAIL);
  check('Permintaan milik user muncul', Boolean(rec), rec ? `status=${rec.status}` : 'tidak ada');
  check('Status "sent" (OTP terkirim)', rec?.status === 'sent', `status=${rec?.status}`);

  // ── 3. Kode salah ditolak ──
  console.log('\n=== 3. Kode salah ditolak ===');
  const wrong = await api('POST', '/auth/reset-password', {
    email: EMAIL, code: '000000', password: 'Baru1234!',
  });
  check('Kode salah → 400', wrong.status === 400, wrong.body?.message);

  // ── 4. Kode benar → password berubah ──
  console.log('\n=== 4. Kode benar → reset password ===');
  const ok = await api('POST', '/auth/reset-password', {
    email: EMAIL, code: otp, password: 'Baru1234!',
  });
  check('Reset dengan kode valid → 200', ok.status === 200, ok.body?.message);

  const loginBaru = await api('POST', '/auth/login', { email: EMAIL, password: 'Baru1234!' });
  check('Login dengan password BARU berhasil', loginBaru.status === 200, `status ${loginBaru.status}`);

  const loginLama = await api('POST', '/auth/login', { email: EMAIL, password: 'KoLab2026!' });
  check('Login dengan password LAMA gagal', loginLama.status === 401, `status ${loginLama.status}`);

  // ── 5. Kode sekali pakai ──
  console.log('\n=== 5. Kode tidak bisa dipakai ulang ===');
  const reuse = await api('POST', '/auth/reset-password', {
    email: EMAIL, code: otp, password: 'Lagi1234!',
  });
  check('Kode sama ditolak saat dipakai ulang', reuse.status === 400, reuse.body?.message);

  // ── 6. Email tak terdaftar tetap generik ──
  console.log('\n=== 6. Anti-enumeration ===');
  const ghost = await api('POST', '/auth/forgot-password', { email: 'hantu-xyz@example.com' });
  check('Email tak terdaftar dibalas 200 generik', ghost.status === 200 && ghost.body?.success === true);

  // ── 7. Admin kirim ulang (cooldown) ──
  console.log('\n=== 7. Admin kirim ulang + cooldown ===');
  // Ajukan permintaan baru agar ada record berstatus 'sent' (yang lama sudah 'used').
  await api('POST', '/auth/forgot-password', { email: EMAIL });
  const rec2 = (await (await fetch(`${BASE}/admin/resets?status=all`, { headers: { Authorization: `Bearer ${tok}` } })).json())
    .data?.find((r) => r.email === EMAIL && r.status === 'sent');
  if (rec2) {
    const resend = await fetch(`${BASE}/admin/resets/${rec2.id}/send-code`, {
      method: 'POST', headers: { Authorization: `Bearer ${tok}` },
    });
    const rj = await resend.json();
    check('Kirim ulang dalam cooldown → 429', resend.status === 429, rj.message?.slice(0, 60));
  } else {
    check('Record "sent" untuk uji kirim ulang ada', false, 'tidak ada');
  }
} catch (e) {
  check('Test berjalan tanpa exception', false, e.message);
} finally {
  if (child) child.kill('SIGKILL');
  restore();
  console.log('\n✓ data.json dipulihkan dari backup');
}

const fail = results.filter((r) => !r.ok);
console.log(`\n=== RINGKASAN: ${results.length - fail.length}/${results.length} PASS ===`);
fail.forEach((f) => console.log(`  ✗ ${f.name} :: ${f.detail}`));
process.exit(fail.length ? 1 : 0);
