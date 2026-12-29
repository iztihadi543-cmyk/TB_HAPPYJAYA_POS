import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { DEFAULT_STORE_PROFILE, type PaperWidth, type StoreProfile } from '../shared/receipt-lines';

export type PrintMode = 'spooler' | 'escpos-share';

export interface PrinterSettings {
  paperWidth: PaperWidth;
  /** Nama printer Windows. null = pakai printer default (selama bukan printer virtual/PDF). */
  printerName: string | null;
  mode: PrintMode;
  /** Path share printer untuk mode ESC/POS mentah, contoh: \\localhost\POS58 */
  sharePath: string;
  copies: number;
  /** Tampilkan jendela pratinjau (simulasi) bila printer thermal belum terhubung. */
  simulateWhenUnavailable: boolean;
  store: StoreProfile;
}

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  paperWidth: 80,
  printerName: null,
  mode: 'spooler',
  sharePath: '',
  copies: 1,
  simulateWhenUnavailable: true,
  store: { ...DEFAULT_STORE_PROFILE },
};

function settingsFilePath(): string {
  return path.join(app.getPath('userData'), 'printer-settings.json');
}

export function sanitizePrinterSettings(input: unknown, base: PrinterSettings = DEFAULT_PRINTER_SETTINGS): PrinterSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<PrinterSettings>;
  const rawStore = (raw.store && typeof raw.store === 'object' ? raw.store : {}) as Partial<StoreProfile>;
  const str = (v: unknown, fallback: string, max = 120) =>
    typeof v === 'string' ? v.trim().slice(0, max) : fallback;

  return {
    paperWidth: raw.paperWidth === 58 || raw.paperWidth === 80 ? raw.paperWidth : base.paperWidth,
    printerName:
      raw.printerName === null
        ? null
        : typeof raw.printerName === 'string' && raw.printerName.trim()
          ? raw.printerName.trim()
          : raw.printerName === undefined
            ? base.printerName
            : null,
    mode: raw.mode === 'spooler' || raw.mode === 'escpos-share' ? raw.mode : base.mode,
    sharePath: str(raw.sharePath, base.sharePath, 260),
    copies:
      Number.isInteger(raw.copies) && (raw.copies as number) >= 1 && (raw.copies as number) <= 5
        ? (raw.copies as number)
        : base.copies,
    simulateWhenUnavailable:
      typeof raw.simulateWhenUnavailable === 'boolean'
        ? raw.simulateWhenUnavailable
        : base.simulateWhenUnavailable,
    store: {
      nama: str(rawStore.nama, base.store.nama) || DEFAULT_STORE_PROFILE.nama,
      alamat: str(rawStore.alamat, base.store.alamat),
      telepon: str(rawStore.telepon, base.store.telepon, 40),
      catatan_kaki: str(rawStore.catatan_kaki, base.store.catatan_kaki),
    },
  };
}

export function loadPrinterSettings(): PrinterSettings {
  try {
    const file = settingsFilePath();
    if (!fs.existsSync(file)) return { ...DEFAULT_PRINTER_SETTINGS, store: { ...DEFAULT_STORE_PROFILE } };
    return sanitizePrinterSettings(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return { ...DEFAULT_PRINTER_SETTINGS, store: { ...DEFAULT_STORE_PROFILE } };
  }
}

export function savePrinterSettings(input: unknown): PrinterSettings {
  const merged = sanitizePrinterSettings(input, loadPrinterSettings());
  const file = settingsFilePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}
