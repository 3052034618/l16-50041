import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 300000
});

api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const message = err.response?.data?.error || err.message || '请求失败';
    return Promise.reject(new Error(message));
  }
);

export const filesAPI = {
  checkMD5: (data) => api.post('/files/check-md5', data),
  initUpload: (data) => api.post('/files/init', data),
  uploadChunk: (formData, config) => api.post('/files/chunk', formData, config),
  mergeChunks: (data) => api.post('/files/merge', data),
  list: (directoryId) => api.get('/files/list', { params: { directoryId } }),
  tree: () => api.get('/files/tree'),
  get: (id) => api.get(`/files/${id}`),
  update: (id, data) => api.put(`/files/${id}`, data),
  remove: (id) => api.delete(`/files/${id}`),
  download: (id) => `/api/files/${id}/download`,
  preview: (id) => `/api/files/${id}/preview`
};

export const directoriesAPI = {
  list: (parentId) => api.get('/directories', { params: { parentId } }),
  create: (data) => api.post('/directories', data),
  update: (id, data) => api.put(`/directories/${id}`, data),
  remove: (id) => api.delete(`/directories/${id}`),
  getPath: (id) => api.get(`/directories/${id}/path`)
};

export const shareAPI = {
  create: (data) => api.post('/share/create', data),
  verify: (token) => api.get(`/share/verify/${token}`),
  getInfo: (token) => api.get(`/share/${token}/info`),
  access: (token) => `/share/${token}`,
  remove: (token) => api.delete(`/share/${token}`),
  list: () => api.get('/share/user/list')
};

export const logsAPI = {
  list: (params) => api.get('/logs', { params }),
  stats: () => api.get('/logs/stats'),
  actions: () => api.get('/logs/actions')
};

export default api;
