import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

let tokenGetter = () => localStorage.getItem('mv_token');
let unauthorizedHandler = null;

export function configureApiAuth({ getToken, onUnauthorized }) {
  if (typeof getToken === 'function') tokenGetter = getToken;
  if (typeof onUnauthorized === 'function') unauthorizedHandler = onUnauthorized;
}

export const api = axios.create({
  baseURL: API_URL,
  timeout: 12000,
});

api.interceptors.request.use((config) => {
  const token = tokenGetter();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const apiErr = error.response?.data?.error;
    const message =
      apiErr?.message ||
      error.response?.data?.message ||
      error.message ||
      'Network error. Please retry.';

    error.errorCode = apiErr?.code || null;
    error.isConflict = status === 409;
    error.friendlyMessage = message;

    if (status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }

    return Promise.reject(error);
  },
);

export default api;
