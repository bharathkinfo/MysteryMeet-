import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

export const api = axios.create({
  baseURL: API_URL,
  timeout: 12000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("mv_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 409) {
      error.isConflict = true;
      error.friendlyMessage =
        error.response?.data?.message ||
        "Already taken! Another player accepted this invite just before you.";
    } else {
      error.friendlyMessage =
        error.response?.data?.message ||
        error.message ||
        "Network error. Please retry.";
    }
    return Promise.reject(error);
  }
);

export default api;
