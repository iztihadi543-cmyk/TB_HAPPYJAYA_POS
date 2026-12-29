import { create } from 'zustand';
import type { PriceType, Product, ProductUnit } from '../types';

export interface CartItem {
  key: string;
  product: Product;
  nama_satuan: string;
  nilai_konversi: number;
  matched_unit: ProductUnit | null;
  qty: number;
}

export interface ComputedCartLine extends CartItem {
  qty_dasar: number;
  harga_satuan: number;
  subtotal: number;
  harga_reseller_aktif: boolean;
}

interface CartState {
  items: CartItem[];
  tipePembeli: PriceType;
  diskon: number;
  perluDiantar: boolean;
  customerId: number | null;
  alamatKirim: string;
  noHpPenerima: string;
  namaKurir: string;

  addProduct: (product: Product, qty?: number, namaSatuan?: string) => void;
  updateProductSnapshot: (product: Product) => void;
  incrementItem: (key: string, step?: number) => void;
  decrementItem: (key: string, step?: number) => void;
  setItemQty: (key: string, qty: number) => void;
  changeItemUnit: (key: string, newUnitName: string) => void;
  removeItem: (key: string) => void;
  setTipePembeli: (tipe: PriceType) => void;
  toggleTipePembeli: () => void;
  setDiskon: (nominal: number) => void;
  setPerluDiantar: (val: boolean) => void;
  setCustomerId: (customerId: number | null) => void;
  setDeliveryFields: (fields: {
    alamatKirim?: string;
    noHpPenerima?: string;
    namaKurir?: string;
  }) => void;
  clearCart: () => void;
}

function makeCartKey(productId: number, unitName: string): string {
  return `${productId}::${unitName.trim().toLowerCase()}`;
}

function resolveUnitFromProduct(
  product: Product,
  requestedUnit?: string
): { nama_satuan: string; nilai_konversi: number; matched_unit: ProductUnit | null } {
  const baseUnit = product.satuan_dasar;
  const target = requestedUnit?.trim() || baseUnit;
  if (target.toLowerCase() === baseUnit.toLowerCase()) {
    return {
      nama_satuan: baseUnit,
      nilai_konversi: 1,
      matched_unit: null,
    };
  }

  const found = (product.product_units || []).find(
    (u) => u.nama_satuan.trim().toLowerCase() === target.toLowerCase()
  );

  if (!found) {
    return {
      nama_satuan: baseUnit,
      nilai_konversi: 1,
      matched_unit: null,
    };
  }

  return {
    nama_satuan: found.nama_satuan,
    nilai_konversi: Number(found.nilai_konversi),
    matched_unit: found,
  };
}

/**
 * Hitung rincian baris keranjang, subtotal, diskon, dan total bayar
 * selaras 100% dengan logika backend transaction.controller.js.
 */
export function computeCartTotals(
  items: CartItem[],
  tipePembeli: PriceType,
  rawDiskon: number
): {
  lines: ComputedCartLine[];
  subtotal: number;
  diskon: number;
  totalBayar: number;
  totalBaseByProduct: Map<number, number>;
} {
  const totalBaseByProduct = new Map<number, number>();
  for (const item of items) {
    const qtyDasar = Number((item.qty * item.nilai_konversi).toFixed(3));
    const prev = totalBaseByProduct.get(item.product.id) || 0;
    totalBaseByProduct.set(item.product.id, Number((prev + qtyDasar).toFixed(3)));
  }

  let subtotal = 0;

  const lines: ComputedCartLine[] = items.map((item) => {
    const qtyDasar = Number((item.qty * item.nilai_konversi).toFixed(3));
    const totalBaseForProd = totalBaseByProduct.get(item.product.id) || qtyDasar;

    let useReseller = tipePembeli === 'RESELLER';
    if (useReseller) {
      const minQty = item.product.min_qty_reseller ?? 0;
      if (minQty > 0 && totalBaseForProd < minQty) {
        useReseller = false;
      }
    }

    let hargaSatuan: number;
    if (!item.matched_unit) {
      hargaSatuan = useReseller
        ? Number(item.product.harga_reseller)
        : Number(item.product.harga_eceran);
    } else if (useReseller) {
      hargaSatuan =
        item.matched_unit.harga_reseller_satuan !== null &&
        item.matched_unit.harga_reseller_satuan !== undefined
          ? Number(item.matched_unit.harga_reseller_satuan)
          : Number((item.product.harga_reseller * item.nilai_konversi).toFixed(2));
    } else {
      hargaSatuan =
        item.matched_unit.harga_eceran_satuan !== null &&
        item.matched_unit.harga_eceran_satuan !== undefined
          ? Number(item.matched_unit.harga_eceran_satuan)
          : Number((item.product.harga_eceran * item.nilai_konversi).toFixed(2));
    }

    const lineSubtotal = Number((item.qty * hargaSatuan).toFixed(2));
    subtotal = Number((subtotal + lineSubtotal).toFixed(2));

    return {
      ...item,
      qty_dasar: qtyDasar,
      harga_satuan: hargaSatuan,
      subtotal: lineSubtotal,
      harga_reseller_aktif: useReseller,
    };
  });

  const diskon = Math.min(Math.max(0, Math.round(rawDiskon || 0)), subtotal);
  const totalBayar = Number(Math.max(0, subtotal - diskon).toFixed(2));

  return {
    lines,
    subtotal,
    diskon,
    totalBayar,
    totalBaseByProduct,
  };
}

