import type {
  PaperWidth,
  ReceiptPayload,
  StoreProfile,
} from '../../shared/receipt-lines';

export type PriceType = 'ECERAN' | 'RESELLER';
export type CustomerType = 'BIASA' | 'RESELLER';
export type PaymentMethod = 'TUNAI' | 'TRANSFER' | 'QRIS' | 'TEMPO';
export type TransactionStatus = 'LUNAS' | 'TEMPO' | 'BATAL';
export type StockStatus = 'AMAN' | 'HAMPIR_HABIS' | 'HABIS';
export type DeliveryStatus = 'DIPROSES' | 'DIANTAR' | 'SAMPAI';
export type POStatus = 'MENUNGGU' | 'SEBAGIAN_DITERIMA' | 'SELESAI';
export type ShiftStatus = 'BUKA' | 'TUTUP';
export type ReturnType = 'PELANGGAN' | 'PEMASOK';

export type { PaperWidth, StoreProfile };
export type ThermalReceiptPayload = ReceiptPayload;

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface User {
  id: number;
  nama: string;
  username: string;
  role: 'ADMIN' | 'KASIR';
  is_active?: boolean;
}

export interface CashExpense {
  id: number;
  shift_id: number;
  user_id: number;
  keterangan: string;
  nominal: number;
  bukti_url?: string | null;
  created_at: string;
}

export interface CashierShift {
  id: number;
  user_id: number;
  kasir?: Pick<User, 'id' | 'nama' | 'username'>;
  waktu_buka: string;
  waktu_tutup: string | null;
  status: ShiftStatus;
  modal_awal: number;
  total_penjualan_tunai: number;
  total_pengeluaran_laci: number;
  target_uang_laci: number;
  uang_fisik_laci: number | null;
  selisih: number | null;
  catatan_selisih: string | null;
  perhitungan_laci: {
    modal_awal: number;
    penjualan_tunai: number;
    pengeluaran_laci: number;
    target_uang_laci: number;
  };
  ringkasan_penjualan: {
    jumlah_nota: number;
    penjualan_tunai: number;
    transfer_qris: number;
    bon_tempo: number;
    total_penjualan: number;
  };
  cash_expenses: CashExpense[];
}

export interface Category {
  id: number;
  nama: string;
  jumlah_barang?: number;
  total_produk_terkait?: number;
  digunakan?: boolean;
  dapat_dihapus?: boolean;
}

export interface ProductUnit {
  id?: number;
  product_id?: number;
  nama_satuan: string;
  nilai_konversi: number;
  harga_eceran_satuan?: number | null;
  harga_reseller_satuan?: number | null;
}

export interface PriceHistory {
  id: number;
  product_id: number;
  user_id: number;
  dicatat_oleh?: string;
  tipe_harga: PriceType;
  harga_lama: number;
  harga_baru: number;
  created_at: string;
}

export interface Product {
  id: number;
  category_id: number;
  kategori_nama?: string;
  category?: { id: number; nama: string };
  nama: string;
  merek: string | null;
  lokasi_rak: string | null;
  satuan_dasar: string;
  stok_saat_ini: number;
  stok_minimum: number;
  status_stok: StockStatus;
  harga_eceran: number;
  harga_reseller: number;
  min_qty_reseller: number | null;
  foto_url: string | null;
  is_active: boolean;
  product_units?: ProductUnit[];
  price_histories?: PriceHistory[];
  created_at?: string;
  updated_at?: string;
}

export interface CustomerActiveDebtSummary {
  id: number;
  no_nota: string;
  tanggal_transaksi: string;
  total_akhir: number;
  sisa_tagihan: number;
  jatuh_tempo: string | null;
}

export interface CustomerDebtPaymentMini {
  id: number;
  tanggal_bayar: string;
  jumlah_bayar: number;
  metode_bayar: 'TUNAI' | 'TRANSFER' | 'QRIS';
  bukti_bayar_url: string | null;
}

