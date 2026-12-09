import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 45000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rescuesync_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('rescuesync_token');
      localStorage.removeItem('rescuesync_user');
    }
    return Promise.reject(err);
  }
);

export const SERVER_BASE = API_BASE.replace(/\/api$/, '');
export default api;
