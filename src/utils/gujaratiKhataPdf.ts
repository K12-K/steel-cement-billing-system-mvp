import { jsPDF } from 'jspdf';
import { Bill, Khata } from '../types';
import { PaperSize } from './paperSize';
import { CanvasPdfBuilder, RGB } from './canvasPdf';
import { formatPdfDigits, formatPdfMoney, formatPdfNumber } from './gujaratiDigits';
import { translations } from '../i18n/translations';

const NAVY: RGB = [30, 58, 95];
const SLATE_HEAD: RGB = [51, 65, 85];
const BORDER: RGB = [148, 163, 184];
const SLATE_DARK: RGB = [15, 23, 42];
const SLATE_MID: RGB = [51, 65, 85];
const SLATE_MUTED: RGB = [100, 116, 139];
const EMERALD: RGB = [6, 95, 70];
const AMBER: RGB = [180, 83, 9];
const ROSE: RGB = [185, 28, 28];
const LIGHT_BLUE: RGB = [224, 238, 251];
const LIGHT_SLATE: RGB = [248, 250, 252];

function guPayMode(mode: string): string {
  const map: Record<string, string> = {
    Cash: translations.gu['mode.Cash'],
    UPI: translations.gu['mode.UPI'],
    'Bank Transfer': translations.gu['mode.Bank Transfer/NEFT'],
    'Bank Transfer/NEFT': translations.gu['mode.Bank Transfer/NEFT'],
    Cheque: translations.gu['mode.Cheque'],
    Khata: translations.gu['mode.Khata'],
    Other: 'અન્ય',
  };
  return map[mode] || mode;
}

function guTxType(type: string): string {
  const map: Record<string, string> = {
    opening_advance: translations.gu['khataTx.opening_advance'],
    additional_advance: translations.gu['khataTx.additional_advance'],
    bill_usage: translations.gu['khataTx.bill_usage'],
    bill_reversal: translations.gu['khataTx.bill_reversal'],
    adjustment: translations.gu['khataTx.adjustment'],
    write_off: translations.gu['khataTx.write_off'],
    carry_forward: translations.gu['khataTx.carry_forward'],
  };
  return map[type] || type;
}

function guCloseAction(action?: string | null): string {
  if (!action) return translations.gu['common.closed'];
  const map: Record<string, string> = {
    written_off: translations.gu['closeAction.written_off'],
    settled_zero: translations.gu['closeAction.settled_zero'],
    carried_forward: translations.gu['closeAction.carried_forward'],
  };
  return map[action] || action;
}

export interface GujaratiKhataPdfOptions {
  billsOverride?: Bill[];
  fromDate?: string;
  toDate?: string;
  paperSize: PaperSize;
}

/**
 * Generates an A4 or A5 Gujarati Khata Hisab Statement PDF with full Unicode Gujarati script
 * and Gujarati numerals (૦-૯) for all structured numeric values, amounts, dates, bill/khata/
 * account/phone numbers, serial numbers, quantities, rates, and counts.
 * User-entered text fields are preserved verbatim.
 */
