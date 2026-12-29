/**
 * Modul bersama (Renderer React + Electron Main Process) untuk menyusun isi nota thermal.
 * Satu sumber kebenaran: pratinjau di layar, cetak via OS spooler, dan byte ESC/POS
 * semuanya dibangun dari daftar baris yang sama sehingga hasilnya identik.
 *
 * File ini WAJIB murni TypeScript (tanpa DOM / Node API).
 */

export type PaperWidth = 58 | 80;
export type ReceiptPriceType = 'ECERAN' | 'RESELLER';
export type ReceiptPaymentMethod = 'TUNAI' | 'TRANSFER' | 'QRIS' | 'TEMPO';
export type ReceiptStatus = 'LUNAS' | 'TEMPO' | 'BATAL';

export interface ReceiptItem {
  nama_barang: string;
  qty: number;
  nama_satuan: string;
  harga_satuan: number;
  subtotal: number;
}

export interface ReceiptPayload {
  no_nota: string;
  tanggal_transaksi: string;
  kasir_nama: string;
  pelanggan_nama?: string | null;
  tipe_pembeli: ReceiptPriceType;
  metode_bayar: ReceiptPaymentMethod;
  status?: ReceiptStatus;
  items: ReceiptItem[];
  subtotal: number;
  diskon: number;
  total_akhir: number;
  uang_diterima: number;
  kembalian: number;
  sisa_tagihan?: number;
  jatuh_tempo?: string | null;
  perlu_diantar?: boolean;
  alamat_kirim?: string | null;
  /** true jika dicetak dari tombol Cetak Ulang Nota (ditandai "SALINAN NOTA"). */
  is_reprint?: boolean;
}

export interface StoreProfile {
  nama: string;
  alamat: string;
  telepon: string;
  catatan_kaki: string;
}

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  nama: 'TB HAPPY JAYA',
  alamat: 'Toko Bangunan & Material',
  telepon: '',
  catatan_kaki: 'Terima kasih atas kunjungan Anda',
};

export const PAPER_SPECS: Record<PaperWidth, { charsPerLine: number; printableWidthMm: number }> = {
  58: { charsPerLine: 32, printableWidthMm: 48 },
  80: { charsPerLine: 48, printableWidthMm: 72 },
};

export type ReceiptAlign = 'left' | 'center' | 'right';

export type ReceiptLine =
  | {
      kind: 'text';
      text: string;
      align: ReceiptAlign;
      bold?: boolean;
      /** Tinggi ganda (ESC/POS GS ! 0x01) — lebar karakter tetap. */
      tall?: boolean;
      /** Lebar + tinggi ganda (ESC/POS GS ! 0x11) — jumlah karakter per baris jadi setengah. */
      large?: boolean;
    }
  | { kind: 'divider'; char: '-' | '=' }
  | { kind: 'feed'; lines: number };

const METHOD_LABEL: Record<ReceiptPaymentMethod, string> = {
  TUNAI: 'Tunai',
  TRANSFER: 'Transfer',
  QRIS: 'QRIS',
  TEMPO: 'Bon / Tempo',
};

/**
 * Ubah teks menjadi ASCII aman untuk printer thermal (umumnya hanya mendukung codepage dasar).
 */
export function toPrinterSafeText(input: string): string {
  return String(input ?? '')
    .replace(/[\u00B7\u2022]/g, '-')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00D7/g, 'x')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '?');
}

