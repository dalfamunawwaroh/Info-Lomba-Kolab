import api from './api';

const scheduleService = {
  async getSchedules() {
    const res = await api.get('/schedules');
    return res.data;
  },
  async createSchedule(payload) {
    const res = await api.post('/schedules', payload);
    return res.data;
  },
  async deleteSchedule(id) {
    const res = await api.delete(`/schedules/${id}`);
    return res.data;
  },
};

export default scheduleService;
