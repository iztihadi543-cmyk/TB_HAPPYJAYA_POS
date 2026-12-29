import {
  buildReceiptLines,
  PAPER_SPECS,
  toPrinterSafeText,
  type PaperWidth,
  type ReceiptPayload,
  type StoreProfile,
} from '../shared/receipt-lines';

/**
 * Generator byte perintah ESC/POS mentah untuk printer thermal 58mm / 80mm.
 * Dipakai pada mode "escpos-share" (printer USB yang di-share di Windows, mis. \\localhost\POS58).
 */
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export function buildEscPosBuffer(
  payload: ReceiptPayload,
  paperWidth: PaperWidth,
  store: StoreProfile
): Buffer {
  const spec = PAPER_SPECS[paperWidth];
  const lines = buildReceiptLines(payload, paperWidth, store);
  const bytes: number[] = [];

  const push = (...vals: number[]) => bytes.push(...vals);
  const pushText = (text: string) => {
    for (const ch of toPrinterSafeText(text)) bytes.push(ch.charCodeAt(0));
  };

  push(ESC, 0x40); // Inisialisasi printer
  push(ESC, 0x74, 0x00); // Codepage PC437 (ASCII dasar)

  for (const line of lines) {
    if (line.kind === 'divider') {
      push(ESC, 0x61, 0x00);
      pushText(line.char.repeat(spec.charsPerLine));
      push(LF);
      continue;
    }
    if (line.kind === 'feed') {
      push(ESC, 0x64, Math.max(1, Math.min(line.lines, 10)));
      continue;
    }

    const align = line.align === 'center' ? 0x01 : line.align === 'right' ? 0x02 : 0x00;
    const size = line.large ? 0x11 : line.tall ? 0x01 : 0x00;
    push(ESC, 0x61, align);
    push(ESC, 0x45, line.bold ? 0x01 : 0x00);
    push(GS, 0x21, size);
    pushText(line.text);
    push(LF);
    push(GS, 0x21, 0x00);
    push(ESC, 0x45, 0x00);
  }

  push(ESC, 0x61, 0x00);
  push(GS, 0x56, 0x42, 0x00); // Potong kertas (partial cut + feed)
  return Buffer.from(bytes);
}
