/**
 * Atur kredensial SMTP di .env tanpa mencetak password ke stdout.
 * Pakai: node scripts/set-smtp.mjs <user-email> "<app-password>"
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV = path.join(__dirname, '../.env');

const [, , user, rawPass] = process.argv;
if (!user || !rawPass) {
  console.error('✗ Pakai: node scripts/set-smtp.mjs <user-email> "<app-password>"');
  process.exit(1);
}

// App password Gmail = 16 karakter; spasi dari Google hanya pemisah visual.
const pass = rawPass.replace(/\s/g, '');
if (pass.length !== 16) {
  console.error(`✗ App password harus 16 karakter (didapat ${pass.length})`);
  process.exit(1);
}

let env = fs.readFileSync(ENV, 'utf-8');
const set = (key, value) => {
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  env = re.test(env) ? env.replace(re, `${key}=${value}`) : `${env.trimEnd()}\n${key}=${value}\n`;
};

set('SMTP_HOST', 'smtp.gmail.com');
set('SMTP_PORT', '465');
set('SMTP_USER', user);
set('SMTP_PASS', pass);
set('SMTP_FROM', `Ko+Lab <${user}>`);

fs.writeFileSync(ENV, env, 'utf-8');
console.log(`✓ SMTP diperbarui → ${user} (pass ${pass.length} karakter, tanpa spasi)`);
