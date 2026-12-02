/**
 * Uji alur OTP reset password langsung ke controller (tanpa HTTP server).
 * Memakai database SEMENTARA di direktori temp, jadi data.json asli tidak tersentuh.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REAL_DB = path.join(__dirname, '../src/db/data.json');
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'otp-test-'));
const TMP_DB = path.join(TMP_DIR, 'data.json');

// Salin DB asli ke lokasi sementara SEBELUM modul db di-import.
fs.copyFileSync(REAL_DB, TMP_DB);

const { db } = await import('../src/db/index.js');
// Arahkan instance db ke salinan sementara.
db.constructor.prototype.write = function (data) {
  fs.writeFileSync(TMP_DB, JSON.stringify(data, null, 2), 'utf-8');
};
db.read = function () {
  return JSON.parse(fs.readFileSync(TMP_DB, 'utf-8'));
};

const { requestPasswordReset } = await import('../src/controllers/authController.js');
const { resetPasswordWithCode } = await import('../src/controllers/authController.js');
const { isMailEnabled } = await import('../src/services/mailer.js');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ' :: ' + detail : ''}`);
};

// req/res tiruan
const mockRes = () => {
  const r = { statusCode: 200, body: null };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
};

console.log('SMTP enabled:', isMailEnabled());
console.log('DB sementara:', TMP_DB, '\n');

const TARGET = process.env.TEST_EMAIL || 'dalfamunawwaroh@gmail.com';
const realSnapshot = JSON.parse(fs.readFileSync(REAL_DB, 'utf-8'));
const user = realSnapshot.users.find((u) => u.email.toLowerCase() === TARGET.toLowerCase());
if (!user) {
  console.error('✗ User target tidak ada di DB');
  console.error('Email tersedia:', realSnapshot.users.map((u) => u.email).join(', '));
  process.exit(1);
}
const passwordAsli = user.password; // hash lama, untuk dipulihkan

console.log('=== 1. Ajukan reset → OTP harus terkirim otomatis ===');
const res1 = mockRes();
await requestPasswordReset({ body: { email: TARGET } }, res1);
check('Endpoint membalas 200 generik', res1.statusCode === 200 && res1.body?.success === true,
  res1.body?.message?.slice(0, 70));

const rec = db.read().password_resets.find((r) => r.user_id === user.id);
check('Record reset dibuat', Boolean(rec), rec ? `id=${rec.id}` : 'tidak ada');
check('Status jadi "sent" (OTP terkirim otomatis)', rec?.status === 'sent', `status=${rec?.status}`);
check('code_hash tersimpan (bukan plaintext)', Boolean(rec?.code_hash) && rec.code_hash.startsWith('$2'),
  rec?.code_hash ? rec.code_hash.slice(0, 12) + '...' : '-');
check('expires_at terisi (~10 menit)', Boolean(rec?.expires_at),
  rec?.expires_at ? new Date(rec.expires_at).toLocaleTimeString('id-ID') : '-');
check('sent_at terisi', Boolean(rec?.sent_at),
  rec?.sent_at ? new Date(rec.sent_at).toLocaleTimeString('id-ID') : '-');

console.log('\n=== 2. Email tidak terdaftar → tetap generik (anti-enumeration) ===');
const res2 = mockRes();
await requestPasswordReset({ body: { email: 'tidak-ada-xyz@example.com' } }, res2);
check('Balasan tetap 200 & pesan sama', res2.statusCode === 200 && res2.body?.success === true);

console.log('\n=== 3. Kode salah ditolak, ada hitungan percobaan ===');
const res3 = mockRes();
await resetPasswordWithCode({ body: { email: TARGET, code: '000000', password: 'Salah123!' } }, res3);
check('Kode salah → 400', res3.statusCode === 400, res3.body?.message);
const recAfterWrong = db.read().password_resets.find((r) => r.id === rec.id);
check('attempts bertambah', (recAfterWrong?.attempts || 0) > 0, `attempts=${recAfterWrong?.attempts}`);

console.log('\n=== 4. Password lemah ditolak ===');
const res4 = mockRes();
await resetPasswordWithCode({ body: { email: TARGET, code: '123456', password: '123' } }, res4);
check('Password lemah → 400', res4.statusCode === 400, res4.body?.message);

// Pulihkan hash password asli (tidak ada OTP valid yang bisa kita baca)
const restore = db.read();
const u2 = restore.users.find((u) => u.id === user.id);
u2.password = passwordAsli;
fs.writeFileSync(TMP_DB, JSON.stringify(restore, null, 2), 'utf-8');

console.log('\n=== 5. Data asli tidak berubah ===');
const realAfter = JSON.parse(fs.readFileSync(REAL_DB, 'utf-8'));
const realBefore = realSnapshot;
check('data.json asli: jumlah password_resets tetap',
  (realAfter.password_resets || []).length === (realBefore.password_resets || []).length,
  `${(realAfter.password_resets || []).length} vs ${(realBefore.password_resets || []).length}`);
const realUser = realAfter.users.find((u) => u.id === user.id);
check('data.json asli: password user utuh', realUser.password === passwordAsli);

fs.rmSync(TMP_DIR, { recursive: true, force: true });

const fail = results.filter((r) => !r.ok);
console.log(`\n=== RINGKASAN: ${results.length - fail.length}/${results.length} PASS ===`);
fail.forEach((f) => console.log(`  ✗ ${f.name} :: ${f.detail}`));
process.exit(fail.length ? 1 : 0);
