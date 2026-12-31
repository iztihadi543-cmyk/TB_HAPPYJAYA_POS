import { app, BrowserWindow, dialog, ipcMain, utilityProcess, type UtilityProcess } from 'electron';
import fs from 'fs';
import http from 'http';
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
let backendProcess: UtilityProcess | null = null;
let backendLogStream: fs.WriteStream | null = null;
let backendExitCode: number | null = null;
let isShuttingDownBackend = false;
let isQuittingApp = false;

const BACKEND_PORT = 5000;
const BACKEND_HOST = '127.0.0.1';
const UPLOAD_SUBFOLDERS = ['products', 'payments', 'po', 'deliveries'];

function resolveAppIconPath(): string | undefined {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'icon.ico'),
        path.join(process.resourcesPath, 'icon.png'),
        path.join(__dirname, '..', '..', 'dist', 'favicon.png'),
      ]
    : [
        path.join(__dirname, '..', '..', 'build', 'icon.ico'),
        path.join(__dirname, '..', '..', 'build', 'icon.png'),
        path.join(__dirname, '..', '..', 'public', 'favicon.png'),
      ];

  return candidates.find((candidate) => fs.existsSync(candidate));
}

const DEFAULT_ENV_TEMPLATE = [
  'DATABASE_URL="mysql://root:your_mysql_password@localhost:3306/happy_jaya_pos"',
  'PORT=5000',
  'JWT_SECRET="ganti_dengan_secret_lokal_tb_happy_jaya"',
  'JWT_EXPIRES_IN="7d"',
  '',
].join('\n');

interface PackagedPaths {
  userDataPath: string;
  uploadsDir: string;
  envFilePath: string;
  logFilePath: string;
}

type BackendHealthResult =
  | { status: 'ready' }
  | { status: 'db_disconnected' }
  | { status: 'exited'; code: number | null }
  | { status: 'timeout' };

function ensurePackagedDataFiles(): PackagedPaths {
  const userDataPath = app.getPath('userData');
  const uploadsDir = path.join(userDataPath, 'uploads');
  const envFilePath = path.join(userDataPath, '.env');
  const logFilePath = path.join(userDataPath, 'backend.log');

  fs.mkdirSync(userDataPath, { recursive: true });
  for (const sub of UPLOAD_SUBFOLDERS) {
    fs.mkdirSync(path.join(uploadsDir, sub), { recursive: true });
  }

  if (!fs.existsSync(envFilePath)) {
    const examplePath = path.join(process.resourcesPath, 'backend', '.env.example');
    if (fs.existsSync(examplePath)) {
      fs.copyFileSync(examplePath, envFilePath);
    } else {
      fs.writeFileSync(envFilePath, DEFAULT_ENV_TEMPLATE, 'utf8');
    }
  }

  return { userDataPath, uploadsDir, envFilePath, logFilePath };
}

function writeBackendLog(line: string): void {
  if (!backendLogStream) return;
  try {
    backendLogStream.write(line);
  } catch {
    // Abaikan error penulisan log saat proses menutup
  }
}

function closeBackendLogStream(): void {
  if (!backendLogStream) return;
  try {
    backendLogStream.end();
  } catch {
    // Abaikan
  }
  backendLogStream = null;
}

function startPackagedBackend(): PackagedPaths {
  const paths = ensurePackagedDataFiles();
  const backendDir = path.join(process.resourcesPath, 'backend');
  const backendEntry = path.join(backendDir, 'index.js');

  backendExitCode = null;
  backendLogStream = fs.createWriteStream(paths.logFilePath, { flags: 'a' });
  writeBackendLog(`\n===== [${new Date().toISOString()}] Memulai backend TB Happy Jaya POS =====\n`);
  writeBackendLog(`Entry: ${backendEntry}\nENV: ${paths.envFilePath}\nUPLOADS: ${paths.uploadsDir}\n`);

  const child = utilityProcess.fork(backendEntry, [], {
    cwd: backendDir,
    stdio: 'pipe',
    serviceName: 'TBHappyJayaBackend',
    env: {
      ...process.env,
      ENV_FILE_PATH: paths.envFilePath,
      UPLOADS_DIR: paths.uploadsDir,
      NODE_ENV: 'production',
      HOST: BACKEND_HOST,
      PORT: String(BACKEND_PORT),
    },
  });

  backendProcess = child;

  child.stdout?.on('data', (chunk: Buffer | string) => {
    writeBackendLog(chunk.toString());
  });
  child.stderr?.on('data', (chunk: Buffer | string) => {
    writeBackendLog(`[STDERR] ${chunk.toString()}`);
  });
  child.on('exit', (code) => {
    backendExitCode = code;
    writeBackendLog(`[${new Date().toISOString()}] Backend berhenti (code=${code}).\n`);
    if (backendProcess === child) {
      backendProcess = null;
    }
  });

  return paths;
}

