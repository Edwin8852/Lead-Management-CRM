import apiClient from './apiClient';

const emailReportService = {
  sendReport: async (payload) => {
    const { data } = await apiClient.post('/email-reports/send', payload, {
      timeout: 60000
    });
    return data;
  },
  downloadReport: async (payload) => {
    const response = await apiClient.post('/email-reports/download', payload, {
      responseType: 'blob'
    });
    const disposition = response.headers['content-disposition'] || '';
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const filename = match ? match[1] : `crm-report.${payload.fileFormat === 'Excel' ? 'xlsx' : 'pdf'}`;
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return { filename };
  },
  getEmailHistory: async (params = {}) => {
    const { data } = await apiClient.get('/email-reports/history', { params });
    return data;
  },
  getSchedules: async () => {
    const { data } = await apiClient.get('/email-reports/schedules');
    return data;
  },
  createSchedule: async (payload) => {
    const { data } = await apiClient.post('/email-reports/schedules', payload);
    return data;
  },
  updateSchedule: async (id, payload) => {
    const { data } = await apiClient.put(`/email-reports/schedules/${id}`, payload);
    return data;
  },
  toggleSchedule: async (id) => {
    const { data } = await apiClient.patch(`/email-reports/schedules/${id}/toggle`);
    return data;
  },
  deleteSchedule: async (id) => {
    const { data } = await apiClient.delete(`/email-reports/schedules/${id}`);
    return data;
  },
  runScheduleNow: async (id) => {
    const { data } = await apiClient.post(`/email-reports/schedules/${id}/run`, {}, {
      timeout: 60000
    });
    return data;
  },
  getEmailSettings: async () => {
    const { data } = await apiClient.get('/email-reports/settings');
    return data;
  },
  updateEmailSettings: async (payload) => {
    const { data } = await apiClient.put('/email-reports/settings', payload);
    return data;
  },
  sendTestEmail: async (payloadOrEmail) => {
    const payload =
      typeof payloadOrEmail === 'string' ? { toEmail: payloadOrEmail } : payloadOrEmail;
    const { data } = await apiClient.post('/email-reports/settings/test', payload, {
      timeout: 35000
    });
    return data;
  }
};

export default emailReportService;

