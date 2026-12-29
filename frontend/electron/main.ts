import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import {
  buildSampleReceiptPayload,
  type PaperWidth,
  type ReceiptPayload,
} from '../shared/receipt-lines';
import { buildEscPosBuffer } from './escpos';
import {
  loadPrinterSettings,
  savePrinterSettings,
  type PrinterSettings,
} from './printer-settings';
import { buildPreviewPageHtml, buildReceiptHtml } from './receipt-html';

let mainWindow: BrowserWindow | null = null;
let previewWindow: BrowserWindow | null = null;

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

const VIRTUAL_PRINTER_PATTERNS = [
  /microsoft print to pdf/i,
  /microsoft xps/i,
  /onenote/i,
  /^fax$/i,
  /adobe pdf/i,
  /foxit.*pdf/i,
];

function isVirtualPrinterName(name: string): boolean {
  return VIRTUAL_PRINTER_PATTERNS.some((re) => re.test(name));
}

async function getDetectedPrinters(targetWin?: BrowserWindow | null): Promise<SystemPrinterInfo[]> {
  const win = targetWin || mainWindow;
  if (!win || win.isDestroyed()) return [];
  const rawPrinters = await win.webContents.getPrintersAsync();
  return rawPrinters.map((p) => ({
    name: p.name,
    displayName: p.displayName || p.name,
    isDefault: p.isDefault,
    isVirtual: isVirtualPrinterName(p.name),
  }));
}

