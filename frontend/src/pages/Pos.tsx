import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Package, Search } from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api';
import {
  printThermalReceipt,
  transactionToReceiptPayload,
} from '../services/printer';
import { useAuthStore } from '../stores/useAuthStore';
import { computeCartTotals, useCartStore } from '../stores/useCartStore';
import { useShiftStore } from '../stores/useShiftStore';
import type {
  ApiResponse,
  Category,
  Customer,
  PrintReceiptResult,
  Product,
  Transaction,
} from '../types';
import {
  formatDecimal,
  formatJam,
  formatQtyUnit,
  formatRibuanInput,
  formatRupiah,
  formatTanggalIndo,
  parseDecimalInput,
  parseRupiahInput,
  resolveUploadUrl,
  sanitizeDecimalInput,
} from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ModalShell } from '../components/ui/ModalShell';
import { PaymentSuccessView } from '../components/PaymentSuccessView';
import { QuickAddProductModal } from '../components/pos/QuickAddProductModal';
import { PosPaymentModal } from '../components/pos/PosPaymentModal';

const CURAH_UNIT_SET = new Set(['kg', 'm', 'meter', 'liter', 'ons', 'gram', 'kubik', 'm3']);

function formatCatalogPrice(price: number, satuanDasar: string): string {
  const base = formatRupiah(price);
  if (CURAH_UNIT_SET.has(satuanDasar.trim().toLowerCase())) {
    return `${base}/${satuanDasar}`;
  }
  return base;
}

interface CartQtyInputProps {
  qty: number;
  maxQtyInUnit: number;
  unitName: string;
  productName: string;
  onCommitQty: (nextQty: number) => void;
  onStockWarning: (msg: string) => void;
}

const CartQtyInput: React.FC<CartQtyInputProps> = ({
  qty,
  maxQtyInUnit,
  unitName,
  productName,
  onCommitQty,
  onStockWarning,
}) => {
  const [draft, setDraft] = useState<string>(() => formatDecimal(qty));
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(formatDecimal(qty));
    }
  }, [qty, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = sanitizeDecimalInput(e.target.value);
    setDraft(sanitized);

    if (!sanitized || sanitized.endsWith(',')) return;
    const parsed = parseDecimalInput(sanitized);
    if (parsed > 0) {
      if (parsed > maxQtyInUnit + 1e-9) {
        onStockWarning(
          `Stok "${productName}" maksimal ${formatQtyUnit(maxQtyInUnit, unitName)}.`
        );
        return;
      }
      onCommitQty(parsed);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseDecimalInput(draft);
    if (!parsed || parsed <= 0) {
      setDraft(formatDecimal(qty));
      return;
    }
    const clamped = Math.min(parsed, Math.max(0.001, maxQtyInUnit));
    if (parsed > maxQtyInUnit + 1e-9) {
      onStockWarning(
        `Stok "${productName}" disesuaikan ke sisa tersedia (${formatQtyUnit(clamped, unitName)}).`
      );
    }
    onCommitQty(clamped);
    setDraft(formatDecimal(clamped));
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={`Jumlah ${productName}`}
      value={draft}
      onFocus={(e) => {
        setIsFocused(true);
        e.target.select();
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        }
      }}
      className="w-14 h-9 px-1.5 bg-surface border border-line rounded-lg text-center text-sm font-semibold text-ink tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
    />
  );
};

interface ProductsListPayload {
  items: Product[];
}

interface CustomersListPayload {
  items: Customer[];
}

