import { jsPDF } from 'jspdf';
import { PaperSize } from './paperSize';

export type TextAlign = 'left' | 'center' | 'right';
export type RGB = [number, number, number];

export interface DrawTextOptions {
  fontSizePt?: number;
  bold?: boolean;
  italic?: boolean;
  color?: RGB;
  align?: TextAlign;
  maxWidthMm?: number;
}

export interface TableColumnDef {
  widthMm: number;
  align?: TextAlign;
  bold?: boolean;
  textColor?: RGB;
}

export interface DrawTableOptions {
  startY: number;
  marginMm: number;
  headers: string[];
  rows: string[][];
  columns: TableColumnDef[];
  headerFill?: RGB;
  headerTextColor?: RGB;
  borderColor?: RGB;
  borderWidthMm?: number;
  altRowFill?: RGB;
  fontSizePt?: number;
  headerFontSizePt?: number;
  cellPadXMm?: number;
  cellPadYMm?: number;
  lineHeightFactor?: number;
  highlightLastRowFill?: RGB;
  lastRowAlignOverrides?: Partial<Record<number, TextAlign>>;
  lastRowTextColorOverrides?: Partial<Record<number, RGB>>;
  lastRowBold?: boolean;
}

const FONT_FAMILY =
  "'Noto Sans Gujarati', 'Shruti', 'Nirmala UI', 'Kohinoor Gujarati', 'Gujarati Sangam MN', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";

function rgbCss(rgb: RGB): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

// Convert PDF typographic points to millimeters (1 pt = 0.352778 mm)
const PT_TO_MM = 0.352777778;

/**
 * Pure client-side HTML5 Canvas -> multi-page jsPDF builder.
 * Uses the browser's native Unicode text shaper (HarfBuzz/CoreText/DirectWrite)
 * so Gujarati script, conjuncts, ₹ symbol, and Gujarati digits (૦-૯) render
 * crisply with zero external APIs or fonts.
 */
export class CanvasPdfBuilder {
  public readonly paperSize: PaperSize;
  public readonly pageWidthMm: number;
  public readonly pageHeightMm: number;
  private readonly pxPerMm: number;
  private readonly pages: HTMLCanvasElement[] = [];
  private ctx!: CanvasRenderingContext2D;

  constructor(paperSize: PaperSize, pxPerMm = 7.5) {
    this.paperSize = paperSize;
    this.pageWidthMm = paperSize === 'a5' ? 148 : 210;
    this.pageHeightMm = paperSize === 'a5' ? 210 : 297;
    this.pxPerMm = pxPerMm;
    this.addPage();
  }

  public addPage(): void {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(this.pageWidthMm * this.pxPerMm);
    canvas.height = Math.round(this.pageHeightMm * this.pxPerMm);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize canvas context for PDF rendering.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textBaseline = 'alphabetic';
    this.pages.push(canvas);
    this.ctx = ctx;
  }

  private setFont(fontSizePt: number, bold = false, italic = false): void {
    const fontPx = fontSizePt * PT_TO_MM * this.pxPerMm;
    const style = italic ? 'italic ' : '';
    const weight = bold ? '700 ' : '400 ';
    this.ctx.font = `${style}${weight}${fontPx.toFixed(2)}px ${FONT_FAMILY}`;
  }

  public fillRect(xMm: number, yMm: number, wMm: number, hMm: number, color: RGB): void {
    this.ctx.fillStyle = rgbCss(color);
    this.ctx.fillRect(
      xMm * this.pxPerMm,
      yMm * this.pxPerMm,
      wMm * this.pxPerMm,
      hMm * this.pxPerMm
    );
  }

  public strokeRect(
    xMm: number,
    yMm: number,
    wMm: number,
    hMm: number,
    color: RGB,
    lineWidthMm = 0.3
  ): void {
    this.ctx.strokeStyle = rgbCss(color);
    this.ctx.lineWidth = Math.max(0.75, lineWidthMm * this.pxPerMm);
    this.ctx.strokeRect(
      xMm * this.pxPerMm,
      yMm * this.pxPerMm,
      wMm * this.pxPerMm,
      hMm * this.pxPerMm
    );
  }

  public fillAndStrokeRect(
    xMm: number,
    yMm: number,
    wMm: number,
    hMm: number,
    fill: RGB,
    stroke: RGB,
    lineWidthMm = 0.3
  ): void {
    this.fillRect(xMm, yMm, wMm, hMm, fill);
    this.strokeRect(xMm, yMm, wMm, hMm, stroke, lineWidthMm);
  }

