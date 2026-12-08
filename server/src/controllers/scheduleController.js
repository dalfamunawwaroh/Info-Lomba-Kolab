import { db } from '../db/index.js';

/**
 * Jadwal dosen pembimbing yang relevan untuk user yang login.
 * - Mahasiswa: jadwal milik dosen pembimbing timnya.
 * - Dosen: jadwal miliknya sendiri.
 * - Admin: semua jadwal.
 */
export const getAdvisorSchedules = (req, res) => {
  try {
    const data = db.read();
    const schedules = data.advisor_schedules || [];
    const userId = req.user?.id;
    const role = req.user?.role || 'mahasiswa';

    let visible = schedules;

    if (role === 'dosen') {
      visible = schedules.filter((s) => s.advisor_id === userId);
    } else if (role === 'mahasiswa') {
      // Kumpulkan dosen pembimbing dari tim mahasiswa ini.
      const myTeams = (data.teams || []).filter(
        (t) => t.leader_id === userId || (t.members || []).some((m) => m.user_id === userId)
      );
      const advisorIds = new Set();
      for (const t of myTeams) {
        if (t.advisor_id) advisorIds.add(t.advisor_id);
        for (const a of t.advisors || []) {
          if (a.status === 'approved' && a.id) advisorIds.add(a.id);
        }
      }
      visible = schedules.filter((s) => advisorIds.has(s.advisor_id));
    }

    // Hanya jadwal yang belum lewat (hari ini ke depan), urut terdekat.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = visible
      .filter((s) => {
        const d = new Date(s.date);
        if (Number.isNaN(d.getTime())) return false;
        d.setHours(0, 0, 0, 0);
        return d >= today;
      })
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.start_time || '').localeCompare(String(b.start_time || '')));

    return res.json({ success: true, data: upcoming });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/** Dosen membuat jadwal baru (mis. sesi konsultasi bimbingan). */
export const createAdvisorSchedule = (req, res) => {
  try {
    const { date, start_time, end_time, title, location, notes, team_id } = req.body || {};
    if (!date || !title) {
      return res.status(400).json({ success: false, message: 'Tanggal dan judul wajib diisi' });
    }

    const data = db.read();
    data.advisor_schedules = data.advisor_schedules || [];

    const schedule = {
      id: Date.now(),
      advisor_id: req.user.id,
      advisor_name: req.user.name,
      date,
      start_time: start_time || null,
      end_time: end_time || null,
      title: String(title).trim(),
      location: location || null,
      notes: notes || null,
      team_id: team_id ? Number(team_id) : null,
      created_at: new Date().toISOString(),
    };

    data.advisor_schedules.push(schedule);
    db.write(data);
    return res.status(201).json({ success: true, data: schedule, message: 'Jadwal berhasil dibuat' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

/** Hapus jadwal (hanya pemiliknya). */
export const deleteAdvisorSchedule = (req, res) => {
  try {
    const id = Number(req.params.id);
    const data = db.read();
    data.advisor_schedules = data.advisor_schedules || [];
    const idx = data.advisor_schedules.findIndex((s) => s.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Jadwal tidak ditemukan' });
    }
    if (data.advisor_schedules[idx].advisor_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Tidak berhak menghapus jadwal ini' });
    }
    data.advisor_schedules.splice(idx, 1);
    db.write(data);
    return res.json({ success: true, message: 'Jadwal dihapus' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
