import { create } from 'zustand';
import notificationService from '@/services/notificationService';

/**
 * Sumber tunggal untuk jumlah notifikasi belum dibaca.
 * Dipakai bersama oleh Header (badge) dan halaman Notifikasi,
 * supaya saat "tandai semua dibaca" badge langsung ikut hilang.
 */
const useNotificationStore = create((set, get) => ({
  unreadCount: 0,
  notifications: [],
  loading: false,

  async refresh() {
    set({ loading: true });
    try {
      const res = await notificationService.getNotifications();
      set({
        notifications: res.data?.notifications || [],
        unreadCount: res.data?.unread_count || 0,
      });
    } catch {
      // diamkan — badge cukup tidak berubah
    } finally {
      set({ loading: false });
    }
  },

  /** Tandai semua dibaca: optimistis update UI, lalu sinkron ke server. */
  async markAllRead() {
    set((state) => ({
      unreadCount: 0,
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    }));
    try {
      await notificationService.markAllRead();
      // Ambil ulang dari server agar konsisten dengan data nyata.
      await get().refresh();
    } catch {
      // kalau gagal, kembalikan kondisi sebenarnya
      get().refresh();
    }
  },

  /** Tandai satu notifikasi dibaca. */
  async markRead(id) {
    set((state) => ({
      unreadCount: Math.max(0, state.unreadCount - (state.notifications.find((n) => n.id === id && !n.read) ? 1 : 0)),
      notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
    try {
      await notificationService.markRead(id);
    } catch {
      get().refresh();
    }
  },

  setFromResponse(payload) {
    set({
      notifications: payload?.notifications || [],
      unreadCount: payload?.unread_count || 0,
    });
  },
}));

export default useNotificationStore;
