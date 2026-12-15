import axios from 'axios';
import { Platform } from 'react-native';
import { ApiResponse } from '../types/models';

declare const __MCPRO_API_BASE_URL__: string;
declare const __MCPRO_DEMO__: boolean;

const localHost = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
const configuredUrl =
  typeof __MCPRO_API_BASE_URL__ === 'string' ? __MCPRO_API_BASE_URL__ : '';
export const API_BASE_URL = (
  configuredUrl ||
  (__DEV__
    ? `http://${localHost}:4000/api/v1`
    : 'https://mcpro-api.alvineitsolutions.com/api/v1')
).replace(/\/+$/, '');
export const USE_DUMMY_API =
  typeof __MCPRO_DEMO__ === 'boolean' && __MCPRO_DEMO__;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  allowAbsoluteUrls: false,
  timeout: 20000,
  headers: {
    Accept: 'application/json',
    'X-Client-App': 'MidlandBuildTracker-Mobile/1.0',
  },
});

let authToken: string | null = null;
let sessionRequests = new AbortController();
let onSessionExpired: (() => void) | undefined;

export function setApiAuthToken(token: string | null) {
  sessionRequests.abort();
  sessionRequests = new AbortController();
  authToken = token;
}

export function setSessionExpiredHandler(handler?: () => void) {
  onSessionExpired = handler;
}

apiClient.interceptors.request.use(
  config => {
    if (
      authToken &&
      (!config.url?.startsWith('/auth/') || config.url === '/auth/logout')
    ) {
      config.headers.Authorization = `Bearer ${authToken}`;
      config.signal = sessionRequests.signal;
    }
    return config;
  },
  undefined,
  { synchronous: true },
);

apiClient.interceptors.response.use(undefined, (error: unknown) => {
  if (
    axios.isAxiosError(error) &&
    error.response?.status === 401 &&
    error.config?.signal === sessionRequests.signal &&
    error.config.url !== '/auth/logout'
  ) {
    onSessionExpired?.();
  }
  return Promise.reject(error);
});

export function response<T>(
  data: T,
  message = '',
  toastType: ApiResponse<T>['toastType'] = 'success',
): ApiResponse<T> {
  return {
    success: true,
    message,
    toastType,
    data,
    timestamp: new Date().toISOString(),
  };
}

export function apiErrorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data;
    const fields = body?.data?.issues
      ?.map((issue: { field: string }) => issue.field)
      .filter(Boolean);
    if (typeof body?.message === 'string') {
      return fields?.length
        ? `${body.message} (${fields.join(', ')})`
        : body.message;
    }
    return 'Koneksi ke layanan gagal. Periksa koneksi dan coba kembali.';
  }
  return error instanceof Error
    ? error.message
    : 'Terjadi kesalahan. Coba kembali.';
}

export async function listAll<T>(
  path: string,
  params?: Record<string, string | undefined>,
) {
  const items: T[] = [];
  let page = 1;
  let result: ApiResponse<T[]>;
  do {
    const { data } = await apiClient.get<ApiResponse<T[]>>(path, {
      params: { ...params, page, limit: 200 },
    });
    result = data;
    items.push(...result.data);
    page += 1;
  } while (page <= (result.pagination?.totalPages ?? 1));
  return { ...result, data: items };
}

export function fileRequest(uri: string) {
  const base = new URL(API_BASE_URL);
  if (
    !/^(?:https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i.test(uri) ||
    uri.includes('\\')
  ) {
    throw new Error('Alamat berkas tidak valid.');
  }
  const url = new URL(uri, base.origin);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error('Alamat berkas tidak valid.');
  const protectedFile =
    url.origin === base.origin && url.pathname.startsWith(`${base.pathname}/`);
  if (protectedFile && !authToken)
    throw new Error('Silakan masuk kembali untuk membuka berkas.');
  return {
    uri: url.href,
    headers: protectedFile
      ? { Authorization: `Bearer ${authToken}` }
      : undefined,
  };
}
