import apiClient from './apiClient';

const taskService = {
  getTasks: async (params = {}) => {
    const { data } = await apiClient.get('/tasks', { params });
    return data;
  },
  getTaskById: async (id) => {
    const { data } = await apiClient.get(`/tasks/${id}`);
    return data;
  },
  createTask: async (payload) => {
    const { data } = await apiClient.post('/tasks', payload);
    return data;
  },
  updateTask: async (id, payload) => {
    const { data } = await apiClient.put(`/tasks/${id}`, payload);
    return data;
  },
  assignTask: async (id, assignedTo) => {
    const { data } = await apiClient.patch(`/tasks/${id}/assign`, { assignedTo });
    return data;
  },
  updateTaskStatus: async (id, status) => {
    const { data } = await apiClient.patch(`/tasks/${id}/status`, { status });
    return data;
  },
  deleteTask: async (id) => {
    const { data } = await apiClient.delete(`/tasks/${id}`);
    return data;
  }
};

export default taskService;
