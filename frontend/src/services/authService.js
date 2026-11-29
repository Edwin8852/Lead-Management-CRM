import apiClient from './apiClient';

const authService = {
  login: async (credentials) => {
    const { data } = await apiClient.post('/auth/login', credentials);
    return data;
  },
  setupAdmin: async (payload) => {
    const { data } = await apiClient.post('/auth/setup-admin', payload);
    return data;
  },
  register: async (payload) => {
    const { data } = await apiClient.post('/auth/register', payload);
    return data;
  },
  getProfile: async () => {
    const { data } = await apiClient.get('/auth/profile');
    return data;
  },
  uploadProfileImage: async (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('image', file);
    const { data } = await apiClient.put('/auth/profile/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
      onUploadProgress
    });
    return data;
  },
  removeProfileImage: async () => {
    const { data } = await apiClient.delete('/auth/profile/image');
    return data;
  },
  validateInvitation: async (token) => {
    const { data } = await apiClient.get('/auth/accept-invitation/validate', {
      params: { token }
    });
    return data;
  },
  acceptInvitation: async (payload) => {
    const { data } = await apiClient.post('/auth/accept-invitation', payload);
    return data;
  },
  activateCustomer: async (payload) => {
    const { data } = await apiClient.post('/auth/activate-customer', payload);
    return data;
  },
  logout: async () => {
    const { data } = await apiClient.post('/auth/logout');
    return data;
  }
};

export default authService;