export interface CustomerTransactionHistoryItem {
  id: number;
  no_nota: string;
  tanggal_transaksi: string;
  metode_bayar: PaymentMethod;
  total_akhir: number;
  sisa_tagihan: number;
  status: TransactionStatus;
  jatuh_tempo: string | null;
  debt_payments: CustomerDebtPaymentMini[];
}

export interface Customer {
  id: number;
  nama: string;
  no_hp: string | null;
  alamat: string | null;
  tipe_pelanggan: CustomerType;
  jenis_pelanggan: 'ECERAN' | 'RESELLER';
  sisa_bon: number;
  jumlah_nota_tempo: number;
  jatuh_tempo_terdekat: string | null;
  status_bon: 'TIDAK_ADA_BON' | 'TERLAMBAT' | 'HARI_INI' | 'BESOK' | 'BELUM_LUNAS';
  label_bon: string;
  hari_tersisa: number | null;
  nota_tempo_aktif?: CustomerActiveDebtSummary[];
  riwayat_transaksi?: CustomerTransactionHistoryItem[];
  created_at?: string;
}

export interface DebtPaymentHistoryItem {
  id: number;
  transaction_id: number;
  no_nota: string | null;
  customer: {
    id: number;
    nama: string;
    no_hp: string | null;
  } | null;
  user_id?: number;
  dicatat_oleh: string | null;
  tanggal_bayar: string;
  jumlah_bayar: number;
  metode_bayar: 'TUNAI' | 'TRANSFER' | 'QRIS';
  bukti_bayar_url: string | null;
  sisa_tagihan_nota: number | null;
  status_nota: TransactionStatus | null;
}

export interface StockAlertItem {
  id: number;
  nama: string;
  merek: string | null;
  lokasi_rak: string | null;
  category_id: number;
  kategori_nama: string | null;
  satuan_dasar: string;
  stok_saat_ini: number;
  stok_minimum: number;
  status_stok: 'HABIS' | 'HAMPIR_HABIS';
}

export type StockMovementType =
  | 'MASUK_KULAKAN'
  | 'KELUAR_PENJUALAN'
  | 'RETUR_PELANGGAN'
  | 'RETUR_PEMASOK'
  | 'OPNAME'
  | 'VOID';

export interface StockMovementItem {
  id: number;
  product_id: number;
  nama_barang: string | null;
  satuan_dasar: string | null;
  stok_saat_ini: number | null;
  user_id?: number;
  dicatat_oleh: string | null;
  tipe: StockMovementType;
  sumber_mutasi: string;
  qty_perubahan: number;
  masuk: number;
  keluar: number;
  catatan: string | null;
  created_at: string;
}

export interface ProductReturnItem {
  id: number;
  no_retur: string;
  tipe_retur: ReturnType;
  jenis_retur_label: string;
  product_id: number;
  nama_barang: string | null;
  satuan_dasar: string | null;
  qty: number;
  qty_perubahan_stok: number;
  transaction_id: number | null;
  no_nota: string | null;
  supplier_id: number | null;
  nama_pemasok: string | null;
  alasan: string;
  penyesuaian_uang: number | null;
  approved_by?: number | null;
  dicatat_oleh: string | null;
  created_at: string;
}

export interface Supplier {
  id: number;
  nama: string;
  no_hp: string | null;
  alamat: string | null;
  jumlah_po?: number;
}

/** Item PO — TANPA harga beli/modal sesuai aturan bisnis TB Happy Jaya */
export interface PurchaseOrderItem {
  id: number;
  purchase_order_id: number;
  product_id: number;
  nama_barang?: string;
  satuan_dasar?: string;
  nama_satuan: string;
  qty_dipesan: number;
  qty_diterima: number;
  sisa_belum_diterima: number;
}

