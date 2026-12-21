export type PaperSize = 'a4' | 'a5';

export const DEFAULT_PRINT_PAPER_SIZE: PaperSize = 'a4';
export const DEFAULT_SHARE_PAPER_SIZE: PaperSize = 'a4';

export function normalizePaperSize(value: unknown, fallback: PaperSize = 'a4'): PaperSize {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'a5') return 'a5';
    if (lower === 'a4') return 'a4';
  }
  return fallback;
}

const PRINT_STYLE_ID = 'dynamic-print-page-size';

/**
 * Updates the active CSS @page size right before calling window.print()
 * so A5 printers get true 148mm x 210mm portrait layout instead of shrunk A4.
 */
export function applyPrintPageSize(size: PaperSize): void {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = PRINT_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  const pageRule =
    size === 'a5'
      ? `@media print { @page { size: A5 portrait; margin: 5mm; } }`
      : `@media print { @page { size: A4 portrait; margin: 8mm; } }`;
  styleEl.textContent = pageRule;
}

/**
 * Triggers window.print() with the requested paper size applied cleanly.
 */
export function printWithPaperSize(size: PaperSize): void {
  applyPrintPageSize(size);
  window.print();
}
