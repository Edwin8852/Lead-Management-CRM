import apiClient from './apiClient';

const userService = {
  getUsers: async (params = {}) => {
    const { data } = await apiClient.get('/users', { params });
    return data;
  },
  getUserById: async (id) => {
    const { data } = await apiClient.get(`/users/${id}`);
    return data;
  },
  createUser: async (payload) => {
    const { data } = await apiClient.post('/users', payload);
    return data;
  },
  updateUser: async (id, payload) => {
    const { data } = await apiClient.put(`/users/${id}`, payload);
    return data;
  },
  deactivateUser: async (id) => {
    const { data } = await apiClient.delete(`/users/${id}`, {
      params: { deactivate: 'true' }
    });
    return data;
  },
  deleteUser: async (id) => {
    const { data } = await apiClient.delete(`/users/${id}`);
    return data;
  }
};

export default userService;
