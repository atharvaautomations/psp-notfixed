import axios from 'axios';

import { clearAuth, getToken } from '@/lib/auth';

/**
 * In a production/Windows build the frontend and API share one origin, so the
 * default base URL is relative ("/api") and Next rewrites it to the local API.
 * Development keeps the previous behaviour of talking to port 3000 directly.
 */
const defaultBaseUrl =
  process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:3000';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || defaultBaseUrl,
});

api.interceptors.request.use((config) => {
  const token = getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,

  (error) => {
    if (error.response?.status === 401) {
      if (process.env.NEXT_PUBLIC_DEVELOPMENT_MODE === 'true') {
        return Promise.reject(error);
      }

      clearAuth();

      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export default api;
