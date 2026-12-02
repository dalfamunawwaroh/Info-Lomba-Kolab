import { Router } from 'express';
import { login, register, checkAvailability, refreshToken, logout, me, requestPasswordReset, verifyResetCode, resetPasswordWithCode } from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/login', login);
router.post('/register', register);
router.post('/check-availability', checkAvailability);
router.post('/refresh', refreshToken);
router.post('/logout', logout);
router.get('/me', authenticateToken, me);

// Alur reset password (tanpa login), 3 langkah:
// 1) user ajukan lewat email terdaftar → OTP dikirim otomatis ke email
// 2) user verifikasi OTP → dapat reset_token berumur 15 menit
// 3) user kirim reset_token + password baru
router.post('/forgot-password', requestPasswordReset);
router.post('/verify-reset-code', verifyResetCode);
router.post('/reset-password', resetPasswordWithCode);

export default router;
