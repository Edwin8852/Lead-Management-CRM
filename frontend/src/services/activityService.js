import apiClient from './apiClient';

const activityService = {
  getActivities: async (params = {}) => {
    const { data } = await apiClient.get('/activities', { params });
    return data;
  },
  getActivityById: async (id) => {
    const { data } = await apiClient.get(`/activities/${id}`);
    return data;
  },
  createActivity: async (payload) => {
    const { data } = await apiClient.post('/activities', payload);
    return data;
  }
};

export default activityService;
