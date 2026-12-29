const BACKEND_ORIGIN = 'http://localhost:5000';

const rupiahNumberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

/**
 * Format angka nominal ke Rupiah Indonesia.
 * Contoh: 696000 -> "Rp 696.000", -350000 -> "− Rp 350.000"
 */
export function formatRupiah(
  value: number | string | null | undefined,
  options: { withPrefix?: boolean; showPlus?: boolean } = {}
): string {
  const { withPrefix = true, showPlus = false } = options;
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return withPrefix ? 'Rp 0' : '0';

  const isNegative = num < 0;
  const absFormatted = rupiahNumberFormatter.format(Math.round(Math.abs(num)));
  const core = withPrefix ? `Rp ${absFormatted}` : absFormatted;

  if (isNegative) return `− ${core}`;
  if (showPlus && num > 0) return `+ ${core}`;
  return core;
}

/**
 * Parse teks input nominal ribuan ("500.000" atau "500000") menjadi number bulat >= 0.
 */
export function parseRupiahInput(raw: string): number {
  const digitsOnly = raw.replace(/[^\d]/g, '');
  if (!digitsOnly) return 0;
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Format tampilan input nominal ribuan tanpa "Rp " (contoh: 500000 -> "500.000").
 */
export function formatRibuanInput(value: number | string | null | undefined): string {
  if (value === '' || value === null || value === undefined) return '';
  const num = typeof value === 'string' ? parseRupiahInput(value) : Math.round(value);
  if (!Number.isFinite(num)) return '';
  return rupiahNumberFormatter.format(Math.max(0, num));
}

/**
 * Format stok/kuantitas desimal hingga 3 angka di belakang koma memakai koma Indonesia.
 * Contoh: 45 -> "45", 18.5 -> "18,5", 2.75 -> "2,75"
 */
export function formatDecimal(
  value: number | string | null | undefined,
  maxDecimals = 3
): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';

  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(num);
}

/**
 * Format kuantitas beserta satuan (contoh: "18,5 kg", "45 sak").
 */
export function formatQtyUnit(
  qty: number | string | null | undefined,
  unit: string
): string {
  return `${formatDecimal(qty)} ${unit}`.trim();
}

/**
 * Sanitasi string input desimal saat diketik pengguna agar koma/titik desimal tetap nyaman diketik.
 */
export function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.,]/g, '').replace(/\./g, ',');
  const parts = cleaned.split(',');
  if (parts.length <= 1) return parts[0];
  return `${parts[0]},${parts.slice(1).join('').slice(0, 3)}`;
}

/**
 * Konversi string input desimal ("0,5" atau "1.5") menjadi JS number (maks 3 desimal).
 */
export function parseDecimalInput(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Number(raw.toFixed(3)) : 0;
  }
  if (!raw) return 0;
  const normalized = String(raw).trim().replace(/\./g, '').replace(',', '.');
  // Jika pengguna memakai titik sebagai desimal tunggal (misal "1.5"), tangani juga
  const rawStr = String(raw).trim();
  const directDotMatch = /^\d+(\.\d{1,3})?$/.test(rawStr);
  const parsed = Number(directDotMatch ? rawStr : normalized);
  return Number.isFinite(parsed) ? Number(parsed.toFixed(3)) : 0;
}

/**
 * Generator tombol Quick Cash dinamis mengikuti total bayar (Aturan Bisnis #8).
 * Contoh total Rp 696.000 -> [700000, 750000, 800000].
 */
export function getDynamicQuickCashNominals(totalBayar: number): number[] {
  const total = Math.max(0, Math.ceil(totalBayar));
  if (total === 0) return [50000, 100000, 200000];

  const pool = new Set<number>();
  const ceilTo = (step: number) => Math.ceil(total / step) * step;

  const next10k = ceilTo(10000);
  const next20k = ceilTo(20000);
  const next50k = ceilTo(50000);
  const next100k = ceilTo(100000);

  if (next10k > total && total >= 20000) pool.add(next10k);
  if (next20k > total && total < 50000) pool.add(next20k);
  if (next50k > total) pool.add(next50k);
  if (next100k > total) pool.add(next100k);

  const anchor50k = next50k > total ? next50k : total + 50000;
  pool.add(anchor50k);
  pool.add(anchor50k + 50000);
  pool.add(anchor50k + 100000);
  pool.add(anchor50k + 150000);

  return Array.from(pool)
    .filter((nom) => nom > total)
    .sort((a, b) => a - b)
    .slice(0, 3);
}

/**
 * Format tanggal Bahasa Indonesia (contoh: "Selasa, 29 Desember 2026" atau "29 Des 2026").
 */
export function formatTanggalIndo(
  dateInput: string | Date | null | undefined,
  options: { withDayName?: boolean; shortMonth?: boolean; withTime?: boolean } = {}
): string {
  if (!dateInput) return '—';
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '—';

  const { withDayName = false, shortMonth = false, withTime = false } = options;

  const datePart = new Intl.DateTimeFormat('id-ID', {
    ...(withDayName ? { weekday: 'long' } : {}),
    day: 'numeric',
    month: shortMonth ? 'short' : 'long',
    year: 'numeric',
  }).format(dt);

  if (!withTime) return datePart;
  return `${datePart} · ${formatJam(dt)}`;
}

/**
 * Format jam lokal HH.mm (contoh: "07.30").
 */
export function formatJam(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—';
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '—';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}.${mm}`;
}

/**
 * Ubah path relatif /uploads/... dari database menjadi URL penuh http://localhost:5000/uploads/...
 */
export function resolveUploadUrl(relativeUrl: string | null | undefined): string | null {
  if (!relativeUrl) return null;
  if (relativeUrl.startsWith('http://') || relativeUrl.startsWith('https://')) {
    return relativeUrl;
  }
  const normalized = relativeUrl.startsWith('/') ? relativeUrl : `/${relativeUrl}`;
  return `${BACKEND_ORIGIN}${normalized}`;
}
