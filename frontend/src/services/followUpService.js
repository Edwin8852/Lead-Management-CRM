import apiClient from './apiClient';

const followUpService = {
  getFollowUps: async (params = {}) => {
    const { data } = await apiClient.get('/followups', { params });
    return data;
  },
  getFollowUpById: async (id) => {
    const { data } = await apiClient.get(`/followups/${id}`);
    return data;
  },
  getFollowUpsByLead: async (leadId) => {
    const { data } = await apiClient.get(`/followups/lead/${leadId}`);
    return data;
  },
  createFollowUp: async (payload) => {
    const { data } = await apiClient.post('/followups', payload);
    return data;
  },
  updateFollowUp: async (id, payload) => {
    const { data } = await apiClient.put(`/followups/${id}`, payload);
    return data;
  },
  completeFollowUp: async (id, payload = {}) => {
    const { data } = await apiClient.patch(`/followups/${id}/complete`, payload);
    return data;
  },
  deleteFollowUp: async (id) => {
    const { data } = await apiClient.delete(`/followups/${id}`);
    return data;
  }
};

export default followUpService;
