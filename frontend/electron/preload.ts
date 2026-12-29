import { contextBridge, ipcRenderer } from 'electron';
import type { PaperWidth, ReceiptPayload } from '../shared/receipt-lines';

export interface PreloadPrintOptions {
  paperWidth?: PaperWidth;
  forcePreview?: boolean;
}

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  printReceipt: (payload: ReceiptPayload, options?: PreloadPrintOptions) =>
    ipcRenderer.invoke('printer:print-receipt', payload, options),
  previewReceipt: (payload: ReceiptPayload, paperWidth?: PaperWidth) =>
    ipcRenderer.invoke('printer:preview-receipt', payload, paperWidth),
  testPrint: (paperWidth?: PaperWidth) =>
    ipcRenderer.invoke('printer:test-print', paperWidth),
  listPrinters: () => ipcRenderer.invoke('printer:list'),
  getPrinterSettings: () => ipcRenderer.invoke('printer:get-settings'),
  savePrinterSettings: (partial: unknown) =>
    ipcRenderer.invoke('printer:save-settings', partial),
});
