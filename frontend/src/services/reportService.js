import apiClient from './apiClient';

const reportService = {
  getLeadsReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/leads', { params });
    return data;
  },
  getLeadStatusReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/lead-status', { params });
    return data;
  },
  getLeadSourceReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/lead-source', { params });
    return data;
  },
  getSalesPerformanceReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/sales-performance', { params });
    return data;
  },
  getConversionReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/conversions', { params });
    return data;
  },
  getFollowUpsReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/follow-ups', { params });
    return data;
  },
  getOverdueFollowUpsReport: async (params = {}) => {
    const { data } = await apiClient.get('/reports/overdue-followups', { params });
    return data;
  }
};

export default reportService;
