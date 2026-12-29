import {
  buildReceiptLines,
  PAPER_SPECS,
  type PaperWidth,
  type ReceiptLine,
  type ReceiptPayload,
  type StoreProfile,
} from '../shared/receipt-lines';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderLine(line: ReceiptLine, charsPerLine: number): string {
  if (line.kind === 'divider') {
    return `<div class="ln">${line.char.repeat(charsPerLine)}</div>`;
  }
  if (line.kind === 'feed') {
    return '<div class="ln">&nbsp;</div>'.repeat(Math.min(line.lines, 2));
  }
  const classes = ['ln', `a-${line.align}`];
  if (line.bold) classes.push('b');
  if (line.large) classes.push('lg');
  else if (line.tall) classes.push('tall');
  return `<div class="${classes.join(' ')}">${escapeHtml(line.text) || '&nbsp;'}</div>`;
}

/**
 * HTML nota thermal untuk dicetak via OS printer spooler (lebar kertas 58mm / 80mm).
 * Ukuran font dihitung agar tepat `charsPerLine` karakter monospace per baris.
 */
export function buildReceiptHtml(
  payload: ReceiptPayload,
  paperWidth: PaperWidth,
  store: StoreProfile
): string {
  const spec = PAPER_SPECS[paperWidth];
  const lines = buildReceiptLines(payload, paperWidth, store);
  // Lebar 1 karakter monospace ~0.6em → font-size = lebar cetak / (jumlah karakter * 0.6)
  const fontSizeMm = (spec.printableWidthMm / (spec.charsPerLine * 0.6)).toFixed(3);
  const sideMarginMm = ((paperWidth - spec.printableWidthMm) / 2).toFixed(1);

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Nota ${escapeHtml(payload.no_nota)}</title>
<style>
  @page { size: ${paperWidth}mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  .paper {
    width: ${paperWidth}mm;
    padding: 3mm ${sideMarginMm}mm 2mm;
    font-family: 'Consolas', 'Lucida Console', 'Courier New', monospace;
    font-size: ${fontSizeMm}mm;
    line-height: 1.35;
  }
  .ln { white-space: pre; overflow: hidden; width: ${spec.printableWidthMm}mm; }
  .a-left { text-align: left; }
  .a-center { text-align: center; }
  .a-right { text-align: right; }
  .b { font-weight: 700; }
  .tall { transform: scaleY(1.8); transform-origin: center; margin: 0.45em 0; }
  .lg { font-size: 2em; line-height: 1.2; }
</style>
</head>
<body>
  <div class="paper">${lines.map((l) => renderLine(l, spec.charsPerLine)).join('')}</div>
</body>
</html>`;
}

/**
 * Halaman pratinjau / simulasi (dipakai saat printer belum terhubung di masa pengembangan).
 */
export function buildPreviewPageHtml(
  payload: ReceiptPayload,
  paperWidth: PaperWidth,
  store: StoreProfile,
  notice: string
): string {
  const receipt = buildReceiptHtml(payload, paperWidth, store);
  const bodyMatch = receipt.match(/<body>([\s\S]*)<\/body>/);
  const styleMatch = receipt.match(/<style>([\s\S]*?)<\/style>/);
  const paperHtml = bodyMatch ? bodyMatch[1] : '';
  const paperCss = styleMatch ? styleMatch[1].replace(/@page[^}]*}/, '') : '';

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Pratinjau Nota ${escapeHtml(payload.no_nota)} (${paperWidth}mm)</title>
<style>
  ${paperCss}
  html, body { background: #F1F5F9; }
  body { font-family: 'Segoe UI', Arial, sans-serif; padding: 20px; color: #0F172A; }
  .notice {
    max-width: 420px; margin: 0 auto 16px; padding: 12px 14px;
    background: #FEF3C7; border: 1.5px solid #B45309; border-radius: 8px;
    font-size: 16px; font-weight: 600; color: #92400E;
  }
  .sheet { width: max-content; margin: 0 auto; border: 1.5px solid #CBD5E1; background: #fff; }
</style>
</head>
<body>
  <div class="notice">${escapeHtml(notice)}</div>
  <div class="sheet">${paperHtml}</div>
</body>
</html>`;
}