function groupThousands(intValue: number): string {
  const abs = Math.abs(Math.round(intValue));
  return abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function receiptRupiah(value: number): string {
  const num = Number(value) || 0;
  return `${num < 0 ? '-' : ''}Rp ${groupThousands(num)}`;
}

export function receiptQty(value: number): string {
  const num = Number(value) || 0;
  const fixed = Number(num.toFixed(3));
  const [intPart, decPart] = String(fixed).split('.');
  const grouped = groupThousands(Number(intPart));
  return decPart ? `${grouped},${decPart}` : grouped;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function receiptDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad2(dt.getHours())}.${pad2(dt.getMinutes())}`;
}

export function receiptDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
}

/** Pecah teks panjang menjadi beberapa baris sesuai lebar karakter kertas. */
export function wrapText(text: string, width: number): string[] {
  const words = toPrinterSafeText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Susun dua kolom (kiri rata kiri, kanan rata kanan) dalam satu lebar baris penuh. */
export function twoColumns(left: string, right: string, width: number): string[] {
  const safeLeft = toPrinterSafeText(left);
  const safeRight = toPrinterSafeText(right);
  const room = width - safeRight.length - 1;
  if (room >= safeLeft.length) {
    return [safeLeft + ' '.repeat(width - safeLeft.length - safeRight.length) + safeRight];
  }
  const leftLines = wrapText(safeLeft, Math.max(8, room));
  const last = leftLines.pop() ?? '';
  return [
    ...leftLines,
    last + ' '.repeat(Math.max(1, width - last.length - safeRight.length)) + safeRight,
  ];
}

export function buildReceiptLines(
  payload: ReceiptPayload,
  paperWidth: PaperWidth,
  store: StoreProfile = DEFAULT_STORE_PROFILE
): ReceiptLine[] {
  const width = PAPER_SPECS[paperWidth].charsPerLine;
  const lines: ReceiptLine[] = [];
  const text = (t: string, align: ReceiptAlign = 'left', extra: Partial<Extract<ReceiptLine, { kind: 'text' }>> = {}) =>
    lines.push({ kind: 'text', text: toPrinterSafeText(t), align, ...extra });
  const pairs = (left: string, right: string, extra: Partial<Extract<ReceiptLine, { kind: 'text' }>> = {}) =>
    twoColumns(left, right, width).forEach((row) => text(row, 'left', extra));
  const divider = (char: '-' | '=' = '-') => lines.push({ kind: 'divider', char });

  // Kepala nota
  const storeName = toPrinterSafeText(store.nama || DEFAULT_STORE_PROFILE.nama);
  if (storeName.length <= Math.floor(width / 2)) {
    text(storeName, 'center', { bold: true, large: true });
  } else {
    wrapText(storeName, width).forEach((row) => text(row, 'center', { bold: true, tall: true }));
  }
  if (store.alamat) wrapText(store.alamat, width).forEach((row) => text(row, 'center'));
  if (store.telepon) text(`Telp. ${store.telepon}`, 'center');

  if (payload.is_reprint) {
    lines.push({ kind: 'feed', lines: 1 });
    text('** SALINAN NOTA **', 'center', { bold: true });
  }
  if (payload.status === 'BATAL') {
    lines.push({ kind: 'feed', lines: 1 });
    text('*** NOTA DIBATALKAN ***', 'center', { bold: true });
  }

  divider('=');
  pairs('No. Nota', payload.no_nota);
  pairs('Tanggal', receiptDateTime(payload.tanggal_transaksi));
  pairs('Kasir', payload.kasir_nama || '-');
  if (payload.pelanggan_nama) pairs('Pelanggan', payload.pelanggan_nama);
  pairs('Harga', payload.tipe_pembeli === 'RESELLER' ? 'Reseller' : 'Eceran');
  divider('-');

  // Rincian barang
  for (const item of payload.items) {
    wrapText(item.nama_barang, width).forEach((row) => text(row, 'left', { bold: true }));
    pairs(
      `  ${receiptQty(item.qty)} ${item.nama_satuan} x ${receiptRupiah(item.harga_satuan)}`,
      receiptRupiah(item.subtotal)
    );
  }
  divider('-');

  // Total & pembayaran
  pairs('Subtotal', receiptRupiah(payload.subtotal));
  if (payload.diskon > 0) pairs('Diskon', `-${receiptRupiah(payload.diskon)}`);
  pairs('TOTAL', receiptRupiah(payload.total_akhir), { bold: true, tall: true });
  divider('-');
  pairs('Metode Bayar', METHOD_LABEL[payload.metode_bayar] ?? payload.metode_bayar);

  if (payload.metode_bayar === 'TEMPO') {
    if (payload.uang_diterima > 0) pairs('Uang Muka', receiptRupiah(payload.uang_diterima));
    pairs('Sisa Bon', receiptRupiah(payload.sisa_tagihan ?? payload.total_akhir), { bold: true });
    pairs('Jatuh Tempo', receiptDate(payload.jatuh_tempo));
  } else if (payload.metode_bayar === 'TUNAI') {
    pairs('Uang Diterima', receiptRupiah(payload.uang_diterima));
    pairs('Kembalian', receiptRupiah(payload.kembalian), { bold: true });
  } else {
    pairs('Dibayar', receiptRupiah(payload.uang_diterima || payload.total_akhir));
  }

  if (payload.perlu_diantar) {
    divider('-');
    text('DIANTAR KURIR TOKO', 'center', { bold: true });
    if (payload.alamat_kirim) wrapText(`Tujuan: ${payload.alamat_kirim}`, width).forEach((row) => text(row));
  }

  divider('=');
  if (store.catatan_kaki) wrapText(store.catatan_kaki, width).forEach((row) => text(row, 'center'));
  lines.push({ kind: 'feed', lines: 3 });

  return lines;
}

/** Contoh nota untuk tombol "Uji Cetak" di Pengaturan Printer. */
export function buildSampleReceiptPayload(): ReceiptPayload {
  return {
    no_nota: 'NT-UJI-CETAK',
    tanggal_transaksi: new Date().toISOString(),
    kasir_nama: 'Kasir Happy Jaya',
    pelanggan_nama: null,
    tipe_pembeli: 'ECERAN',
    metode_bayar: 'TUNAI',
    status: 'LUNAS',
    items: [
      { nama_barang: 'Semen Tiga Roda 50kg', qty: 10, nama_satuan: 'sak', harga_satuan: 68000, subtotal: 680000 },
      { nama_barang: 'Paku Beton 5cm', qty: 1.5, nama_satuan: 'kg', harga_satuan: 24000, subtotal: 36000 },
    ],
    subtotal: 716000,
    diskon: 20000,
    total_akhir: 696000,
    uang_diterima: 700000,
    kembalian: 4000,
  };
}
