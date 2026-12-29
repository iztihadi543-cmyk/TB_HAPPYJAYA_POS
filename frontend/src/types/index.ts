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
  created_at?: string;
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

export interface Delivery {
  id: number;
  transaction_id: number;
  no_nota?: string;
  tanggal_transaksi?: string;
  penerima_nama?: string;
  alamat_kirim: string;
  no_hp_penerima: string;
  nama_kurir: string | null;
  status: DeliveryStatus;
  status_label: string;
  surat_jalan_url: string | null;
  updated_at: string;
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