  public line(
    x1Mm: number,
    y1Mm: number,
    x2Mm: number,
    y2Mm: number,
    color: RGB,
    lineWidthMm = 0.3
  ): void {
    this.ctx.beginPath();
    this.ctx.strokeStyle = rgbCss(color);
    this.ctx.lineWidth = Math.max(0.75, lineWidthMm * this.pxPerMm);
    this.ctx.moveTo(x1Mm * this.pxPerMm, y1Mm * this.pxPerMm);
    this.ctx.lineTo(x2Mm * this.pxPerMm, y2Mm * this.pxPerMm);
    this.ctx.stroke();
  }

  public measureTextWidthMm(text: string, fontSizePt: number, bold = false): number {
    this.setFont(fontSizePt, bold);
    return this.ctx.measureText(text).width / this.pxPerMm;
  }

  /**
   * Word-wraps text (also breaks overly long single tokens cleanly) to fit maxWidthMm.
   */
  public wrapText(text: string, maxWidthMm: number, fontSizePt: number, bold = false): string[] {
    if (!text) return [''];
    this.setFont(fontSizePt, bold);
    const maxPx = Math.max(8, maxWidthMm * this.pxPerMm);
    const result: string[] = [];

    const paragraphs = String(text).split(/\r?\n/);
    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        result.push('');
        continue;
      }
      const words = trimmed.split(/\s+/);
      let current = '';

      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (this.ctx.measureText(candidate).width <= maxPx) {
          current = candidate;
        } else {
          if (current) {
            result.push(current);
          }
          // Handle a single token wider than the box
          if (this.ctx.measureText(word).width > maxPx) {
            let chunk = '';
            for (const ch of Array.from(word)) {
              const test = chunk + ch;
              if (this.ctx.measureText(test).width > maxPx && chunk) {
                result.push(chunk);
                chunk = ch;
              } else {
                chunk = test;
              }
            }
            current = chunk;
          } else {
            current = word;
          }
        }
      }
      if (current) result.push(current);
    }

    return result.length > 0 ? result : [''];
  }

  public drawText(text: string | string[], xMm: number, yMm: number, opts: DrawTextOptions = {}): void {
    const fontSizePt = opts.fontSizePt ?? 8.5;
    const bold = opts.bold ?? false;
    const italic = opts.italic ?? false;
    const color = opts.color ?? [15, 23, 42];
    const align = opts.align ?? 'left';

    this.setFont(fontSizePt, bold, italic);
    this.ctx.fillStyle = rgbCss(color);
    this.ctx.textAlign = align;

    const lines = Array.isArray(text) ? text : [text];
    const lineHeightMm = fontSizePt * PT_TO_MM * 1.38;
    const maxPx = opts.maxWidthMm ? opts.maxWidthMm * this.pxPerMm : undefined;

    for (let i = 0; i < lines.length; i++) {
      const yPos = (yMm + i * lineHeightMm) * this.pxPerMm;
      if (maxPx !== undefined) {
        this.ctx.fillText(lines[i], xMm * this.pxPerMm, yPos, maxPx);
      } else {
        this.ctx.fillText(lines[i], xMm * this.pxPerMm, yPos);
      }
    }
  }

  public lineHeightMm(fontSizePt: number, factor = 1.38): number {
    return fontSizePt * PT_TO_MM * factor;
  }

  /**
   * Draws a bordered multi-page table with automatic header repetition on page breaks.
   * Returns the Y coordinate (in mm) immediately after the bottom border of the table.
   */
  public drawTable(opts: DrawTableOptions): number {
    const {
      marginMm,
      headers,
      rows,
      columns,
      headerFill = [30, 58, 95],
      headerTextColor = [255, 255, 255],
      borderColor = [148, 163, 184],
      borderWidthMm = 0.25,
      altRowFill = [248, 250, 252],
      fontSizePt = 8,
      headerFontSizePt = 8,
      cellPadXMm = 2,
      cellPadYMm = 1.8,
      lineHeightFactor = 1.36,
      highlightLastRowFill,
      lastRowAlignOverrides,
      lastRowTextColorOverrides,
      lastRowBold = true,
    } = opts;

    const totalWidthMm = columns.reduce((s, c) => s + c.widthMm, 0);
    const headerLh = this.lineHeightMm(headerFontSizePt, 1.3);
    const bodyLh = this.lineHeightMm(fontSizePt, lineHeightFactor);
    const headerWrapped = headers.map((h, i) =>
      this.wrapText(h, Math.max(4, columns[i].widthMm - cellPadXMm * 2), headerFontSizePt, true)
    );
    const maxHeaderLines = Math.max(1, ...headerWrapped.map((l) => l.length));
    const headerH = maxHeaderLines * headerLh + cellPadYMm * 2;

    const renderHeader = (y: number): number => {
      this.fillRect(marginMm, y, totalWidthMm, headerH, headerFill);
      let cx = marginMm;
      for (let c = 0; c < columns.length; c++) {
        const col = columns[c];
        const lines = headerWrapped[c];
        const textBlockH = lines.length * headerLh;
        const startBaselineY = y + (headerH - textBlockH) / 2 + headerFontSizePt * PT_TO_MM * 0.88;
        const align: TextAlign = 'center';
        const tx = cx + col.widthMm / 2;

        this.setFont(headerFontSizePt, true);
        this.ctx.fillStyle = rgbCss(headerTextColor);
        this.ctx.textAlign = align;
        lines.forEach((ln, li) => {
          this.ctx.fillText(ln, tx * this.pxPerMm, (startBaselineY + li * headerLh) * this.pxPerMm);
        });

        this.strokeRect(cx, y, col.widthMm, headerH, borderColor, borderWidthMm);
        cx += col.widthMm;
      }
      return y + headerH;
    };

    let y = opts.startY;
    if (y + headerH + 8 > this.pageHeightMm - marginMm) {
      this.addPage();
      y = marginMm + 2;
    }

    y = renderHeader(y);

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const isLast = r === rows.length - 1 && Boolean(highlightLastRowFill);
      const cellWrapped = row.map((cell, c) => {
        const col = columns[c];
        const bold = isLast ? lastRowBold : Boolean(col.bold);
        return this.wrapText(
          cell,
          Math.max(4, col.widthMm - cellPadXMm * 2),
          fontSizePt,
          bold
        );
      });
      const maxLines = Math.max(1, ...cellWrapped.map((l) => l.length));
      const rowH = maxLines * bodyLh + cellPadYMm * 2;

      if (y + rowH > this.pageHeightMm - marginMm) {
        this.addPage();
        y = marginMm + 2;
        y = renderHeader(y);
      }

      const rowFill: RGB | undefined = isLast
        ? highlightLastRowFill
        : r % 2 === 1
        ? altRowFill
        : undefined;
      if (rowFill) {
        this.fillRect(marginMm, y, totalWidthMm, rowH, rowFill);
      }

      let cx = marginMm;
      for (let c = 0; c < columns.length; c++) {
        const col = columns[c];
        const lines = cellWrapped[c];
        const bold = isLast ? lastRowBold : Boolean(col.bold);
        const align: TextAlign =
          (isLast && lastRowAlignOverrides?.[c]) || col.align || 'left';
        const textColor: RGB =
          (isLast && lastRowTextColorOverrides?.[c]) ||
          col.textColor ||
          [15, 23, 42];

        const textBlockH = lines.length * bodyLh;
        const startBaselineY = y + (rowH - textBlockH) / 2 + fontSizePt * PT_TO_MM * 0.88;
        const tx =
          align === 'center'
            ? cx + col.widthMm / 2
            : align === 'right'
            ? cx + col.widthMm - cellPadXMm
            : cx + cellPadXMm;

        this.setFont(fontSizePt, bold);
        this.ctx.fillStyle = rgbCss(textColor);
        this.ctx.textAlign = align;
        lines.forEach((ln, li) => {
          this.ctx.fillText(ln, tx * this.pxPerMm, (startBaselineY + li * bodyLh) * this.pxPerMm);
        });

        this.strokeRect(cx, y, col.widthMm, rowH, borderColor, borderWidthMm);
        cx += col.widthMm;
      }

      y += rowH;
    }

    return y;
  }

  public finalize(fileName: string): {
    pdf: jsPDF;
    file: File;
    blob: Blob;
    fileName: string;
    paperSize: PaperSize;
  } {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: this.paperSize,
      compress: true,
    });

    this.pages.forEach((canvas, idx) => {
      if (idx > 0) pdf.addPage(this.paperSize, 'portrait');
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      pdf.addImage(dataUrl, 'JPEG', 0, 0, this.pageWidthMm, this.pageHeightMm, undefined, 'FAST');
    });

    const blob = pdf.output('blob');
    const file = new File([blob], fileName, { type: 'application/pdf' });
    return { pdf, file, blob, fileName, paperSize: this.paperSize };
  }
}