export const Pos: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const { activeShift, fetchActiveShift, openShift } = useShiftStore();

  const {
    items: cartItems,
    tipePembeli,
    diskon,
    perluDiantar,
    alamatKirim,
    noHpPenerima,
    namaKurir,
    addProduct,
    incrementItem,
    decrementItem,
    setItemQty,
    changeItemUnit,
    removeItem,
    removeProduct,
    setTipePembeli,
    toggleTipePembeli,
    setDiskon,
    setPerluDiantar,
    setDeliveryFields,
    clearCart,
  } = useCartStore();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'ALL'>('ALL');
  const [diskonInputStr, setDiskonInputStr] = useState<string>(() =>
    diskon > 0 ? formatRibuanInput(diskon) : ''
  );
  const [posWarning, setPosWarning] = useState<string | null>(null);

  // Modal states
  const [isQuickAddOpen, setIsQuickAddOpen] = useState<boolean>(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState<boolean>(false);
  const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState<boolean>(false);
  const [modalAwalStr, setModalAwalStr] = useState<string>('500.000');
  const [isOpeningShift, setIsOpeningShift] = useState<boolean>(false);
  const [shiftModalError, setShiftModalError] = useState<string | null>(null);

  // State 17 Pembayaran Berhasil
  const [completedTx, setCompletedTx] = useState<Transaction | null>(null);
  const [lastPrintResult, setLastPrintResult] = useState<PrintReceiptResult | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadPosMasterData = useCallback(async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const [catRes, prodRes, custRes] = await Promise.all([
        api.get<ApiResponse<Category[]>>('/categories'),
        api.get<ApiResponse<ProductsListPayload>>('/products', {
          params: { all: true },
        }),
        api.get<ApiResponse<CustomersListPayload>>('/customers', {
          params: { all: true },
        }),
      ]);

      setCategories(catRes.data.data || []);
      setProducts(prodRes.data.data?.items || []);
      setCustomers(custRes.data.data?.items || []);
    } catch (err) {
      setLoadError(
        getApiErrorMessage(err, 'Gagal memuat katalog barang dari server lokal.')
      );
    } finally {
      setIsLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void loadPosMasterData();
    void fetchActiveShift();
  }, [loadPosMasterData, fetchActiveShift]);

  // Sinkronkan tampilan teks input diskon saat keranjang di-reset
  useEffect(() => {
    setDiskonInputStr(diskon > 0 ? formatRibuanInput(diskon) : '');
  }, [diskon]);

  // Otomatis sembunyikan pesan peringatan stok setelah 4 detik
  useEffect(() => {
    if (!posWarning) return;
    const timer = window.setTimeout(() => setPosWarning(null), 4000);
    return () => window.clearTimeout(timer);
  }, [posWarning]);

  const cartSummary = useMemo(
    () => computeCartTotals(cartItems, tipePembeli, diskon),
    [cartItems, tipePembeli, diskon]
  );

  const selectedProductIds = useMemo(
    () => new Set(cartItems.map((it) => it.product.id)),
    [cartItems]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active) return false;
      if (selectedCategoryId !== 'ALL' && p.category_id !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.merek && p.merek.toLowerCase().includes(q))
      );
    });
  }, [products, selectedCategoryId, searchQuery]);

  const handleOpenPayModal = useCallback(() => {
    if (cartSummary.lines.length === 0) {
      setPosWarning('Tambahkan minimal 1 barang ke nota belanja terlebih dahulu.');
      return;
    }
    if (!activeShift) {
      setShiftModalError(null);
      setIsOpenShiftModalOpen(true);
      return;
    }
    setIsPaymentOpen(true);
  }, [cartSummary.lines.length, activeShift]);

  // Pintasan Keyboard POS: F2 (Cari), F4 (Toggle Eceran/Reseller), F8 (Bayar), Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const anyModalOpen =
        isQuickAddOpen || isPaymentOpen || isOpenShiftModalOpen;

      if (e.key === 'F2') {
        e.preventDefault();
        if (anyModalOpen) return;
        if (completedTx) {
          setCompletedTx(null);
          setLastPrintResult(null);
        }
        setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 20);
        return;
      }

      if (e.key === 'F4') {
        e.preventDefault();
        if (anyModalOpen || completedTx) return;
        toggleTipePembeli();
        return;
      }

      if (e.key === 'F8') {
        e.preventDefault();
        if (anyModalOpen || completedTx) return;
        handleOpenPayModal();
        return;
      }

      if (e.key === 'Escape' && !anyModalOpen && completedTx) {
        e.preventDefault();
        setCompletedTx(null);
        setLastPrintResult(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isQuickAddOpen,
    isPaymentOpen,
    isOpenShiftModalOpen,
    completedTx,
    toggleTipePembeli,
    handleOpenPayModal,
  ]);

  const handleToggleProductCard = (product: Product) => {
    if (selectedProductIds.has(product.id)) {
      removeProduct(product.id);
      return;
    }

    if (product.stok_saat_ini <= 0) {
      setPosWarning(`Stok "${product.nama}" sedang habis.`);
      return;
    }

    const stepToAdd = product.stok_saat_ini >= 1 ? 1 : product.stok_saat_ini;
    addProduct(product, stepToAdd, product.satuan_dasar);
  };

  const handleIncrementLine = (lineKey: string) => {
    const line = cartSummary.lines.find((l) => l.key === lineKey);
    if (!line) return;

    const usedBase = cartSummary.totalBaseByProduct.get(line.product.id) || 0;
    const neededBase = line.nilai_konversi;
    if (usedBase + neededBase > line.product.stok_saat_ini + 1e-9) {
      setPosWarning(
        `Stok "${line.product.nama}" tidak cukup untuk ditambah 1 ${line.nama_satuan} lagi (tersedia ${formatQtyUnit(line.product.stok_saat_ini, line.product.satuan_dasar)}).`
      );
      return;
    }

    // Aturan Wajib: Stepper kanan selalu berfungsi sebagai tombol tambah (+)
    incrementItem(lineKey, 1);
  };

  const handleUnitChange = (lineKey: string, nextUnitName: string) => {
    const line = cartSummary.lines.find((l) => l.key === lineKey);
    if (!line) return;

    const nextKonversi =
      nextUnitName.toLowerCase() === line.product.satuan_dasar.toLowerCase()
        ? 1
        : Number(
            line.product.product_units?.find(
              (u) => u.nama_satuan.toLowerCase() === nextUnitName.toLowerCase()
            )?.nilai_konversi || 1
          );

    const otherLinesBase = Number(
      (
        (cartSummary.totalBaseByProduct.get(line.product.id) || 0) - line.qty_dasar
      ).toFixed(3)
    );
    const availableBaseForThisLine = Number(
      (line.product.stok_saat_ini - otherLinesBase).toFixed(3)
    );

    if (nextKonversi > availableBaseForThisLine + 1e-9 && line.qty * nextKonversi > availableBaseForThisLine + 1e-9) {
      const maxUnits = Number((availableBaseForThisLine / nextKonversi).toFixed(3));
      if (maxUnits <= 0) {
        setPosWarning(
          `Stok "${line.product.nama}" tidak mencukupi untuk satuan ${nextUnitName}.`
        );
        return;
      }
      setItemQty(lineKey, maxUnits);
    }

    changeItemUnit(lineKey, nextUnitName);
  };

  const handleQuickProductCreated = (newProduct: Product, shouldAddToCart: boolean) => {
    setProducts((prev) =>
      [...prev, newProduct].sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    );
    if (shouldAddToCart) {
      if (newProduct.stok_saat_ini > 0) {
        const initialCartQty = newProduct.stok_saat_ini >= 1 ? 1 : newProduct.stok_saat_ini;
        addProduct(newProduct, initialCartQty, newProduct.satuan_dasar);
      } else {
        setPosWarning(
          `Barang "${newProduct.nama}" tersimpan dengan stok 0. Tambahkan stok terlebih dahulu sebelum dijual.`
        );
      }
    }
  };

  const handleOpenShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOpeningShift) return;
    setShiftModalError(null);
    const modalAwal = parseRupiahInput(modalAwalStr);
    setIsOpeningShift(true);
    try {
      await openShift(modalAwal);
      setIsOpenShiftModalOpen(false);
      if (cartSummary.lines.length > 0) {
        setIsPaymentOpen(true);
      }
    } catch (err) {
      setShiftModalError(
        err instanceof Error ? err.message : 'Gagal membuka shift kasir.'
      );
    } finally {
      setIsOpeningShift(false);
    }
  };

  const handleCheckoutSuccess = async (createdTx: Transaction) => {
    setIsPaymentOpen(false);
    clearCart();
    setCompletedTx(createdTx);

    // Refresh stok katalog & target laci shift di latar belakang
    void loadPosMasterData();
    void fetchActiveShift();

    // Cetak nota thermal langsung via Electron IPC (atau simulasi saat development)
    const receiptPayload = transactionToReceiptPayload(createdTx, {
      fallbackKasirNama: user?.nama || 'Kasir Happy Jaya',
      isReprint: false,
    });
    const printRes = await printThermalReceipt(receiptPayload);
    setLastPrintResult(printRes);
  };

  // ==========================================
  // STATE LAYAR 17: PEMBAYARAN BERHASIL
  // ==========================================
  if (completedTx) {
    return (
      <div className="min-h-screen flex flex-col bg-canvas">
        <header className="bg-surface border-b-1.5 border-line px-7 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-extrabold text-ink leading-tight">
              Kasir POS
            </h1>
            <p className="text-[16px] font-medium text-ink-muted">
              {formatTanggalIndo(new Date(), { withDayName: true })}
            </p>
          </div>
          <div>
            {activeShift ? (
              <Badge variant="success">
                Kasir Buka ({formatJam(activeShift.waktu_buka)})
              </Badge>
            ) : (
              <Badge variant="warning">Shift Belum Dibuka</Badge>
            )}
          </div>
        </header>

        <PaymentSuccessView
          transaction={completedTx}
          initialPrintResult={lastPrintResult}
          onNewTransaction={() => {
            setCompletedTx(null);
            setLastPrintResult(null);
            setTimeout(() => searchInputRef.current?.focus(), 30);
          }}
        />
      </div>
    );
  }

  // ==========================================
  // STATE LAYAR 01: KASIR POS UTAMA
  // ==========================================
  return (
    <div className="h-screen flex flex-col bg-canvas overflow-hidden">
      {/* Header Atas Kasir */}
      <header className="h-[56px] shrink-0 bg-surface border-b border-line px-5 flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-ink tracking-tight">Kasir</h1>

        <div className="flex items-center gap-3">
          <span className="text-[13px] font-medium text-ink-muted">
            {formatTanggalIndo(new Date(), { withDayName: true })}
          </span>
          {activeShift ? (
            <Badge variant="success">
              Kasir Buka ({formatJam(activeShift.waktu_buka)})
            </Badge>
          ) : (
            <Button
              type="button"
              variant="warning"
              size="sm"
              onClick={() => {
                setShiftModalError(null);
                setIsOpenShiftModalOpen(true);
              }}
            >
              Buka Shift Kasir
            </Button>
          )}
        </div>
      </header>

      {/* Area Utama 2 Panel: Katalog Grid (Kiri) + Nota Belanja (Kanan) */}
      <div className="flex-1 flex min-h-0">
        {/* PANEL KIRI: PENCARIAN, KATEGORI, & KATALOG */}
        <section className="flex-1 min-w-0 p-4 overflow-y-auto space-y-3.5">
          {/* Baris Cari Barang (F2) + Tombol + Barang Baru */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama barang di sini... (F2)"
                className="w-full h-10 pl-3.5 pr-10 bg-surface border border-line rounded-lg text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <Search
                className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            <Button
              type="button"
              variant="dark"
              onClick={() => setIsQuickAddOpen(true)}
              className="h-10 shrink-0"
            >
              + Barang Baru
            </Button>
          </div>

          {/* Filter Kategori Pill */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('ALL')}
              className={[
                'h-9 px-3.5 rounded-lg border text-[13px] font-semibold transition-colors',
                selectedCategoryId === 'ALL'
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface text-ink border-line hover:border-primary',
              ].join(' ')}
            >
              Semua
            </button>

            {categories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={[
                    'h-9 px-3.5 rounded-lg border text-[13px] font-semibold transition-colors',
                    isSelected
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface text-ink border-line hover:border-primary',
                  ].join(' ')}
                >
                  {cat.nama}
                </button>
              );
            })}
          </div>

          {posWarning && (
            <div className="bg-warning-soft border-1.5 border-warning rounded-[8px] px-4 py-3 text-[16px] font-semibold text-amber-900 flex items-center justify-between gap-3">
              <span>{posWarning}</span>
              <button
                type="button"
                onClick={() => setPosWarning(null)}
                className="font-bold underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {loadError ? (
            <div className="bg-danger-soft border-1.5 border-danger rounded-[8px] p-5 space-y-3">
              <div className="text-[17px] font-bold text-danger-ink">{loadError}</div>
              <Button variant="outline" onClick={() => void loadPosMasterData()}>
                Muat Ulang Katalog
              </Button>
            </div>
          ) : isLoadingData ? (
            <div className="bg-surface border-1.5 border-line rounded-[8px] p-8 text-center text-[18px] font-semibold text-ink-muted">
              Memuat daftar barang toko...
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-surface border-1.5 border-line rounded-[8px] p-8 text-center space-y-3">
              <div className="text-[18px] font-bold text-ink">
                {products.length === 0
                  ? 'Belum ada barang.'
                  : 'Barang tidak ditemukan.'}
              </div>
              <div>
                <Button variant="primary" onClick={() => setIsQuickAddOpen(true)}>
                  + Tambah Barang Cepat
                </Button>
              </div>
            </div>
          ) : (
            /* GRID RESPONSIF SERAGAM: 3 kolom, xl: 4 kolom */
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 items-stretch">
              {filteredProducts.map((product) => {
                const fotoSrc = resolveUploadUrl(product.foto_url);
                const isOutOfStock = product.stok_saat_ini <= 0;
                const isSelected = selectedProductIds.has(product.id);
                const displayPrice =
                  tipePembeli === 'RESELLER'
                    ? product.harga_reseller
                    : product.harga_eceran;

                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => handleToggleProductCard(product)}
                    disabled={isOutOfStock && !isSelected}
                    className={[
                      'h-full rounded-xl p-3 text-left flex flex-col shadow-sm transition-colors',
                      isSelected
                        ? 'bg-primary-soft/35 border-2 border-primary ring-2 ring-primary/20 cursor-pointer'
                        : isOutOfStock
                          ? 'bg-surface border border-line opacity-60 cursor-not-allowed'
                          : 'bg-surface border border-line hover:border-primary active:bg-slate-50 cursor-pointer',
                    ].join(' ')}
                  >
                    <div className="relative h-28 w-full rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center mb-2.5 shrink-0">
                      {fotoSrc ? (
                        <img
                          src={fotoSrc}
                          alt={product.nama}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-8 h-8 text-slate-400" aria-hidden="true" />
                      )}
                      {isSelected && (
                        <span className="absolute top-1.5 right-1.5 bg-primary text-white text-xs font-semibold px-2 py-0.5 rounded-md shadow-sm">
                          Dipilih
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-ink leading-snug line-clamp-2 min-h-[2.5rem]">
                      {product.nama}
                    </div>

                    <div
                      className={[
                        'mt-1.5 text-xs font-medium tabular-nums',
                        isOutOfStock
                          ? 'text-danger font-semibold'
                          : product.status_stok === 'HAMPIR_HABIS'
                            ? 'text-warning font-semibold'
                            : 'text-ink-muted',
                      ].join(' ')}
                    >
                      {isOutOfStock
                        ? `Habis · 0 ${product.satuan_dasar}`
                        : `Stok: ${formatQtyUnit(product.stok_saat_ini, product.satuan_dasar)}`}
                    </div>

                    <div className="mt-auto pt-2 border-t border-slate-100 text-[15px] font-bold text-primary tabular-nums">
                      {formatCatalogPrice(displayPrice, product.satuan_dasar)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* PANEL KANAN: NOTA BELANJA */}
        <aside className="w-[380px] xl:w-[410px] shrink-0 bg-surface border-l border-line p-4 flex flex-col justify-between">
          <div className="flex-1 flex flex-col min-h-0">
            <h2 className="text-base font-semibold text-ink mb-2.5">Nota Belanja</h2>

            {/* Toggle Harga Eceran / Harga Reseller (F4) */}
            <div className="grid grid-cols-2 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTipePembeli('ECERAN')}
                className={[
                  'h-10 rounded-lg border text-sm font-semibold transition-colors',
                  tipePembeli === 'ECERAN'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:bg-slate-50',
                ].join(' ')}
              >
                Harga Eceran
              </button>
              <button
                type="button"
                onClick={() => setTipePembeli('RESELLER')}
                className={[
                  'h-10 rounded-lg border text-sm font-semibold transition-colors',
                  tipePembeli === 'RESELLER'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:bg-slate-50',
                ].join(' ')}
              >
                Harga Reseller
              </button>
            </div>

            {/* Daftar Item di Keranjang */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 my-3 pr-1">
              {cartSummary.lines.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                  <div className="text-sm font-semibold text-ink-secondary">
                    Nota belanja masih kosong
                  </div>
                </div>
              ) : (
                cartSummary.lines.map((line) => {
                  const unitOptions = [
                    line.product.satuan_dasar,
                    ...(line.product.product_units || []).map((u) => u.nama_satuan),
                  ];

                  const otherBaseUsed = Number(
                    (
                      (cartSummary.totalBaseByProduct.get(line.product.id) || 0) -
                      line.qty_dasar
                    ).toFixed(3)
                  );
                  const maxBaseForLine = Math.max(
                    0,
                    Number((line.product.stok_saat_ini - otherBaseUsed).toFixed(3))
                  );
                  const maxQtyInCurrentUnit = Number(
                    (maxBaseForLine / line.nilai_konversi).toFixed(3)
                  );

                  const showMinResellerHint =
                    tipePembeli === 'RESELLER' &&
                    !line.harga_reseller_aktif &&
                    (line.product.min_qty_reseller ?? 0) > 0;

                  return (
                    <div key={line.key} className="py-2.5 first:pt-1 space-y-2">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink leading-snug">
                            {line.product.nama}
                          </div>
                          {showMinResellerHint && (
                            <div className="text-xs font-medium text-warning">
                              Min. reseller:{' '}
                              {formatQtyUnit(
                                line.product.min_qty_reseller,
                                line.product.satuan_dasar
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(line.key)}
                          className="text-xs font-semibold text-danger hover:underline shrink-0 py-0.5"
                        >
                          Hapus
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {/* Stepper Kiri: Minus (−) */}
                          <button
                            type="button"
                            onClick={() => decrementItem(line.key, 1)}
                            aria-label={`Kurangi ${line.product.nama}`}
                            className="w-9 h-9 rounded-lg border border-line bg-surface hover:bg-slate-100 active:bg-slate-200 text-base font-bold text-ink flex items-center justify-center select-none"
                          >
                            −
                          </button>

                          {/* Input Kuantitas Desimal */}
                          <CartQtyInput
                            qty={line.qty}
                            maxQtyInUnit={maxQtyInCurrentUnit}
                            unitName={line.nama_satuan}
                            productName={line.product.nama}
                            onCommitQty={(nextQty) => setItemQty(line.key, nextQty)}
                            onStockWarning={setPosWarning}
                          />

                          {/* Stepper Kanan: WAJIB Plus (+) */}
                          <button
                            type="button"
                            onClick={() => handleIncrementLine(line.key)}
                            aria-label={`Tambah ${line.product.nama}`}
                            className="w-9 h-9 rounded-lg border border-line bg-surface hover:bg-slate-100 active:bg-slate-200 text-base font-bold text-ink flex items-center justify-center select-none"
                          >
                            +
                          </button>

                          {/* Dropdown Satuan Dasar / Konversi */}
                          <select
                            value={line.nama_satuan}
                            onChange={(e) => handleUnitChange(line.key, e.target.value)}
                            aria-label={`Satuan ${line.product.nama}`}
                            className="h-9 px-2 rounded-lg border border-line bg-surface text-xs font-semibold text-ink focus:outline-none focus:border-primary"
                          >
                            {unitOptions.map((uName) => (
                              <option key={uName} value={uName}>
                                {uName}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="text-sm font-bold text-ink tabular-nums text-right shrink-0">
                          {formatRupiah(line.subtotal)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Ringkasan Subtotal, Diskon (Rp), Total Bayar, Kurir & Tombol Bayar */}
          <div className="border-t border-line pt-3 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-ink-muted">Subtotal</span>
              <span className="font-semibold text-ink tabular-nums">
                {formatRupiah(cartSummary.subtotal)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 text-sm">
              <label htmlFor="pos-diskon-input" className="font-medium text-ink-muted">
                Diskon (Rp)
              </label>
              <input
                id="pos-diskon-input"
                type="text"
                inputMode="numeric"
                value={diskonInputStr}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (!raw.trim()) {
                    setDiskonInputStr('');
                    setDiskon(0);
                    return;
                  }
                  const numeric = parseRupiahInput(raw);
                  const clamped = Math.min(numeric, cartSummary.subtotal);
                  setDiskonInputStr(formatRibuanInput(clamped));
                  setDiskon(clamped);
                }}
                placeholder="0"
                disabled={cartSummary.lines.length === 0}
                className="w-[132px] h-9 px-2.5 bg-surface border border-line rounded-lg text-right text-sm font-semibold text-ink tabular-nums focus:outline-none focus:border-primary disabled:bg-slate-100"
              />
            </div>

            <div className="flex items-baseline justify-between gap-3 pt-1">
              <span className="text-sm font-bold text-ink tracking-tight">
                TOTAL BAYAR
              </span>
              <span className="text-2xl leading-none font-bold text-ink tabular-nums">
                {formatRupiah(cartSummary.totalBayar)}
              </span>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none py-0.5">
              <input
                type="checkbox"
                checked={perluDiantar}
                onChange={(e) => setPerluDiantar(e.target.checked)}
                className="w-4 h-4 rounded border border-ink accent-primary cursor-pointer"
              />
              <span className="text-sm font-medium text-ink">
                Barang Diantar Kurir Toko
              </span>
            </label>

            {perluDiantar && (
              <div className="bg-canvas border border-line rounded-lg p-2.5 space-y-2">
                <input
                  type="text"
                  value={alamatKirim}
                  onChange={(e) => setDeliveryFields({ alamatKirim: e.target.value })}
                  placeholder="Alamat tujuan pengiriman (opsional)"
                  className="w-full h-9 px-2.5 bg-surface border border-line rounded-lg text-sm font-medium text-ink focus:outline-none focus:border-primary"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={noHpPenerima}
                    onChange={(e) => setDeliveryFields({ noHpPenerima: e.target.value })}
                    placeholder="No. HP penerima"
                    className="w-full h-9 px-2.5 bg-surface border border-line rounded-lg text-sm font-medium text-ink focus:outline-none focus:border-primary"
                  />
                  <input
                    type="text"
                    value={namaKurir}
                    onChange={(e) => setDeliveryFields({ namaKurir: e.target.value })}
                    placeholder="Nama kurir (opsional)"
                    className="w-full h-9 px-2.5 bg-surface border border-line rounded-lg text-sm font-medium text-ink focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            <Button
              type="button"
              variant="success"
              size="lg"
              fullWidth
              disabled={cartSummary.lines.length === 0}
              onClick={handleOpenPayModal}
              className="h-[46px] text-[15px] tracking-wide"
            >
              BAYAR &amp; CETAK NOTA
            </Button>
          </div>
        </aside>
      </div>

      {/* Modal 18: Tambah Barang Cepat */}
      <QuickAddProductModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        categories={categories}
        onCreated={handleQuickProductCreated}
      />

      {/* Modal 04-07: Pembayaran (Tunai, Transfer, QRIS, Tempo) */}
      <PosPaymentModal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        totalBayar={cartSummary.totalBayar}
        diskon={cartSummary.diskon}
        tipePembeli={tipePembeli}
        cartLines={cartSummary.lines}
        perluDiantar={perluDiantar}
        alamatKirim={alamatKirim}
        noHpPenerima={noHpPenerima}
        namaKurir={namaKurir}
        customers={customers}
        onQuickCreateCustomer={(created) =>
          setCustomers((prev) =>
            [...prev, created].sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
          )
        }
        onSuccessCheckout={(tx) => void handleCheckoutSuccess(tx)}
      />

      {/* Modal 09: Buka Shift Kasir (jika kasir mulai transaksi sebelum buka shift) */}
      <ModalShell
        isOpen={isOpenShiftModalOpen}
        onClose={isOpeningShift ? () => {} : () => setIsOpenShiftModalOpen(false)}
        title="Buka shift kasir"
        maxWidthClass="max-w-[500px]"
      >
        <form onSubmit={handleOpenShiftSubmit} className="space-y-5">
          <div>
            <label className="hj-label">Modal awal laci (Rp)</label>
            <input
              type="text"
              inputMode="numeric"
              value={modalAwalStr}
              onChange={(e) =>
                setModalAwalStr(
                  e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                )
              }
              placeholder="0"
              autoFocus
              className="w-full h-[56px] px-4 bg-surface border-1.5 border-line rounded-[8px] text-[24px] font-extrabold text-ink tabular-nums focus:outline-none focus:border-primary"
              disabled={isOpeningShift}
            />
          </div>

          {shiftModalError && (
            <div className="bg-danger-soft border-1.5 border-danger rounded-[8px] px-4 py-3 text-[16px] font-semibold text-danger-ink">
              {shiftModalError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => setIsOpenShiftModalOpen(false)}
              disabled={isOpeningShift}
              fullWidth
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isOpeningShift}
              loadingText="Membuka..."
              fullWidth
            >
              Buka shift & mulai
            </Button>
          </div>
        </form>
      </ModalShell>
    </div>
  );
};

export default Pos;
