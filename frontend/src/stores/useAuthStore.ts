import { create } from 'zustand';
import {
  api,
  AUTH_TOKEN_STORAGE_KEY,
  AUTH_USER_STORAGE_KEY,
  getApiErrorMessage,
  UNAUTHORIZED_EVENT,
} from '../services/api';
import type { ApiResponse, CashierShift, User } from '../types';
import { useShiftStore } from './useShiftStore';
import { useCartStore } from './useCartStore';

interface LoginResponseData {
  token: string;
  user: User;
  active_shift: CashierShift | null;
}

interface MeResponseData {
  user: User;
  active_shift: CashierShift | null;
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  isSubmitting: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<LoginResponseData>;
  checkSession: () => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

function readInitialUser(): User | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

const initialToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
const initialUser = initialToken ? readInitialUser() : null;

export const useAuthStore = create<AuthState>((set, get) => ({
  token: initialToken,
  user: initialUser,
  isAuthenticated: Boolean(initialToken && initialUser),
  isInitializing: Boolean(initialToken),
  isSubmitting: false,
  error: null,

  login: async (username: string, password: string) => {
    set({ isSubmitting: true, error: null });
    try {
      const res = await api.post<ApiResponse<LoginResponseData>>('/auth/login', {
        username,
        password,
      });
      const { token, user, active_shift } = res.data.data;

      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(user));

      useShiftStore.getState().setActiveShift(active_shift);

      set({
        token,
        user,
        isAuthenticated: true,
        isSubmitting: false,
        isInitializing: false,
        error: null,
      });

      return res.data.data;
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Nama pengguna atau kata sandi salah.');
      set({
        isSubmitting: false,
        error: msg,
      });
      throw new Error(msg);
    }
  },

  checkSession: async () => {
    const currentToken = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (!currentToken) {
      set({
        token: null,
        user: null,
        isAuthenticated: false,
        isInitializing: false,
      });
      return;
    }

    set({ isInitializing: true });
    try {
      const res = await api.get<ApiResponse<MeResponseData>>('/auth/me');
      const { user, active_shift } = res.data.data;

      localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(user));
      useShiftStore.getState().setActiveShift(active_shift);

      set({
        token: currentToken,
        user,
        isAuthenticated: true,
        isInitializing: false,
        error: null,
      });
    } catch {
      get().logout();
    }
  },

  logout: () => {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    useShiftStore.getState().resetShiftState();
    useCartStore.getState().clearCart();

    set({
      token: null,
      user: null,
      isAuthenticated: false,
      isInitializing: false,
      isSubmitting: false,
      error: null,
    });
  },

  clearError: () => set({ error: null }),
}));

// Sinkronisasi event 401 global dari Axios interceptor
if (typeof window !== 'undefined') {
  window.addEventListener(UNAUTHORIZED_EVENT, () => {
    useAuthStore.getState().logout();
  });
}
