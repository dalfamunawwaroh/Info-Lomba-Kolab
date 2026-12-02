import bcrypt from 'bcryptjs';
import { sendPasswordResetOtp } from '../services/mailer.js';

export const OTP_TTL_MINUTES = 10;
/** Jeda minimal antar-pengiriman OTP ke user yang sama (cegah spam email). */
export const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Mode uji: kode OTP ditulis ke console server, email tidak dikirim.
 * Aktifkan hanya lewat env `OTP_DEBUG=1` — JANGAN dipakai di produksi.
 */
export const isOtpDebug = () => process.env.OTP_DEBUG === '1';

/** Kode verifikasi 6 digit. */
export const generateOtp = () => String(Math.floor(100000 + Math.random() * 900000));

/**
 * Isi record reset dengan OTP baru lalu kirim via email.
 * Dipakai bersama oleh alur otomatis (user ajukan) dan manual (admin kirim ulang).
 *
 * Saat gagal, record dikembalikan ke `pending` agar admin masih bisa kirim manual.
 *
 * @returns {Promise<{ok: boolean, error?: string, messageId?: string}>}
 */
export const issueOtp = async (record, user) => {
  const now = new Date().toISOString();
  const code = generateOtp();

  record.code_hash = bcrypt.hashSync(code, 10);
  record.attempts = 0;
  record.status = 'sent';
  record.sent_at = now;
  record.expires_at = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();
  record.updated_at = now;

  // Mode uji: lewati email, tampilkan kode di console.
  if (isOtpDebug()) {
    console.log(
      `\n[OTP_DEBUG] ────────────────────────────────────────────\n` +
        `[OTP_DEBUG]  ${record.email}\n` +
        `[OTP_DEBUG]  KODE: ${code}\n` +
        `[OTP_DEBUG]  berlaku ${OTP_TTL_MINUTES} menit\n` +
        `[OTP_DEBUG] ────────────────────────────────────────────\n`
    );
    return { ok: true, messageId: 'debug-mode' };
  }

  try {
    const messageId = await sendPasswordResetOtp({
      to: record.email,
      name: record.user_name || user.name,
      code,
      minutes: OTP_TTL_MINUTES,
    });
    return { ok: true, messageId };
  } catch (error) {
    record.status = 'pending';
    record.code_hash = null;
    record.expires_at = null;
    record.updated_at = new Date().toISOString();
    return { ok: false, error: error.message };
  }
};