/** Pesanan Kulakan (PO) — TANPA harga beli/modal sesuai aturan bisnis TB Happy Jaya */
export interface PurchaseOrder {
  id: number;
  no_po: string;
  tanggal_pesan: string;
  status: POStatus;
  status_label: string;
  nota_kulakan_url: string | null;
  supplier_id: number;
  supplier?: Supplier;
  user_id?: number;
  dibuat_oleh?: string;
  jumlah_jenis: number;
  total_qty_dipesan: number;
  total_qty_diterima: number;
  created_at: string;
  items: PurchaseOrderItem[];
}

export interface TransactionItem {
  id: number;
  transaction_id: number;
  product_id: number;
  nama_barang?: string;
  satuan_dasar?: string;
  nama_satuan: string;
  qty: number;
  harga_saat_transaksi: number;
  subtotal: number;
}

export interface DeliveryItem {
  id: number;
  product_id: number;
  nama_barang: string | null;
  nama_satuan: string;
  qty: number;
}

export interface Delivery {
  id: number;
  transaction_id: number;
  no_nota?: string;
  tanggal_transaksi?: string;
  total_akhir?: number;
  penerima_nama?: string;
  customer?: {
    id: number;
    nama: string;
    no_hp: string | null;
  } | null;
  alamat_kirim: string;
  no_hp_penerima: string;
  nama_kurir: string | null;
  status: DeliveryStatus;
  status_label: string;
  surat_jalan_url: string | null;
  updated_at: string;
  items?: DeliveryItem[];
}

export interface Transaction {
  id: number;
  no_nota: string;
  tanggal_transaksi: string;
  user_id: number;
  kasir?: Pick<User, 'id' | 'nama' | 'username'>;
  customer_id: number | null;
  customer?: Pick<Customer, 'id' | 'nama' | 'no_hp' | 'alamat' | 'tipe_pelanggan'> | null;
  tipe_pembeli: PriceType;
  metode_bayar: PaymentMethod;
  subtotal: number;
  diskon: number;
  total_akhir: number;
  uang_diterima: number;
  kembalian: number;
  status: TransactionStatus;
  jatuh_tempo: string | null;
  sisa_tagihan: number;
  bukti_bayar_url: string | null;
  void_reason: string | null;
  void_approved_by: number | null;
  items?: TransactionItem[];
  delivery?: Delivery | null;
}

export interface DashboardLowStockItem {
  id: number;
  nama: string;
  kategori_nama: string | null;
  satuan_dasar: string;
  stok_saat_ini: number;
  stok_minimum: number;
  status_stok: 'HABIS' | 'HAMPIR_HABIS';
}

export interface DashboardDueDebtItem {
  transaction_id: number;
  no_nota: string;
  customer_id: number | null;
  nama_pelanggan: string;
  no_hp: string | null;
  sisa_tagihan: number;
  jatuh_tempo: string | null;
  status_jatuh_tempo: 'TIDAK_ADA_BON' | 'TERLAMBAT' | 'HARI_INI' | 'BESOK' | 'BELUM_LUNAS';
  label_jatuh_tempo: string;
  hari_tersisa: number | null;
}

export interface DashboardDailySalesPoint {
  tanggal: string;
  label_hari: string;
  total: number;
  jumlah_nota: number;
  is_today: boolean;
}

export interface DashboardRecentTransactionItem {
  id: number;
  no_nota: string;
  tanggal_transaksi: string;
  pelanggan_nama: string;
  metode_bayar: PaymentMethod;
  total_akhir: number;
  status: TransactionStatus;
}

export interface DashboardCategoryStockItem {
  id: number;
  nama: string;
  jumlah_barang: number;
  total_stok: number;
}

export interface DashboardSummaryData {
  active_shift: CashierShift | null;
  penjualan_hari_ini: {
    total: number;
    jumlah_nota: number;
    tunai: number;
    tempo: number;
  };
  uang_tunai_di_laci: {
    total: number;
    penjualan_tunai_hari_ini: number;
    target_uang_laci_aktif: number | null;
  };
  transfer_qris_hari_ini: {
    total: number;
    transfer: number;
    qris: number;
  };
  total_bon_aktif: {
    total: number;
    jumlah_pelanggan: number;
    jumlah_nota: number;
  };
  barang_hampir_habis: {
    total_count: number;
    items: DashboardLowStockItem[];
  };
  bon_jatuh_tempo: {
    total_count: number;
    items: DashboardDueDebtItem[];
  };
  penjualan_7_hari?: DashboardDailySalesPoint[];
  transaksi_terakhir?: DashboardRecentTransactionItem[];
  stok_per_kategori?: DashboardCategoryStockItem[];
}

