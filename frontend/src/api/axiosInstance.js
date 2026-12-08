import axios from 'axios';
import useAuthStore from '../store/authStore';
import { markSessionExpired } from '../utils/returnPath';

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor — attach access token from the auth store
axiosInstance.interceptors.request.use(
  (config) => {
    const token =
      useAuthStore.getState().accessToken ?? localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 + token refresh
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// The session is over (no refresh token, or the refresh was rejected).
// Remember the page and who was on it, then go to the login page; Login.jsx
// sends them back here after they log in again.
const handleAuthFailure = (error) => {
  const { user, isAuthenticated, clearAuth } = useAuthStore.getState();
  const hadSession = isAuthenticated || Boolean(localStorage.getItem('accessToken'));
  if (typeof window !== 'undefined' && hadSession && window.location.pathname !== '/login') {
    markSessionExpired(`${window.location.pathname}${window.location.search}`, user?.email ?? null);
  }
  clearAuth();
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
  return Promise.reject(error);
};

// A 401 from these means "wrong credentials" or "refresh token rejected",
// not "access token expired", so they must not trigger a token refresh.
const isAuthEndpoint = (url = '') =>
  ['/auth/login', '/auth/register', '/auth/refresh', '/auth/password-reset'].some((p) => url.includes(p));

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry
        && !isAuthEndpoint(originalRequest.url)) {
      const refreshToken = localStorage.getItem('refreshToken');

      if (!refreshToken) {
        return handleAuthFailure(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosInstance(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${import.meta.env.VITE_API_BASE_URL}/auth/refresh`,
          { refreshToken }
        );

        // The backend wraps every response as { success, message, data }, so the
        // tokens are one level down.
        const tokens = data?.data ?? data;
        if (!tokens?.accessToken) throw new Error('Refresh response did not contain an access token');

        // Single source of truth: update the store, which mirrors to localStorage
        useAuthStore.getState().updateTokens(tokens.accessToken, tokens.refreshToken);

        originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
        processQueue(null, tokens.accessToken);
        return axiosInstance(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        return handleAuthFailure(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
