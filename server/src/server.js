import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { PORT } from './config/index.js';
import { initMySQL, isMySQLConnected } from './db/mysql.js';
import { reconcileMySQL } from './db/sync.js';

// Import Routes
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import startupRoutes from './routes/startupRoutes.js';
import scheduleRoutes from './routes/scheduleRoutes.js';
import competitionRoutes from './routes/competitionRoutes.js';
import teamRoutes from './routes/teamRoutes.js';
import submissionRoutes from './routes/submissionRoutes.js';
import advisorRoutes from './routes/advisorRoutes.js';
import broadcastRoutes from './routes/broadcastRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import activityRoutes from './routes/activityRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import directoryRoutes from './routes/directoryRoutes.js';
import historyRoutes from './routes/historyRoutes.js';
import registrationRoutes from './routes/registrationRoutes.js';
import resetRoutes from './routes/resetRoutes.js';

const app = express();

// Middlewares
app.use(cors());
// Batas ukuran body. Foto profil dikirim sebagai base64 (maks ~400 KB setelah
// kompres klien) sehingga butuh ruang lebih dari default 100kb.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(morgan('dev'));

// Initialize MySQL Database Connection & Migrations,
// then mirror data.json into MySQL so the DB always matches the app.
initMySQL().then((pool) => {
  if (pool) reconcileMySQL();
});

// API Health Check
app.get('/api/v1/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Info Lomba Ko+Lab Backend API',
    database: isMySQLConnected() ? 'MySQL (Connected)' : 'JSON Database (Fallback)',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// API Routes (Mounted under /api/v1)
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/startups', startupRoutes);
app.use('/api/v1/schedules', scheduleRoutes);
app.use('/api/v1/competitions', competitionRoutes);
app.use('/api/v1/teams', teamRoutes);
app.use('/api/v1/submissions', submissionRoutes);
app.use('/api/v1/advisors', advisorRoutes);
app.use('/api/v1/broadcasts', broadcastRoutes);
app.use('/api/v1/admin/stats', statsRoutes);
app.use('/api/v1/activities', activityRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/directory', directoryRoutes);
app.use('/api/v1/history', historyRoutes);
app.use('/api/v1/registrations', registrationRoutes);
app.use('/api/v1/admin/resets', resetRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Terjadi kesalahan pada server backend',
  });
});

const httpServer = app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` 🚀 Info Lomba Ko+Lab Backend Server Active`);
  console.log(` 🌐 Server URL : http://localhost:${PORT}`);
  console.log(` 📡 API Prefix : http://localhost:${PORT}/api/v1`);
  console.log(`=======================================================`);
});

// Gagal membuka port harus menghentikan proses — kalau tidak, handler
// uncaughtException di bawah menelannya dan server "hidup" tanpa melayani apa pun.
httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} sudah dipakai proses lain. Tutup server lama (atau ganti PORT di .env), lalu jalankan ulang.`);
  } else {
    console.error('❌ Server gagal berjalan:', err);
  }
  process.exit(1);
});

// ── Penanganan crash: log error tak tertangani, server TIDAK mati senyap ──
process.on('unhandledRejection', (reason) => {
  console.error('⚠️ [Crash] Unhandled Rejection (server tetap berjalan):', reason);
});
process.on('uncaughtException', (err) => {
  console.error('⚠️ [Crash] Uncaught Exception (server tetap berjalan):', err?.stack || err);
});