export interface DailySalesBreakdownItem {
  tanggal: string;
  jumlah_nota: number;
  tunai: number;
  transfer: number;
  qris: number;
  tempo: number;
  total: number;
}

export interface SalesSummaryReportData {
  periode: {
    mode: string;
    start_date: string;
    end_date: string;
    month: number | null;
    year: number | null;
  };
  total_penjualan: number;
  total_subtotal: number;
  total_diskon: number;
  jumlah_nota: number;
  penjualan_per_metode: {
    tunai: number;
    transfer: number;
    qris: number;
    transfer_qris: number;
    bon_tempo: number;
  };
  jumlah_nota_per_metode?: {
    tunai: number;
    transfer: number;
    qris: number;
    bon_tempo: number;
  };
  daily_breakdown?: DailySalesBreakdownItem[];
  rekap_penerimaan: {
    sudah_diterima: number;
    belum_diterima: number;
    total: number;
    cicilan_diterima_periode: number;
    jumlah_cicilan_periode: number;
  };
  nota_dibatalkan: {
    jumlah_nota: number;
    total_nilai: number;
  };
}

export interface StockSummaryReportItem {
  product_id: number;
  nama_barang: string;
  category_id: number;
  kategori_nama: string | null;
  merek: string | null;
  lokasi_rak: string | null;
  satuan_dasar: string;
  total_masuk: number;
  total_keluar: number;
  stok_sekarang: number;
  bergerak: boolean;
}

export interface StockSummaryReportData {
  periode: {
    mode: string;
    start_date: string;
    end_date: string;
    month: number;
    year: number;
  };
  only_moved: boolean;
  summary: {
    jumlah_ditampilkan: number;
    jumlah_barang_bergerak: number;
    total_masuk_semua?: number;
    total_keluar_semua?: number;
  };
  items: StockSummaryReportItem[];
}

export interface ShiftReportListData {
  items: CashierShift[];
  summary: {
    shift_selesai: number;
    shift_aktif: number;
    total_selisih: number;
  };
  pagination: PaginationMeta;
}

export interface PrintReceiptOptions {
  paperWidth?: PaperWidth;
  forcePreview?: boolean;
}

export interface PrintReceiptResult {
  success: boolean;
  simulated: boolean;
  mode: 'spooler' | 'escpos-share' | 'preview';
  paperWidth: PaperWidth;
  printerName: string | null;
  message: string;
}

export interface SystemPrinterInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
  isVirtual: boolean;
}

export interface PrinterSettingsClient {
  paperWidth: PaperWidth;
  printerName: string | null;
  mode: 'spooler' | 'escpos-share';
  sharePath: string;
  copies: number;
  simulateWhenUnavailable: boolean;
  store: StoreProfile;
}

export interface ElectronPrinterAPI {
  isElectron: boolean;
  printReceipt: (
    payload: ThermalReceiptPayload,
    options?: PrintReceiptOptions
  ) => Promise<PrintReceiptResult>;
  previewReceipt: (
    payload: ThermalReceiptPayload,
    paperWidth?: PaperWidth
  ) => Promise<PrintReceiptResult>;
  testPrint: (paperWidth?: PaperWidth) => Promise<PrintReceiptResult>;
  listPrinters: () => Promise<SystemPrinterInfo[]>;
  getPrinterSettings: () => Promise<PrinterSettingsClient>;
  savePrinterSettings: (
    partial: Partial<PrinterSettingsClient>
  ) => Promise<PrinterSettingsClient>;
}

declare global {
  interface Window {
    electronAPI?: ElectronPrinterAPI;
  }
}