export function generateGujaratiKhataStatementPdf(
  khata: Khata,
  options: GujaratiKhataPdfOptions
): { pdf: jsPDF; file: File; blob: Blob; fileName: string; paperSize: PaperSize } {
  const settings = khata.settings;
  const customer = khata.customer;
  const paperSize = options.paperSize;
  const isA5 = paperSize === 'a5';

  const sanitizedNum = khata.khata_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedName = khata.customer_name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
  const fileName = isA5
    ? `Khata_${sanitizedNum}_${sanitizedName}_GU_A5.pdf`
    : `Khata_${sanitizedNum}_${sanitizedName}_GU.pdf`;

  const doc = new CanvasPdfBuilder(paperSize, 7.5);
  const pageWidth = doc.pageWidthMm;
  const pageHeight = doc.pageHeightMm;
  const margin = isA5 ? 7 : 12;
  const contentWidth = pageWidth - margin * 2;
  const padX = isA5 ? 2.2 : 3;

  const fmtMoney = (amt: number) => formatPdfMoney(amt, 'gu', 2);
  const fmtNum = (n: number) => formatPdfNumber(n, 'gu');
  const fmtDigits = (v: string | number | null | undefined) => formatPdfDigits(v, 'gu');

  const companyName = settings?.company_name?.trim() || 'Bhawani Steel & Cement Traders';
  let y = isA5 ? 7 : 12;

  // --- 1. NAVY BLUE FIRM BANNER ---
  const firmAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const firmAddressFull =
    firmAddress + (settings?.pincode ? ` - ${fmtDigits(settings.pincode)}` : '');
  const firmSubline = [
    firmAddressFull,
    settings?.phone ? `ફોન: ${fmtDigits(settings.phone)}` : '',
  ]
    .filter(Boolean)
    .join('  •  ');

  const subFont = isA5 ? 6.4 : 7.5;
  const subLines = firmSubline ? doc.wrapText(firmSubline, contentWidth - 6, subFont, false) : [];
  const titleFont = isA5 ? (companyName.length > 30 ? 11 : 12.5) : 15.2;
  const bannerH = isA5
    ? subLines.length
      ? Math.max(13.5, 9 + subLines.length * 3.2)
      : 10.5
    : subLines.length
    ? Math.max(17.5, 11.8 + subLines.length * 3.7)
    : 13.5;

  doc.fillRect(margin, y, contentWidth, bannerH, NAVY);
  doc.drawText(companyName, pageWidth / 2, y + (isA5 ? 6.2 : 8.2), {
    fontSizePt: titleFont,
    bold: true,
    color: [255, 255, 255],
    align: 'center',
    maxWidthMm: contentWidth - 6,
  });
  if (subLines.length > 0) {
    doc.drawText(subLines, pageWidth / 2, y + (isA5 ? 10.2 : 13.2), {
      fontSizePt: subFont,
      color: [226, 232, 240],
      align: 'center',
    });
  }
  y += bannerH + (isA5 ? 4 : 5.2);

  // --- 2. DOCUMENT TITLE ---
  doc.drawText('ખાતા હિસાબ / એકાઉન્ટ સ્ટેટમેન્ટ', pageWidth / 2, y, {
    fontSizePt: isA5 ? 9.5 : 11,
    bold: true,
    color: SLATE_DARK,
    align: 'center',
  });
  y += isA5 ? 4 : 4.8;

  const periodText = `ખાતા નં.: ${fmtDigits(khata.khata_number)}  •  ${fmtDigits(
    khata.start_date
  )} થી ${khata.end_date ? fmtDigits(khata.end_date) : 'હાલ સુધી (ચાલુ)'}  •  ${
    khata.status === 'active' ? 'ચાલુ' : 'બંધ'
  }`;
  const periodFont = isA5 ? 6.8 : 8;
  const periodLines = doc.wrapText(periodText, contentWidth, periodFont, true);
  doc.drawText(periodLines, pageWidth / 2, y, {
    fontSizePt: periodFont,
    bold: true,
    color: [71, 85, 105],
    align: 'center',
  });
  y += periodLines.length * doc.lineHeightMm(periodFont, 1.35) + 1;

  if (options.fromDate || options.toDate) {
    doc.drawText(
      `ફિલ્ટર કરેલ બિલ અવધિ: ${options.fromDate ? fmtDigits(options.fromDate) : 'શરૂઆત'} થી ${
        options.toDate ? fmtDigits(options.toDate) : 'હાલ સુધી'
      }`,
      pageWidth / 2,
      y,
      {
        fontSizePt: isA5 ? 6.6 : 7.5,
        color: AMBER,
        align: 'center',
      }
    );
    y += isA5 ? 3.5 : 4.2;
  }

  // --- 3. PARTY & FINANCIAL SUMMARY BOX ---
  const leftW = contentWidth * (isA5 ? 0.48 : 0.52);
  const custVillage = customer?.village?.trim() || '-';
  const infoFont = isA5 ? 6.9 : 8;
  const addrLines = doc.wrapText(`ગામ: ${custVillage}`, leftW - padX * 2, infoFont, false);

  const hasCarryFwd = khata.carried_forward_amount !== 0;
  const statCount = hasCarryFwd ? 5 : 4;
  const statStep = isA5 ? 4.2 : 4.9;
  const minRightH = (isA5 ? 9.5 : 11) + statCount * statStep + 2;
  const minLeftH = (isA5 ? 19.5 : 23) + addrLines.length * doc.lineHeightMm(infoFont, 1.35) + 2;
  const boxH = Math.max(isA5 ? 29 : 34, minLeftH, minRightH);

  doc.strokeRect(margin, y, contentWidth, boxH, BORDER, 0.3);
  doc.line(margin + leftW, y, margin + leftW, y + boxH, BORDER, 0.3);

  // Left: Customer Info
  doc.drawText('પાર્ટી / ગ્રાહકની વિગત', margin + padX, y + (isA5 ? 4.4 : 5.2), {
    fontSizePt: isA5 ? 7.2 : 8.4,
    bold: true,
    color: NAVY,
  });
  const accTag = khata.customer_account_number
    ? ` (ખાતા નં. #${fmtDigits(khata.customer_account_number)})`
    : '';
  doc.drawText(`${khata.customer_name}${accTag}`, margin + padX, y + (isA5 ? 9.2 : 10.8), {
    fontSizePt: isA5 ? 7.6 : 9,
    bold: true,
    color: SLATE_DARK,
    maxWidthMm: leftW - padX * 2,
  });
  doc.drawText(
    `ફોન: ${customer?.phone ? fmtDigits(customer.phone) : '-'}`,
    margin + padX,
    y + (isA5 ? 13.2 : 15.4),
    { fontSizePt: infoFont, color: SLATE_MID }
  );
  doc.drawText(
    `ખાતું: ${khata.title || 'મટિરિયલ ખાતું'}`,
    margin + padX,
    y + (isA5 ? 17.2 : 20),
    { fontSizePt: infoFont, color: SLATE_MID, maxWidthMm: leftW - padX * 2 }
  );
  doc.drawText(addrLines, margin + padX, y + (isA5 ? 21.2 : 24.6), {
    fontSizePt: infoFont,
    color: SLATE_MID,
  });

  // Right: Khata Financial Summary
  const rx = margin + leftW + padX;
  const rValX = margin + contentWidth - padX;
  doc.drawText('ખાતાનો નાણાકીય સારાંશ', rx, y + (isA5 ? 4.4 : 5.2), {
    fontSizePt: isA5 ? 7.2 : 8.4,
    bold: true,
    color: NAVY,
  });

  let ry = y + (isA5 ? 9 : 10.6);
  const drawStat = (label: string, val: string, color: RGB = SLATE_DARK, bold = false) => {
    doc.drawText(label, rx, ry, {
      fontSizePt: isA5 ? 6.6 : 7.8,
      bold,
      color: SLATE_MID,
      maxWidthMm: contentWidth - leftW - padX * 2 - 22,
    });
    doc.drawText(val, rValX, ry, {
      fontSizePt: isA5 ? 6.8 : 8,
      bold: true,
      color,
      align: 'right',
    });
    ry += statStep;
  };

  if (hasCarryFwd) {
    drawStat('આગળ ખેંચેલ બાકી:', fmtMoney(khata.carried_forward_amount), NAVY);
  }
  const totalDeposited = khata.initial_advance + khata.additional_advance;
  drawStat('જમા એડવાન્સ:', fmtMoney(totalDeposited), EMERALD);
  drawStat('કુલ ઉપલબ્ધ ક્રેડિટ:', fmtMoney(khata.total_advance), SLATE_DARK);
  drawStat('કુલ વપરાયેલ / બિલ:', fmtMoney(khata.used_amount), AMBER);

  const rem =
    khata.status === 'closed' &&
    khata.closing_balance !== null &&
    khata.closing_balance !== undefined
      ? khata.closing_balance
      : khata.remaining_amount;
  const remLabel =
    khata.status === 'closed'
      ? khata.close_action === 'carried_forward'
        ? 'આગળ ખેંચેલ:'
        : 'બંધ બેલેન્સ:'
      : rem < 0
      ? 'બાકી લેવાની રકમ:'
      : 'બાકી ખાતા બેલેન્સ:';
  drawStat(remLabel, fmtMoney(rem), rem >= 0 ? EMERALD : ROSE, true);

  y += boxH + (isA5 ? 4.5 : 5.5);

  // --- 4. BILLS UNDER THIS KHATA ---
  const sourceBills = (options.billsOverride ?? khata.bills ?? []).slice().sort((a, b) => {
    if (a.bill_date !== b.bill_date) return a.bill_date.localeCompare(b.bill_date);
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  doc.drawText(
    `આ ખાતાના બિલ (${fmtDigits(sourceBills.length)})`,
    margin,
    y,
    { fontSizePt: isA5 ? 7.8 : 9.2, bold: true, color: NAVY }
  );
  y += 2.2;

  if (sourceBills.length === 0) {
    doc.drawText('પસંદ કરેલ અવધિમાં આ ખાતા હેઠળ કોઈ બિલ નોંધાયેલ નથી.', margin, y + 4.5, {
      fontSizePt: isA5 ? 7 : 8,
      italic: true,
      color: SLATE_MUTED,
    });
    y += 9;
  } else {
    const billRows = sourceBills.map((b, idx) => {
      const itemsText = (b.items || [])
        .map(
          (it) =>
            `${fmtNum(it.quantity)} ${it.unit} ${it.variant_name_snapshot || it.product_name_snapshot}`
        )
        .join(', ');
      const laborNote = (b.labor_charges || 0) > 0 ? ' + મજૂરી' : '';
      const discNote = (b.discount_amount || 0) > 0 ? ' (-વટાવ)' : '';
      return [
        fmtDigits(idx + 1),
        fmtDigits(b.bill_number),
        fmtDigits(b.bill_date),
        (itemsText || b.items_summary || 'મટિરિયલ ડિસ્પેચ') + laborNote + discNote,
        fmtMoney(b.total_amount),
        b.khata_balance_after !== undefined ? fmtMoney(b.khata_balance_after) : '-',
      ];
    });

    const filteredTotal = sourceBills.reduce((s, b) => s + b.total_amount, 0);
    billRows.push([
      '',
      'કુલ',
      `${fmtDigits(sourceBills.length)} બિલ`,
      '',
      fmtMoney(filteredTotal),
      '',
    ]);

    const billColW = isA5
      ? [7, 22, 18, 41, 23, 23]
      : [10, 29, 22, 69, 28, 28];

    y = doc.drawTable({
      startY: y,
      marginMm: margin,
      headers: [
        translations.gu['inv.srNo'],
        'બિલ નં.',
        translations.gu['common.date'],
        translations.gu['khata.materialItemsCol'],
        translations.gu['khata.billAmountCol'],
        translations.gu['khata.khataBalAfterCol'],
      ],
      rows: billRows,
      columns: [
        { widthMm: billColW[0], align: 'center' },
        { widthMm: billColW[1], align: 'left', bold: true },
        { widthMm: billColW[2], align: 'center' },
        { widthMm: billColW[3], align: 'left' },
        { widthMm: billColW[4], align: 'right', bold: true },
        { widthMm: billColW[5], align: 'right' },
      ],
      headerFill: NAVY,
      fontSizePt: isA5 ? 6.5 : 7.6,
      headerFontSizePt: isA5 ? 6.5 : 7.8,
      cellPadXMm: isA5 ? 1.3 : 2,
      cellPadYMm: isA5 ? 1.4 : 2.1,
      highlightLastRowFill: LIGHT_BLUE,
    });

    y += isA5 ? 4.5 : 6;
  }

  // --- 5. PRE-DECIDED STOCK ALLOCATION TABLE ---
  if (khata.stock_items && khata.stock_items.length > 0) {
    if (y > pageHeight - (isA5 ? 36 : 44)) {
      doc.addPage();
      y = margin + 2;
    }

    doc.drawText(translations.gu['khata.preDecidedStock'], margin, y, {
      fontSizePt: isA5 ? 7.8 : 9.2,
      bold: true,
      color: NAVY,
    });
    y += 2.2;

    const stockRows = khata.stock_items.map((st, idx) => {
      const isOpen = st.allocated_quantity === null || st.allocated_quantity === undefined;
      const remQty = isOpen
        ? null
        : Math.round((st.allocated_quantity! - st.used_quantity) * 100) / 100;
      return [
        fmtDigits(idx + 1),
        `${st.product_name} (${st.variant_name})`,
        st.unit,
        fmtMoney(st.rate),
        isOpen ? 'ઓપન' : fmtNum(st.allocated_quantity!),
        fmtNum(st.used_quantity),
        remQty === null ? '-' : fmtNum(remQty),
      ];
    });

    const stockColW = isA5
      ? [7, 38, 15, 20, 18, 17, 19]
      : [10, 58, 20, 26, 24, 22, 26];

    y = doc.drawTable({
      startY: y,
      marginMm: margin,
      headers: [
        translations.gu['inv.srNo'],
        translations.gu['khata.productVariant'],
        'એકમ',
        'ભાવ',
        translations.gu['khata.allocated'],
        translations.gu['khata.used'],
        translations.gu['khata.left'],
      ],
      rows: stockRows,
      columns: [
        { widthMm: stockColW[0], align: 'center' },
        { widthMm: stockColW[1], align: 'left', bold: true },
        { widthMm: stockColW[2], align: 'center' },
        { widthMm: stockColW[3], align: 'right' },
        { widthMm: stockColW[4], align: 'right' },
        { widthMm: stockColW[5], align: 'right' },
        { widthMm: stockColW[6], align: 'right', bold: true },
      ],
      headerFill: SLATE_HEAD,
      fontSizePt: isA5 ? 6.4 : 7.6,
      headerFontSizePt: isA5 ? 6.4 : 7.8,
      cellPadXMm: isA5 ? 1.3 : 2,
      cellPadYMm: isA5 ? 1.4 : 2.1,
    });

    y += isA5 ? 4.5 : 6;
  }

  // --- 6. ADVANCE DEPOSITS & SETTLEMENT HISTORY ---
  const advanceTxs = (khata.transactions || []).filter(
    (t) => t.type !== 'bill_usage' && t.type !== 'bill_reversal'
  );
  if (advanceTxs.length > 0) {
    if (y > pageHeight - (isA5 ? 32 : 40)) {
      doc.addPage();
      y = margin + 2;
    }

    doc.drawText('એડવાન્સ જમા અને સેટલમેન્ટ ઇતિહાસ', margin, y, {
      fontSizePt: isA5 ? 7.8 : 9.2,
      bold: true,
      color: NAVY,
    });
    y += 2.2;

    const txRows = advanceTxs
      .slice()
      .reverse()
      .map((t) => [
        fmtDigits(t.date),
        guTxType(t.type),
        t.payment_mode ? guPayMode(t.payment_mode) : '-',
        t.notes || '-',
        fmtMoney(t.amount),
      ]);

    const txColW = isA5
      ? [18, 25, 18, 48, 25]
      : [23, 34, 24, 74, 31];

    y = doc.drawTable({
      startY: y,
      marginMm: margin,
      headers: [
        translations.gu['common.date'],
        'એન્ટ્રી પ્રકાર',
        'માધ્યમ',
        'વિગત / નોંધ',
        translations.gu['common.amount'],
      ],
      rows: txRows,
      columns: [
        { widthMm: txColW[0], align: 'center' },
        { widthMm: txColW[1], align: 'left', bold: true },
        { widthMm: txColW[2], align: 'center' },
        { widthMm: txColW[3], align: 'left' },
        { widthMm: txColW[4], align: 'right', bold: true },
      ],
      headerFill: SLATE_HEAD,
      fontSizePt: isA5 ? 6.4 : 7.6,
      headerFontSizePt: isA5 ? 6.4 : 7.8,
      cellPadXMm: isA5 ? 1.3 : 2,
      cellPadYMm: isA5 ? 1.4 : 2.1,
    });

    y += isA5 ? 4.5 : 6;
  }

  // --- 7. CLOSURE NOTE & FOOTER ---
  if (khata.status === 'closed') {
    if (y > pageHeight - 22) {
      doc.addPage();
      y = margin + 2;
    }
    const closureMsg = `ખાતું બંધ તારીખ: ${khata.end_date ? fmtDigits(khata.end_date) : '-'} (${guCloseAction(
      khata.close_action
    )})${khata.close_notes ? ` — ${khata.close_notes}` : ''}`;
    const closureFont = isA5 ? 6.8 : 8;
    const closureLines = doc.wrapText(closureMsg, contentWidth - padX * 2, closureFont, true);
    const closureH = Math.max(
      isA5 ? 9 : 12,
      closureLines.length * doc.lineHeightMm(closureFont, 1.35) + 4.5
    );
    doc.fillAndStrokeRect(margin, y, contentWidth, closureH, LIGHT_SLATE, BORDER, 0.3);
    doc.drawText(closureLines, margin + padX, y + (isA5 ? 4.8 : 6.4), {
      fontSizePt: closureFont,
      bold: true,
      color: SLATE_DARK,
    });
    y += closureH + 4;
  }

  doc.drawText(
    `${companyName} દ્વારા જનરેટ કરેલ`,
    pageWidth / 2,
    Math.min(y + 4, pageHeight - 7),
    {
      fontSizePt: isA5 ? 6.8 : 8,
      color: SLATE_MUTED,
      align: 'center',
      maxWidthMm: contentWidth,
    }
  );

  return doc.finalize(fileName);
}
