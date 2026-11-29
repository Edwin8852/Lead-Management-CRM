import axios from 'axios';

const DEFAULT_API_BASE_URL = 'https://lead-management-crm-flos.onrender.com/api';
const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL)
  .trim()
  .replace(/\/+$/, '');
const API_BASE_URL = rawBaseUrl.endsWith('/api') ? rawBaseUrl : `${rawBaseUrl}/api`;
export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export const resolveAssetUrl = (assetPath) => {
  if (!assetPath || typeof assetPath !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(assetPath)) return assetPath;
  return `${BACKEND_ORIGIN}${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
};

const TOKEN_KEY = 'crm_token';
const USER_KEY = 'crm_user';

export const getStoredToken = () =>
  localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || null;

export const getStoredUser = () => {
  const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const setStoredAuth = (token, user, rememberMe = true) => {
  clearStoredAuth();
  const storage = rememberMe ? localStorage : sessionStorage;
  if (token) storage.setItem(TOKEN_KEY, token);
  if (user) storage.setItem(USER_KEY, JSON.stringify(user));
};

export const clearStoredAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
};

let onUnauthorizedCallback = null;
export const setUnauthorizedHandler = (cb) => {
  onUnauthorizedCallback = cb;
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  },
  timeout: 45000
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/setup-admin');

    if (status === 401 && !isAuthEndpoint) {
      clearStoredAuth();
      if (typeof onUnauthorizedCallback === 'function') {
        onUnauthorizedCallback();
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
