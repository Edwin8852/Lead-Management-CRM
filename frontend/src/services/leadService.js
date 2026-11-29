import apiClient from './apiClient';

const leadService = {
  getLeads: async (params = {}) => {
    const { data } = await apiClient.get('/leads', { params });
    return data;
  },
  getLeadById: async (id) => {
    const { data } = await apiClient.get(`/leads/${id}`);
    return data;
  },
  createLead: async (payload) => {
    const { data } = await apiClient.post('/leads', payload);
    return data;
  },
  updateLead: async (id, payload) => {
    const { data } = await apiClient.put(`/leads/${id}`, payload);
    return data;
  },
  assignLead: async (id, assignedSalesExecutive) => {
    const { data } = await apiClient.patch(`/leads/${id}/assign`, { assignedSalesExecutive });
    return data;
  },
  updateLeadStatus: async (id, leadStatus) => {
    const { data } = await apiClient.patch(`/leads/${id}/status`, { leadStatus });
    return data;
  },
  convertLead: async (id, payload = {}) => {
    const { data } = await apiClient.post(`/leads/${id}/convert`, payload);
    return data;
  },
  deleteLead: async (id) => {
    const { data } = await apiClient.delete(`/leads/${id}`);
    return data;
  }
};

export default leadService;
