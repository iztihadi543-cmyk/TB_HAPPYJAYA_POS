import { create } from 'zustand';
import { api, getApiErrorMessage } from '../services/api';
import type { ApiResponse, CashExpense, CashierShift } from '../types';

interface RecordExpenseInput {
  nominal: number;
  alasan: string;
  kategori?: string;
  buktiFile?: File | null;
}

interface CloseShiftInput {
  uang_fisik_laci: number;
  catatan_selisih?: string | null;
}

interface ShiftState {
  activeShift: CashierShift | null;
  isLoading: boolean;
  hasCheckedShift: boolean;
  error: string | null;
  setActiveShift: (shift: CashierShift | null) => void;
  fetchActiveShift: () => Promise<CashierShift | null>;
  openShift: (modalAwal: number) => Promise<CashierShift>;
  recordExpense: (
    input: RecordExpenseInput
  ) => Promise<{ expense: CashExpense; shift: CashierShift }>;
  closeShift: (input: CloseShiftInput) => Promise<CashierShift>;
  resetShiftState: () => void;
}

export const useShiftStore = create<ShiftState>((set) => ({
  activeShift: null,
  isLoading: false,
  hasCheckedShift: false,
  error: null,

  setActiveShift: (shift) =>
    set({
      activeShift: shift,
      hasCheckedShift: true,
      error: null,
    }),

  fetchActiveShift: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.get<ApiResponse<CashierShift | null>>('/shifts/active');
      const shift = res.data.data;
      set({
        activeShift: shift,
        isLoading: false,
        hasCheckedShift: true,
      });
      return shift;
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Gagal memeriksa status shift kasir.');
      set({
        isLoading: false,
        hasCheckedShift: true,
        error: msg,
      });
      return null;
    }
  },

  openShift: async (modalAwal: number) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post<ApiResponse<CashierShift>>('/shifts/open', {
        modal_awal: modalAwal,
      });
      const shift = res.data.data;
      set({
        activeShift: shift,
        isLoading: false,
        hasCheckedShift: true,
      });
      return shift;
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Gagal membuka shift kasir.');
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  recordExpense: async ({ nominal, alasan, kategori, buktiFile }) => {
    set({ isLoading: true, error: null });
    try {
      let res;
      if (buktiFile) {
        const formData = new FormData();
        formData.append('nominal', String(nominal));
        formData.append('alasan', alasan);
        if (kategori) formData.append('kategori', kategori);
        formData.append('bukti', buktiFile);
        res = await api.post<ApiResponse<{ expense: CashExpense; shift: CashierShift }>>(
          '/shifts/expenses',
          formData
        );
      } else {
        res = await api.post<ApiResponse<{ expense: CashExpense; shift: CashierShift }>>(
          '/shifts/expenses',
          {
            nominal,
            alasan,
            kategori,
          }
        );
      }

      const result = res.data.data;
      set({
        activeShift: result.shift,
        isLoading: false,
      });
      return result;
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Gagal mencatat pengeluaran laci.');
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  closeShift: async ({ uang_fisik_laci, catatan_selisih }) => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.post<ApiResponse<CashierShift>>('/shifts/close', {
        uang_fisik_laci,
        catatan_selisih: catatan_selisih || null,
      });
      const closedShift = res.data.data;
      set({
        activeShift: null,
        isLoading: false,
        hasCheckedShift: true,
      });
      return closedShift;
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Gagal menutup shift kasir.');
      set({ isLoading: false, error: msg });
      throw new Error(msg);
    }
  },

  resetShiftState: () =>
    set({
      activeShift: null,
      isLoading: false,
      hasCheckedShift: false,
      error: null,
    }),
}));
