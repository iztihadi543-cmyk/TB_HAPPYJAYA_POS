import type {
  PaperWidth,
  PrintReceiptOptions,
  PrintReceiptResult,
  ThermalReceiptPayload,
  Transaction,
} from '../types';

const PAPER_WIDTH_STORAGE_KEY = 'hj_pos_paper_width';

export function getPreferredPaperWidth(): PaperWidth {
  const stored = localStorage.getItem(PAPER_WIDTH_STORAGE_KEY);
  return stored === '58' ? 58 : 80;
}

export function setPreferredPaperWidth(width: PaperWidth): void {
  localStorage.setItem(PAPER_WIDTH_STORAGE_KEY, String(width));
  if (window.electronAPI?.savePrinterSettings) {
    void window.electronAPI.savePrinterSettings({ paperWidth: width });
  }
}

/**
 * Konversi objek Transaction dari backend menjadi payload cetak nota thermal 58mm/80mm.
 */
export function transactionToReceiptPayload(
  tx: Transaction,
  options: { fallbackKasirNama?: string; isReprint?: boolean } = {}
): ThermalReceiptPayload {
  const { fallbackKasirNama = 'Kasir Happy Jaya', isReprint = false } = options;

  return {
    no_nota: tx.no_nota,
    tanggal_transaksi: tx.tanggal_transaksi,
    kasir_nama: tx.kasir?.nama || fallbackKasirNama,
    pelanggan_nama: tx.customer?.nama || null,
    tipe_pembeli: tx.tipe_pembeli,
    metode_bayar: tx.metode_bayar,
    status: tx.status,
    is_reprint: isReprint,
    items: (tx.items || []).map((it) => ({
      nama_barang: it.nama_barang || `Barang #${it.product_id}`,
      qty: it.qty,
      nama_satuan: it.nama_satuan,
      harga_satuan: it.harga_saat_transaksi,
      subtotal: it.subtotal,
    })),
    subtotal: tx.subtotal,
    diskon: tx.diskon,
    total_akhir: tx.total_akhir,
    uang_diterima: tx.uang_diterima,
    kembalian: tx.kembalian,
    sisa_tagihan: tx.sisa_tagihan,
    jatuh_tempo: tx.jatuh_tempo,
    perlu_diantar: Boolean(tx.delivery),
    alamat_kirim: tx.delivery?.alamat_kirim || null,
  };
}

/**
 * Cetak nota thermal langsung via Electron Main Process (IPC) tanpa dialog print browser.
 * Jika dijalankan di browser biasa (saat development) atau printer fisik belum tercolok,
 * mengembalikan `simulated: true` sehingga UI dapat membuka modal pratinjau struk thermal.
 */
export async function printThermalReceipt(
  payload: ThermalReceiptPayload,
  options: PrintReceiptOptions = {}
): Promise<PrintReceiptResult> {
  const paperWidth = options.paperWidth || getPreferredPaperWidth();

  if (window.electronAPI?.isElectron && window.electronAPI.printReceipt) {
    return window.electronAPI.printReceipt(payload, {
      ...options,
      paperWidth,
    });
  }

  return {
    success: true,
    simulated: true,
    mode: 'preview',
    paperWidth,
    printerName: null,
    message: `Simulasi cetak nota thermal (${paperWidth}mm) — mode pengembangan tanpa printer USB.`,
  };
}
