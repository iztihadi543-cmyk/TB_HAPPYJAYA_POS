import axios, { AxiosError } from 'axios';

export const API_BASE_URL = 'http://localhost:5000/api';
export const AUTH_TOKEN_STORAGE_KEY = 'hj_pos_token';
export const AUTH_USER_STORAGE_KEY = 'hj_pos_user';
export const UNAUTHORIZED_EVENT = 'hj:unauthorized';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

// Request Interceptor: sisipkan Bearer JWT otomatis
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response Interceptor: tangani sesi kadaluarsa (401) & pesan error Bahasa Indonesia
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string }>) => {
    const status = error.response?.status;
    const reqUrl = error.config?.url || '';
    const isLoginEndpoint = reqUrl.includes('/auth/login');

    if (status === 401 && !isLoginEndpoint) {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      localStorage.removeItem(AUTH_USER_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    return Promise.reject(error);
  }
);

/**
 * Ekstrak pesan error Bahasa Indonesia yang ramah pengguna dari response API.
 */
export function getApiErrorMessage(
  error: unknown,
  fallback = 'Terjadi kendala saat menghubungi server lokal.'
): string {
  if (axios.isAxiosError(error)) {
    const serverMessage = error.response?.data?.message;
    if (typeof serverMessage === 'string' && serverMessage.trim()) {
      return serverMessage;
    }
    if (error.code === 'ERR_NETWORK') {
      return 'Tidak dapat terhubung ke server lokal (http://localhost:5000). Pastikan server backend berjalan.';
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

/**
 * Unduh file CSV dari endpoint API (menyertakan JWT Authorization header).
 */
export async function downloadCsvFromApi(
  endpoint: string,
  params: Record<string, string | number | boolean | undefined> = {},
  customFilename?: string
): Promise<void> {
  const cleanParams: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      cleanParams[k] = v;
    }
  }

  const response = await api.get<Blob>(endpoint, {
    params: cleanParams,
    responseType: 'blob',
  });

  let filename = customFilename || 'ekspor-data.csv';
  if (!customFilename) {
    const disposition = response.headers['content-disposition'];
    if (typeof disposition === 'string') {
      const match = disposition.match(/filename="?([^";]+)"?/i);
      if (match?.[1]) {
        filename = match[1];
      }
    }
  }

  const blobUrl = window.URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(blobUrl);
}
