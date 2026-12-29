import React, { useState } from 'react';
import {
  buildReceiptLines,
  DEFAULT_STORE_PROFILE,
  PAPER_SPECS,
  type PaperWidth,
  type ReceiptLine,
} from '../../shared/receipt-lines';
import type { ThermalReceiptPayload } from '../types';
import { getPreferredPaperWidth, setPreferredPaperWidth } from '../services/printer';
import { ModalShell } from './ui/ModalShell';
import { Button } from './ui/Button';

export interface ReceiptPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: ThermalReceiptPayload | null;
  noticeMessage?: string | null;
  onPrintAgain?: (paperWidth: PaperWidth) => void | Promise<void>;
  isPrinting?: boolean;
}

function renderReceiptLine(line: ReceiptLine, idx: number, charsPerLine: number): React.ReactNode {
  if (line.kind === 'divider') {
    return (
      <div key={idx} className="whitespace-pre">
        {line.char.repeat(charsPerLine)}
      </div>
    );
  }

  if (line.kind === 'feed') {
    return (
      <div key={idx} style={{ height: `${Math.min(line.lines, 2) * 10}px` }} />
    );
  }

  const alignClass =
    line.align === 'center'
      ? 'text-center'
      : line.align === 'right'
        ? 'text-right'
        : 'text-left';

  return (
    <div
      key={idx}
      className={[
        'whitespace-pre leading-[1.38]',
        alignClass,
        line.bold ? 'font-bold' : 'font-normal',
        line.large ? 'text-[17px] tracking-wide py-0.5' : line.tall ? 'text-[15px] py-0.5' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {line.text || '\u00A0'}
    </div>
  );
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  isOpen,
  onClose,
  payload,
  noticeMessage,
  onPrintAgain,
  isPrinting = false,
}) => {
  const [paperWidth, setPaperWidth] = useState<PaperWidth>(() => getPreferredPaperWidth());

  if (!isOpen || !payload) return null;

  const spec = PAPER_SPECS[paperWidth];
  const lines = buildReceiptLines(payload, paperWidth, DEFAULT_STORE_PROFILE);

  const handleSelectWidth = (w: PaperWidth) => {
    setPaperWidth(w);
    setPreferredPaperWidth(w);
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={`Pratinjau Nota Thermal (${paperWidth}mm)`}
      subtitle={`Simulasi hasil cetak struk ${payload.no_nota}`}
      maxWidthClass="max-w-[560px]"
    >
      <div className="space-y-4">
        {noticeMessage && (
          <div className="bg-warning-soft border-1.5 border-warning rounded-[8px] px-4 py-3 text-[16px] font-semibold text-amber-900">
            {noticeMessage}
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="text-[16px] font-semibold text-ink">Ukuran kertas thermal:</span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={paperWidth === 58 ? 'primary' : 'outline'}
              onClick={() => handleSelectWidth(58)}
            >
              Kertas 58mm
            </Button>
            <Button
              type="button"
              variant={paperWidth === 80 ? 'primary' : 'outline'}
              onClick={() => handleSelectWidth(80)}
            >
              Kertas 80mm
            </Button>
          </div>
        </div>

        <div className="bg-canvas border-1.5 border-line rounded-[8px] p-4 max-h-[420px] overflow-y-auto flex justify-center">
          <div
            className="bg-white text-black border-1.5 border-slate-300 px-4 py-4 font-mono text-[13px] select-text"
            style={{
              width: paperWidth === 58 ? '280px' : '380px',
            }}
          >
            {lines.map((line, idx) => renderReceiptLine(line, idx, spec.charsPerLine))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          {onPrintAgain && (
            <Button
              type="button"
              variant="outline-primary"
              onClick={() => void onPrintAgain(paperWidth)}
              isLoading={isPrinting}
              loadingText="Mencetak..."
            >
              Kirim ke Printer ({paperWidth}mm)
            </Button>
          )}
          <Button type="button" variant="primary" onClick={onClose}>
            Tutup Pratinjau
          </Button>
        </div>
      </div>
    </ModalShell>
  );
};
