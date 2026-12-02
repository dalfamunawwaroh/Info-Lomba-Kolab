/**
 * Uji END-TO-END alur reset password 2 LANGKAH lewat HTTP sungguhan.
 *  - langkah 1: ajukan → OTP dikirim ke email (SMTP nyata)
 *  - langkah 2: verifikasi kode → reset_token
 *  - langkah 3: reset_token + password baru
 *
 * Karena OTP dikirim ke email (tidak bisa dibaca program), test memakai
 * OTP_DEBUG=1 di server uji agar kode tertangkap dari stdout.
 * data.json di-backup & dipulihkan otomatis.
 */
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.join(__dirname, '..');
const DB = path.join(SERVER_DIR, 'src/db/data.json');
const PORT = 5101;
const BASE = `http://localhost:${PORT}/api/v1`;
const EMAIL = process.env.TEST_EMAIL || 'mahasiswa@kolab.id';
const OLD_PASSWORD = 'KoLab2026!';
const NEW_PASSWORD = 'Testing456!';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' :: ' + detail : ''}`);
};

const backup = fs.readFileSync(DB);
let child;

try {
  console.log(`\n▶ Server uji :${PORT} (OTP_DEBUG=1)\n`);
  child = spawn(process.execPath, ['src/server.js'], {
    cwd: SERVER_DIR,
    env: { ...process.env, PORT: String(PORT), OTP_DEBUG: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });

  for (let i = 0; i < 80 && !/Backend Server Active/.test(log); i++) {
    await new Promise((r) => setTimeout(r, 250));
  }
  check('Server uji start', /Backend Server Active/.test(log), `port ${PORT}`);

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

  // ── LANGKAH 1 ──
  console.log('\n=== LANGKAH 1: ajukan reset → OTP terkirim ===');
  const mark = log.length;
  const r1 = await api('POST', '/auth/forgot-password', { email: EMAIL });
  check('Ajukan reset → 200', r1.status === 200 && r1.body?.success === true);

  let otp = null;
  for (let i = 0; i < 60 && !otp; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const m = log.slice(mark).match(/KODE:\s*(\d{6})/);
    if (m) otp = m[1];
  }
  check('OTP terbit', Boolean(otp), otp ? `kode ${otp}` : 'tidak ada');

  // ── LANGKAH 2: verifikasi kode saja ──
  console.log('\n=== LANGKAH 2: verifikasi kode → reset_token ===');
  const badCode = await api('POST', '/auth/verify-reset-code', { email: EMAIL, code: '000000' });
  check('Kode salah ditolak', badCode.status === 400, badCode.body?.message);

  const noCode = await api('POST', '/auth/verify-reset-code', { email: EMAIL });
  check('Tanpa kode ditolak', noCode.status === 400, noCode.body?.message);

  const v = await api('POST', '/auth/verify-reset-code', { email: EMAIL, code: otp });
  check('Kode benar → 200', v.status === 200, v.body?.message);
  const token = v.body?.data?.reset_token;
  check('reset_token diterbitkan', Boolean(token) && token.length >= 32,
    token ? `${token.slice(0, 12)}... (${token.length} char)` : 'tidak ada');
  check('TTL token 15 menit', v.body?.data?.expires_in_minutes === 15,
    `expires_in=${v.body?.data?.expires_in_minutes}`);

  // ── Langkah 3 tidak boleh jalan tanpa token ──
  console.log('\n=== LANGKAH 3: password baru WAJIB pakai reset_token ===');
  const noToken = await api('POST', '/auth/reset-password', {
    email: EMAIL, password: NEW_PASSWORD,
  });
  check('Tanpa reset_token ditolak', noToken.status === 400, noToken.body?.message);

  const wrongToken = await api('POST', '/auth/reset-password', {
    email: EMAIL, reset_token: 'token-palsu-1234567890', password: NEW_PASSWORD,
  });
  check('reset_token palsu ditolak', wrongToken.status === 400, wrongToken.body?.message);

  const weakPw = await api('POST', '/auth/reset-password', {
    email: EMAIL, reset_token: token, password: '123',
  });
  check('Password lemah ditolak', weakPw.status === 400, weakPw.body?.message);

  const ok = await api('POST', '/auth/reset-password', {
    email: EMAIL, reset_token: token, password: NEW_PASSWORD,
  });
  check('reset_token valid → password diubah', ok.status === 200, ok.body?.message);

  // ── Bukti password benar-benar berubah ──
  console.log('\n=== Verifikasi hasil ===');
  const loginBaru = await api('POST', '/auth/login', { email: EMAIL, password: NEW_PASSWORD });
  check('Login password BARU berhasil', loginBaru.status === 200, `status ${loginBaru.status}`);

  const loginLama = await api('POST', '/auth/login', { email: EMAIL, password: OLD_PASSWORD });
  check('Login password LAMA gagal', loginLama.status === 401, `status ${loginLama.status}`);

  const reuse = await api('POST', '/auth/reset-password', {
    email: EMAIL, reset_token: token, password: 'Lagi789!',
  });
  check('reset_token tidak bisa dipakai ulang', reuse.status === 400, reuse.body?.message);

  // ── Anti-enumeration ──
  const ghost = await api('POST', '/auth/forgot-password', { email: 'hantu-xyz@example.com' });
  check('Email tak terdaftar dibalas generik', ghost.status === 200 && ghost.body?.success === true);
} catch (e) {
  check('Test tanpa exception', false, e.message);
} finally {
  if (child) child.kill('SIGKILL');
  fs.writeFileSync(DB, backup);
  console.log('\n✓ data.json dipulihkan');
}

const fail = results.filter((r) => !r.ok);
console.log(`\n=== RINGKASAN: ${results.length - fail.length}/${results.length} PASS ===`);
fail.forEach((f) => console.log(`  ✗ ${f.name} :: ${f.detail}`));
process.exit(fail.length ? 1 : 0);
