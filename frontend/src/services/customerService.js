import apiClient from './apiClient';

const customerService = {
  getCustomers: async (params = {}) => {
    const { data } = await apiClient.get('/customers', { params });
    return data;
  },
  getCustomerById: async (id) => {
    const { data } = await apiClient.get(`/customers/${id}`);
    return data;
  },
  getPortalProfile: async () => {
    const { data } = await apiClient.get('/customers/portal/me');
    return data;
  },
  getPortalDashboard: async () => {
    const { data } = await apiClient.get('/customers/portal/dashboard');
    return data;
  },
  getPortalFollowUps: async (params = {}) => {
    const { data } = await apiClient.get('/customers/portal/follow-ups', { params });
    return data;
  },
  getPortalContactRequests: async () => {
    const { data } = await apiClient.get('/customers/portal/contact-requests');
    return data;
  },
  createPortalContactRequest: async (payload) => {
    const { data } = await apiClient.post('/customers/portal/contact-requests', payload);
    return data;
  },
  createCustomer: async (payload) => {
    const { data } = await apiClient.post('/customers', payload);
    return data;
  },
  convertLeadToCustomer: async (leadId, payload = {}) => {
    const { data } = await apiClient.post(`/customers/convert/${leadId}`, payload);
    return data;
  },
  updateCustomer: async (id, payload) => {
    const { data } = await apiClient.put(`/customers/${id}`, payload);
    return data;
  },
  deleteCustomer: async (id) => {
    const { data } = await apiClient.delete(`/customers/${id}`);
    return data;
  },
  resendInvitation: async (id) => {
    const { data } = await apiClient.post(`/customers/${id}/resend-invitation`, {}, {
      timeout: 35000
    });
    return data;
  },
  regenerateInvitation: async (id) => {
    const { data } = await apiClient.post(`/customers/${id}/regenerate-invitation`);
    return data;
  }
};

export default customerService;
