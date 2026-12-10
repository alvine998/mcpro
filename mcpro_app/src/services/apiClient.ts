import axios, { AxiosInstance } from 'axios';

export const API_BASE_URL = 'https://api.midlandproperti.id/v1';

// Switch to false once mcpro_api Express.js backend is live
export const USE_DUMMY_API = true;

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Client-App': 'MidlandBuildTracker-Mobile/1.0',
  },
});

let authToken: string | null = null;

export const setApiAuthToken = (token: string | null) => {
  authToken = token;
};

apiClient.interceptors.request.use(config => {
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  response => response,
  error => {
    return Promise.reject(error);
  },
);