function openSimulationPreviewWindow(
  payload: ReceiptPayload,
  settings: PrinterSettings,
  paperWidth: PaperWidth,
  notice: string
): void {
  const html = buildPreviewPageHtml(payload, paperWidth, settings.store, notice);
  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;

  if (previewWindow && !previewWindow.isDestroyed()) {
    void previewWindow.loadURL(dataUrl);
    previewWindow.focus();
    return;
  }

  previewWindow = new BrowserWindow({
    width: paperWidth === 58 ? 420 : 520,
    height: 700,
    title: `Simulasi Nota Thermal (${paperWidth}mm) — ${payload.no_nota}`,
    backgroundColor: '#F1F5F9',
    autoHideMenuBar: true,
    parent: mainWindow || undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  void previewWindow.loadURL(dataUrl);
  previewWindow.on('closed', () => {
    previewWindow = null;
  });
}

async function executeThermalPrint(
  payload: ReceiptPayload,
  options: PrintReceiptOptions = {}
): Promise<PrintReceiptResult> {
  const settings = loadPrinterSettings();
  const paperWidth: PaperWidth = options.paperWidth || settings.paperWidth;

  if (options.forcePreview) {
    openSimulationPreviewWindow(
      payload,
      settings,
      paperWidth,
      `Mode Pratinjau Struk Thermal (${paperWidth}mm)`
    );
    return {
      success: true,
      simulated: true,
      mode: 'preview',
      paperWidth,
      printerName: null,
      message: `Pratinjau nota thermal ${paperWidth}mm dibuka.`,
    };
  }

  // Mode 1: Raw ESC/POS langsung ke Windows Shared USB Printer (misal \\localhost\POS58)
  if (settings.mode === 'escpos-share') {
    const targetShare = settings.sharePath.trim();
    if (!targetShare) {
      if (settings.simulateWhenUnavailable) {
        const msg =
          'Path share printer ESC/POS belum diisi. Menampilkan simulasi struk thermal.';
        openSimulationPreviewWindow(payload, settings, paperWidth, msg);
        return {
          success: true,
          simulated: true,
          mode: 'preview',
          paperWidth,
          printerName: null,
          message: msg,
        };
      }
      return {
        success: false,
        simulated: false,
        mode: 'escpos-share',
        paperWidth,
        printerName: null,
        message: 'Path share printer USB ESC/POS belum dikonfigurasi.',
      };
    }

    try {
      const escposBuffer = buildEscPosBuffer(payload, paperWidth, settings.store);
      for (let i = 0; i < settings.copies; i += 1) {
        fs.writeFileSync(targetShare, escposBuffer);
      }
      return {
        success: true,
        simulated: false,
        mode: 'escpos-share',
        paperWidth,
        printerName: targetShare,
        message: `Nota berhasil dicetak langsung via ESC/POS (${targetShare}).`,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Printer tidak merespons';
      if (settings.simulateWhenUnavailable) {
        const msg = `Printer ESC/POS (${targetShare}) belum terhubung (${reason}). Menampilkan simulasi struk thermal.`;
        openSimulationPreviewWindow(payload, settings, paperWidth, msg);
        return {
          success: true,
          simulated: true,
          mode: 'preview',
          paperWidth,
          printerName: targetShare,
          message: msg,
        };
      }
      return {
        success: false,
        simulated: false,
        mode: 'escpos-share',
        paperWidth,
        printerName: targetShare,
        message: `Gagal mencetak ke ${targetShare}: ${reason}`,
      };
    }
  }

  // Mode 2: OS Printer Spooler (silent print tanpa dialog browser)
  const hiddenWin = new BrowserWindow({
    show: false,
    width: 360,
    height: 640,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    const printers = await getDetectedPrinters(hiddenWin);
    const chosenPrinter = settings.printerName
      ? printers.find((p) => p.name === settings.printerName) || null
      : printers.find((p) => p.isDefault && !p.isVirtual) ||
        printers.find((p) => !p.isVirtual) ||
        null;

    // Jika tidak ada printer fisik (hanya Print to PDF / kosong), jalankan fallback simulasi
    if (!chosenPrinter) {
      if (settings.simulateWhenUnavailable) {
        const msg =
          'Printer thermal USB belum terdeteksi di PC ini. Menampilkan simulasi struk thermal (tanpa dialog print).';
        openSimulationPreviewWindow(payload, settings, paperWidth, msg);
        return {
          success: true,
          simulated: true,
          mode: 'preview',
          paperWidth,
          printerName: null,
          message: msg,
        };
      }
      return {
        success: false,
        simulated: false,
        mode: 'spooler',
        paperWidth,
        printerName: null,
        message: 'Printer thermal USB belum tercolok atau belum dipilih.',
      };
    }

    const html = buildReceiptHtml(payload, paperWidth, settings.store);
    await hiddenWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

    await new Promise<void>((resolve, reject) => {
      hiddenWin.webContents.print(
        {
          silent: true,
          printBackground: true,
          deviceName: chosenPrinter.name,
          copies: settings.copies,
          margins: { marginType: 'none' },
        },
        (ok, failureReason) => {
          if (ok) resolve();
          else reject(new Error(failureReason || 'Spooler menolak perintah cetak'));
        }
      );
    });

    return {
      success: true,
      simulated: false,
      mode: 'spooler',
      paperWidth,
      printerName: chosenPrinter.name,
      message: `Nota berhasil dicetak ke printer "${chosenPrinter.displayName}" (${paperWidth}mm).`,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Gagal mencetak ke printer';
    if (settings.simulateWhenUnavailable) {
      const msg = `Printer belum siap (${reason}). Menampilkan simulasi struk thermal.`;
      openSimulationPreviewWindow(payload, settings, paperWidth, msg);
      return {
        success: true,
        simulated: true,
        mode: 'preview',
        paperWidth,
        printerName: null,
        message: msg,
      };
    }
    return {
      success: false,
      simulated: false,
      mode: 'spooler',
      paperWidth,
      printerName: null,
      message: `Gagal mencetak nota: ${reason}`,
    };
  } finally {
    if (!hiddenWin.isDestroyed()) {
      hiddenWin.destroy();
    }
  }
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1200,
    minHeight: 760,
    title: 'POS Toko Bangunan Happy Jaya',
    backgroundColor: '#F1F5F9',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  const isDev = !app.isPackaged;

  if (isDev) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ==========================================
// IPC HANDLERS — PRINTER THERMAL 58MM / 80MM
// ==========================================

ipcMain.handle('printer:list', async () => getDetectedPrinters());

ipcMain.handle('printer:get-settings', () => loadPrinterSettings());

ipcMain.handle('printer:save-settings', (_event, partial: unknown) =>
  savePrinterSettings(partial)
);

ipcMain.handle(
  'printer:print-receipt',
  async (_event, payload: ReceiptPayload, options?: PrintReceiptOptions) =>
    executeThermalPrint(payload, options)
);

ipcMain.handle(
  'printer:preview-receipt',
  async (_event, payload: ReceiptPayload, paperWidth?: PaperWidth) =>
    executeThermalPrint(payload, { paperWidth, forcePreview: true })
);

ipcMain.handle('printer:test-print', async (_event, paperWidth?: PaperWidth) =>
  executeThermalPrint(buildSampleReceiptPayload(), { paperWidth })
);

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