export const useCartStore = create<CartState>((set) => ({
  items: [],
  tipePembeli: 'ECERAN',
  diskon: 0,
  perluDiantar: false,
  customerId: null,
  alamatKirim: '',
  noHpPenerima: '',
  namaKurir: '',

  addProduct: (product, qty = 1, namaSatuan) =>
    set((state) => {
      const safeQty = Number(Math.max(0.001, qty).toFixed(3));
      const unitInfo = resolveUnitFromProduct(product, namaSatuan);
      const key = makeCartKey(product.id, unitInfo.nama_satuan);

      const existingIdx = state.items.findIndex((it) => it.key === key);
      if (existingIdx >= 0) {
        const nextItems = [...state.items];
        const existing = nextItems[existingIdx];
        nextItems[existingIdx] = {
          ...existing,
          product,
          qty: Number((existing.qty + safeQty).toFixed(3)),
        };
        return { items: nextItems };
      }

      return {
        items: [
          ...state.items,
          {
            key,
            product,
            nama_satuan: unitInfo.nama_satuan,
            nilai_konversi: unitInfo.nilai_konversi,
            matched_unit: unitInfo.matched_unit,
            qty: safeQty,
          },
        ],
      };
    }),

  updateProductSnapshot: (product) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.product.id === product.id ? { ...it, product } : it
      ),
    })),

  // Aturan Wajib: Stepper kanan (+) selalu menambah kuantitas
  incrementItem: (key, step = 1) =>
    set((state) => ({
      items: state.items.map((it) =>
        it.key === key
          ? { ...it, qty: Number((it.qty + step).toFixed(3)) }
          : it
      ),
    })),

  // Stepper kiri (-): kurangi kuantitas; jika hasil <= 0 maka hapus dari keranjang
  decrementItem: (key, step = 1) =>
    set((state) => {
      const nextItems: CartItem[] = [];
      for (const it of state.items) {
        if (it.key !== key) {
          nextItems.push(it);
          continue;
        }
        const nextQty = Number((it.qty - step).toFixed(3));
        if (nextQty > 0) {
          nextItems.push({ ...it, qty: nextQty });
        }
      }
      return { items: nextItems };
    }),

  setItemQty: (key, qty) =>
    set((state) => {
      if (!Number.isFinite(qty) || qty <= 0) {
        return { items: state.items.filter((it) => it.key !== key) };
      }
      const rounded = Number(qty.toFixed(3));
      return {
        items: state.items.map((it) =>
          it.key === key ? { ...it, qty: rounded } : it
        ),
      };
    }),

  changeItemUnit: (key, newUnitName) =>
    set((state) => {
      const currentIdx = state.items.findIndex((it) => it.key === key);
      if (currentIdx < 0) return state;

      const currentItem = state.items[currentIdx];
      const unitInfo = resolveUnitFromProduct(currentItem.product, newUnitName);
      const newKey = makeCartKey(currentItem.product.id, unitInfo.nama_satuan);

      if (newKey === key) return state;

      const duplicateIdx = state.items.findIndex((it) => it.key === newKey);
      if (duplicateIdx >= 0) {
        const nextItems = state.items
          .map((it, idx) =>
            idx === duplicateIdx
              ? { ...it, qty: Number((it.qty + currentItem.qty).toFixed(3)) }
              : it
          )
          .filter((_, idx) => idx !== currentIdx);
        return { items: nextItems };
      }

      const nextItems = [...state.items];
      nextItems[currentIdx] = {
        ...currentItem,
        key: newKey,
        nama_satuan: unitInfo.nama_satuan,
        nilai_konversi: unitInfo.nilai_konversi,
        matched_unit: unitInfo.matched_unit,
      };
      return { items: nextItems };
    }),

  removeItem: (key) =>
    set((state) => ({
      items: state.items.filter((it) => it.key !== key),
    })),

  setTipePembeli: (tipe) => set({ tipePembeli: tipe }),

  toggleTipePembeli: () =>
    set((state) => ({
      tipePembeli: state.tipePembeli === 'ECERAN' ? 'RESELLER' : 'ECERAN',
    })),

  setDiskon: (nominal) =>
    set({
      diskon: Math.max(0, Math.round(nominal || 0)),
    }),

  setPerluDiantar: (val) => set({ perluDiantar: val }),

  setCustomerId: (customerId) => set({ customerId }),

  setDeliveryFields: (fields) =>
    set((state) => ({
      alamatKirim: fields.alamatKirim ?? state.alamatKirim,
      noHpPenerima: fields.noHpPenerima ?? state.noHpPenerima,
      namaKurir: fields.namaKurir ?? state.namaKurir,
    })),

  clearCart: () =>
    set({
      items: [],
      diskon: 0,
      perluDiantar: false,
      customerId: null,
      alamatKirim: '',
      noHpPenerima: '',
      namaKurir: '',
    }),
}));