function probeHealthOnce(): Promise<number | null> {
  return new Promise((resolve) => {
    const req = http.get(
      {
        host: BACKEND_HOST,
        port: BACKEND_PORT,
        path: '/api/health',
        timeout: 1500,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? null);
      }
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

async function waitForBackendHealth(timeoutMs = 15000): Promise<BackendHealthResult> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const statusCode = await probeHealthOnce();
    if (statusCode === 200) {
      return { status: 'ready' };
    }
    if (statusCode === 503 || statusCode === 500) {
      return { status: 'db_disconnected' };
    }
    if (!backendProcess) {
      return { status: 'exited', code: backendExitCode };
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }

  return { status: 'timeout' };
}

async function stopPackagedBackend(): Promise<void> {
  const child = backendProcess;
  if (!child) {
    closeBackendLogStream();
    return;
  }

  isShuttingDownBackend = true;
  writeBackendLog(`[${new Date().toISOString()}] Mengirim perintah shutdown ke backend...\n`);

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const forceKillTimer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Abaikan jika sudah mati
      }
      finish();
    }, 1200);

    child.once('exit', () => {
      clearTimeout(forceKillTimer);
      finish();
    });

    try {
      child.postMessage('shutdown');
    } catch {
      try {
        child.kill();
      } catch {
        // Abaikan
      }
      clearTimeout(forceKillTimer);
      finish();
    }
  });

  if (backendProcess === child) {
    backendProcess = null;
  }
  isShuttingDownBackend = false;
  closeBackendLogStream();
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
    icon: resolveAppIconPath(),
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
    icon: resolveAppIconPath(),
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

if (process.platform === 'win32') {
  app.setAppUserModelId('com.tbhappyjaya.pos');
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    if (app.isPackaged) {
      const paths = startPackagedBackend();
      const health = await waitForBackendHealth(15000);
      createMainWindow();

      if (health.status === 'db_disconnected') {
        void dialog.showMessageBox({
          type: 'warning',
          title: 'Database MySQL Belum Terhubung',
          message: 'Server lokal sudah berjalan, tetapi database MySQL 8 belum dapat diakses.',
          detail: [
            'Pastikan layanan MySQL 8 sedang menyala dan kredensial DATABASE_URL sudah sesuai.',
            '',
            `File konfigurasi (.env):`,
            paths.envFilePath,
            '',
            `Log server:`,
            paths.logFilePath,
          ].join('\n'),
          buttons: ['Mengerti'],
        });
      } else if (health.status === 'exited' || health.status === 'timeout') {
        void dialog.showMessageBox({
          type: 'error',
          title: 'Gagal Menjalankan Server Lokal',
          message:
            health.status === 'exited'
              ? `Server lokal berhenti saat startup (kode: ${health.code ?? 'tidak diketahui'}).`
              : 'Server lokal tidak merespons tepat waktu pada http://127.0.0.1:5000.',
          detail: [
            'Periksa log backend dan file konfigurasi berikut:',
            '',
            `File konfigurasi (.env):`,
            paths.envFilePath,
            '',
            `Log server:`,
            paths.logFilePath,
          ].join('\n'),
          buttons: ['Tutup'],
        });
      }
    } else {
      createMainWindow();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('before-quit', (event) => {
    if (backendProcess && !isShuttingDownBackend && !isQuittingApp) {
      event.preventDefault();
      isQuittingApp = true;
      void stopPackagedBackend().finally(() => {
        app.quit();
      });
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('will-quit', () => {
    if (backendProcess) {
      try {
        backendProcess.kill();
      } catch {
        // Abaikan
      }
      backendProcess = null;
    }
    closeBackendLogStream();
  });
}
