import apiClient from './apiClient';

const dashboardService = {
  getSummary: async (params = {}) => {
    const { data } = await apiClient.get('/dashboard/summary', { params });
    return data;
  },
  getLeadsByStatus: async (params = {}) => {
    const { data } = await apiClient.get('/dashboard/leads-by-status', { params });
    return data;
  },
  getRecentLeads: async (params = {}) => {
    const { data } = await apiClient.get('/dashboard/recent-leads', { params });
    return data;
  },
  getFollowUps: async (params = {}) => {
    const { data } = await apiClient.get('/dashboard/follow-ups', { params });
    return data;
  },
  getTasks: async (params = {}) => {
    const { data } = await apiClient.get('/dashboard/tasks', { params });
    return data;
  },
  getSalesExecutives: async (params = {}) => {
    const { data } = await apiClient.get('/sales-executives', { params });
    return data;
  }
};

export default dashboardService;
