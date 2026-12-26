import { jsPDF } from 'jspdf';
import { Bill } from '../types';
import { PaperSize } from './paperSize';
import { CanvasPdfBuilder, RGB } from './canvasPdf';
import { formatPdfDigits, formatPdfMoney, formatPdfNumber } from './gujaratiDigits';
import { numberToIndianRupeesWords } from './numberToWords';
import { translations } from '../i18n/translations';

const NAVY: RGB = [30, 58, 95];
const BORDER: RGB = [148, 163, 184];
const SLATE_DARK: RGB = [15, 23, 42];
const SLATE_MID: RGB = [51, 65, 85];
const SLATE_MUTED: RGB = [100, 116, 139];
const EMERALD: RGB = [6, 95, 70];
const AMBER: RGB = [180, 83, 9];
const ROSE: RGB = [159, 18, 57];
const INDIGO: RGB = [55, 48, 163];
const LIGHT_BLUE: RGB = [224, 238, 251];
const LIGHT_SLATE: RGB = [248, 250, 252];

function guPayStatus(status: string): string {
  const map: Record<string, string> = {
    'Full Paid': translations.gu['status.Full Paid'],
    'Partial Paid': translations.gu['status.Partial Paid'],
    Pending: translations.gu['status.Pending'],
    Khata: translations.gu['status.Khata'],
  };
  return map[status] || status;
}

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

/**
 * Generates an A4 or A5 Gujarati Cash Memo PDF with full Unicode Gujarati script
 * and Gujarati numerals (૦-૯) for all structured numeric values, amounts, dates,
 * quantities, rates, bill/account/khata/phone numbers, and serial numbers.
 * User-entered text fields are preserved verbatim.
 */
export function generateGujaratiInvoicePdf(
  bill: Bill,
  paperSize: PaperSize
): { pdf: jsPDF; file: File; blob: Blob; fileName: string; paperSize: PaperSize } {
  const settings = bill.settings;
  const isA5 = paperSize === 'a5';
  const sanitizedBillNum = bill.bill_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = isA5
    ? `Bill_${sanitizedBillNum}_GU_A5.pdf`
    : `Bill_${sanitizedBillNum}_GU.pdf`;

  const doc = new CanvasPdfBuilder(paperSize, 7.5);
  const pageWidth = doc.pageWidthMm;
  const pageHeight = doc.pageHeightMm;
  const margin = isA5 ? 7 : 12;
  const contentWidth = pageWidth - margin * 2;
  const padX = isA5 ? 2.2 : 3;

  const fmtMoney = (amt: number) => formatPdfMoney(amt, 'gu', 2);
  const fmtNum = (n: number) => formatPdfNumber(n, 'gu');
  const fmtDigits = (v: string | number | null | undefined) => formatPdfDigits(v, 'gu');

  const showGstin = settings?.show_gstin_on_bills === true && Boolean(settings?.gstin?.trim());
  const showBank = settings?.show_bank_details_on_bills === true;
  const companyName = settings?.company_name?.trim() || 'Bhawani Steel & Cement Traders';
  const headerTitle = settings?.bill_header_title?.trim() || 'રોકડ મેમો / CASH MEMO';

  let y = isA5 ? 7 : 12;

  // --- 1. TOP NAVY BLUE BANNER ---
  const firmAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const firmAddressFull =
    firmAddress + (settings?.pincode ? ` - ${fmtDigits(settings.pincode)}` : '');
  const firmSubline = [
    firmAddressFull,
    settings?.phone ? `ફોન: ${fmtDigits(settings.phone)}` : '',
  ]
    .filter(Boolean)
    .join('  •  ');

  const subFont = isA5 ? 6.5 : 7.6;
  const subLines = firmSubline ? doc.wrapText(firmSubline, contentWidth - 6, subFont, false) : [];
  const titleFont = isA5 ? (companyName.length > 30 ? 11.2 : 12.8) : 15.8;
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

  // --- 2. DOCUMENT TITLE & OPTIONAL GSTIN ---
  doc.drawText(headerTitle, pageWidth / 2, y, {
    fontSizePt: isA5 ? 9.5 : 11,
    bold: true,
    color: SLATE_DARK,
    align: 'center',
    maxWidthMm: contentWidth,
  });
  y += isA5 ? 3.8 : 4.5;

  if (showGstin && settings?.gstin) {
    doc.drawText(`GSTIN: ${settings.gstin}`, pageWidth / 2, y, {
      fontSizePt: isA5 ? 7.2 : 8.4,
      bold: true,
      color: SLATE_MID,
      align: 'center',
    });
    y += isA5 ? 3.5 : 4.4;
  }
  y += isA5 ? 1 : 1.5;

  // --- 3. CUSTOMER & BILL DETAILS BORDERED GRID ---
  const labelFont = isA5 ? 7.2 : 8.4;
  const rowH = isA5 ? 6.8 : 7.8;
  const col1W = contentWidth * (isA5 ? 0.36 : 0.34);
  const col2W = contentWidth * (isA5 ? 0.39 : 0.42);
  const col3W = contentWidth - col1W - col2W;

  const villageText = bill.customer_village?.trim() || '-';
  const villageLabel = `${translations.gu['inv.village']} `;
  const villageLabelW = doc.measureTextWidthMm(villageLabel, labelFont, true);
  const villageLines = doc.wrapText(
    villageText,
    Math.max(20, contentWidth - padX * 2 - villageLabelW - 1),
    labelFont,
    false
  );
  const row3H = Math.max(rowH, villageLines.length * doc.lineHeightMm(labelFont, 1.35) + (isA5 ? 2.8 : 3.4));

  const extraParts: string[] = [];
  if (bill.reminder_date) {
    extraParts.push(
      `યાદગીરી: ${fmtDigits(bill.reminder_date)}${
        bill.reminder_time ? ` સમય ${fmtDigits(bill.reminder_time)}` : ''
      }${bill.reminder_note ? ` (${bill.reminder_note})` : ''}`
    );
  }
  if (bill.notes) {
    extraParts.push(`નોંધ: ${bill.notes}`);
  }
  const hasExtra = extraParts.length > 0;
  const extraFont = isA5 ? 6.6 : 7.5;
  const extraLines = hasExtra
    ? doc.wrapText(extraParts.join('  •  '), contentWidth - padX * 2, extraFont, false)
    : [];
  const row4H = hasExtra
    ? Math.max(isA5 ? 5.8 : 7, extraLines.length * doc.lineHeightMm(extraFont, 1.35) + 2.6)
    : 0;

  const infoH = rowH * 2 + row3H + row4H;
  doc.strokeRect(margin, y, contentWidth, infoH, BORDER, 0.3);
  doc.line(margin, y + rowH, margin + contentWidth, y + rowH, BORDER, 0.3);
  doc.line(margin + col1W, y, margin + col1W, y + rowH, BORDER, 0.3);
  doc.line(margin + col1W + col2W, y, margin + col1W + col2W, y + rowH, BORDER, 0.3);

  const textY = y + rowH / 2 + (isA5 ? 1 : 1.15);

  // Row 1 Col 1: Bill No.
  const billNoLabel = `${translations.gu['inv.billNo']} `;
  const billNoLabelW = doc.measureTextWidthMm(billNoLabel, labelFont, true);
  doc.drawText(billNoLabel, margin + padX, textY, { fontSizePt: labelFont, bold: true, color: SLATE_MID });
  doc.drawText(fmtDigits(bill.bill_number), margin + padX + billNoLabelW, textY, {
    fontSizePt: labelFont,
    bold: true,
    color: SLATE_DARK,
    maxWidthMm: col1W - padX * 2 - billNoLabelW,
  });

  // Row 1 Col 2: Date & optional A/C No.
  const dateLabel = `${translations.gu['inv.date']} `;
  const dateLabelW = doc.measureTextWidthMm(dateLabel, labelFont, true);
  doc.drawText(dateLabel, margin + col1W + padX, textY, {
    fontSizePt: labelFont,
    bold: true,
    color: SLATE_MID,
  });
  doc.drawText(fmtDigits(bill.bill_date), margin + col1W + padX + dateLabelW, textY, {
    fontSizePt: labelFont,
    bold: true,
    color: SLATE_DARK,
  });
  if (bill.customer_account_number) {
    doc.drawText(
      `#${fmtDigits(bill.customer_account_number)}`,
      margin + col1W + col2W - padX,
      textY,
      {
        fontSizePt: isA5 ? 6.6 : 7.6,
        bold: true,
        color: AMBER,
        align: 'right',
      }
    );
  }

  // Row 1 Col 3: Status
  const statusLabel =
    bill.payment_source === 'khata'
      ? `${guPayStatus('Khata')}${bill.khata_number ? ` (${fmtDigits(bill.khata_number)})` : ''}`
      : guPayStatus(bill.payment_status);
  const statusColor: RGB =
    bill.payment_source === 'khata'
      ? INDIGO
      : bill.payment_status === 'Full Paid'
      ? EMERALD
      : bill.payment_status === 'Partial Paid'
      ? AMBER
      : ROSE;
  doc.drawText(statusLabel, margin + col1W + col2W + col3W / 2, textY, {
    fontSizePt: isA5 ? 6.7 : 7.8,
    bold: true,
    color: statusColor,
    align: 'center',
    maxWidthMm: col3W - 2,
  });

  // Row 2: Customer Name & Phone
  const row2Y = y + rowH;
  const splitX = margin + contentWidth * 0.58;
  doc.line(margin, row2Y + rowH, margin + contentWidth, row2Y + rowH, BORDER, 0.3);
  doc.line(splitX, row2Y, splitX, row2Y + rowH, BORDER, 0.3);
  const row2TextY = row2Y + rowH / 2 + (isA5 ? 1 : 1.15);

  const custLabel = `${isA5 ? 'નામ:' : translations.gu['inv.customerName']} `;
  const custLabelW = doc.measureTextWidthMm(custLabel, labelFont, true);
  doc.drawText(custLabel, margin + padX, row2TextY, { fontSizePt: labelFont, bold: true, color: SLATE_MID });
  doc.drawText(bill.customer_name || '-', margin + padX + custLabelW, row2TextY, {
    fontSizePt: labelFont,
    bold: true,
    color: SLATE_DARK,
    maxWidthMm: splitX - margin - padX * 2 - custLabelW,
  });

  const phoneLabel = `${translations.gu['inv.phone']} `;
  const phoneLabelW = doc.measureTextWidthMm(phoneLabel, labelFont, true);
  doc.drawText(phoneLabel, splitX + padX, row2TextY, { fontSizePt: labelFont, bold: true, color: SLATE_MID });
  doc.drawText(bill.customer_phone ? fmtDigits(bill.customer_phone) : '-', splitX + padX + phoneLabelW, row2TextY, {
    fontSizePt: labelFont,
    color: SLATE_DARK,
    maxWidthMm: margin + contentWidth - splitX - padX * 2 - phoneLabelW,
  });

  // Row 3: Village
  const row3Y = row2Y + rowH;
  const row3TextY = row3Y + (isA5 ? 4.5 : 5.2);
  doc.drawText(villageLabel, margin + padX, row3TextY, {
    fontSizePt: labelFont,
    bold: true,
    color: SLATE_MID,
  });
  doc.drawText(villageLines, margin + padX + villageLabelW, row3TextY, {
    fontSizePt: labelFont,
    color: SLATE_DARK,
  });

  // Optional Row 4: Reminder / Note
  if (hasExtra) {
    const row4Y = row3Y + row3H;
    doc.fillRect(margin, row4Y, contentWidth, row4H, LIGHT_SLATE);
    doc.line(margin, row4Y, margin + contentWidth, row4Y, BORDER, 0.3);
    doc.drawText(extraLines, margin + padX, row4Y + (isA5 ? 4 : 4.7), {
      fontSizePt: extraFont,
      color: [71, 85, 105],
    });
  }

  y += infoH + (isA5 ? 3.5 : 5);

  // --- 4. ITEMS TABLE ---
  const materialRows = (bill.items || []).map((item, idx) => [
    fmtDigits(idx + 1),
    item.variant_name_snapshot
      ? `${item.product_name_snapshot} (${item.variant_name_snapshot})`
      : item.product_name_snapshot,
    `${fmtNum(item.quantity)} ${item.unit}`,
    fmtMoney(item.rate),
    fmtMoney(item.total),
  ]);

  const laborRows: string[][] = [];
  if (bill.labor_items && bill.labor_items.length > 0) {
    bill.labor_items.forEach((l, lIdx) => {
      laborRows.push([
        fmtDigits(materialRows.length + lIdx + 1),
        `${l.description || 'મજૂરી ચાર્જ'} [મજૂરી]`,
        fmtNum(l.quantity),
        fmtMoney(l.rate),
        fmtMoney(l.amount),
      ]);
    });
  } else if (bill.labor_charges && bill.labor_charges > 0) {
    laborRows.push([
      fmtDigits(materialRows.length + 1),
      'મજૂરી ચાર્જ',
      fmtNum(1),
      fmtMoney(bill.labor_charges),
      fmtMoney(bill.labor_charges),
    ]);
  }

  const colW = isA5
    ? [9, 51, 24, 24, 26]
    : [13, 80, 30, 31, 32];

  y = doc.drawTable({
    startY: y,
    marginMm: margin,
    headers: [
      translations.gu['inv.srNo'],
      translations.gu['inv.itemDesc'],
      translations.gu['inv.qty'],
      translations.gu['inv.rate'],
      translations.gu['inv.amount'],
    ],
    rows: [...materialRows, ...laborRows],
    columns: [
      { widthMm: colW[0], align: 'center', bold: true },
      { widthMm: colW[1], align: 'left', bold: true },
      { widthMm: colW[2], align: 'center', bold: true },
      { widthMm: colW[3], align: 'right' },
      { widthMm: colW[4], align: 'right', bold: true },
    ],
    headerFill: NAVY,
    fontSizePt: isA5 ? 7.4 : 8.4,
    headerFontSizePt: isA5 ? 7.2 : 8.2,
    cellPadXMm: isA5 ? 1.5 : 2.3,
    cellPadYMm: isA5 ? 1.7 : 2.4,
  });

  y += isA5 ? 3.5 : 5;

  // --- 5. AMOUNT IN WORDS & TOTALS SUMMARY BOX ---
  const hasLabor = (bill.labor_charges || 0) > 0;
  const totalSummaryRows = 3 + (hasLabor ? 1 : 0);
  const baseRowH = isA5 ? 6.5 : 7.4;
  const leftW = contentWidth * (isA5 ? 0.46 : 0.5);
  const rightW = contentWidth - leftW;
  const rightLabelW = rightW * (isA5 ? 0.52 : 0.55);
  const rightX = margin + leftW;

  const words = numberToIndianRupeesWords(bill.total_amount, 'gu');
  const wordsFont = isA5 ? 7 : 8.1;
  const wordsLines = doc.wrapText(words, leftW - padX * 2, wordsFont, true);
  const minLeftH = wordsLines.length * doc.lineHeightMm(wordsFont, 1.38) + (isA5 ? 14 : 15);
  const summaryH = Math.max(totalSummaryRows * baseRowH, minLeftH);
  const effRowH = summaryH / totalSummaryRows;

  const showPaymentTrail =
    bill.payment_status === 'Partial Paid' &&
    bill.payment_source !== 'khata' &&
    (bill.payments || []).length > 0;

  const footerBaseH = isA5 ? 24 : 28;
  const neededBottom = showPaymentTrail
    ? summaryH + (isA5 ? 12 : 16)
    : summaryH + footerBaseH + (showBank ? (isA5 ? 13 : 16) : 0) + (isA5 ? 10 : 14);

  if (y + neededBottom > pageHeight - margin) {
    doc.addPage();
    y = margin + 2;
  }

  doc.strokeRect(margin, y, contentWidth, summaryH, BORDER, 0.3);
  doc.line(rightX, y, rightX, y + summaryH, BORDER, 0.3);

  // Left: Amount in Words
  doc.drawText(translations.gu['inv.amountInWords'], margin + padX, y + (isA5 ? 4.3 : 5.2), {
    fontSizePt: isA5 ? 7.2 : 8.4,
    bold: true,
    color: SLATE_DARK,
  });
  doc.drawText(wordsLines, margin + padX, y + (isA5 ? 8 : 9.6), {
    fontSizePt: wordsFont,
    bold: true,
    color: SLATE_DARK,
  });

  if (bill.payment_source === 'khata') {
    const noteY = y + summaryH - (isA5 ? 2.1 : 2.6);
    doc.drawText(`ખાતું: ${fmtDigits(bill.khata_number || '')}`, margin + padX, noteY, {
      fontSizePt: isA5 ? 6.6 : 7.5,
      bold: true,
      color: INDIGO,
    });
    if (bill.khata_balance_after !== undefined) {
      doc.drawText(
        `બાકી: ${fmtMoney(bill.khata_balance_after)}`,
        rightX - padX,
        noteY,
        {
          fontSizePt: isA5 ? 6.6 : 7.5,
          bold: true,
          color: bill.khata_balance_after >= 0 ? EMERALD : ROSE,
          align: 'right',
        }
      );
    }
  } else if (bill.paid_amount > 0 || bill.pending_amount > 0) {
    if (isA5) {
      doc.drawText(`${translations.gu['inv.paidAmount']}: ${fmtMoney(bill.paid_amount)}`, margin + padX, y + summaryH - 5.4, {
        fontSizePt: 6.5,
        bold: true,
        color: EMERALD,
      });
      doc.drawText(
        `${translations.gu['inv.pendingBalance']}: ${fmtMoney(bill.pending_amount)}`,
        margin + padX,
        y + summaryH - 2,
        {
          fontSizePt: 6.5,
          bold: true,
          color: bill.pending_amount > 0 ? AMBER : SLATE_MUTED,
        }
      );
    } else {
      doc.drawText(`${translations.gu['inv.paidAmount']}: ${fmtMoney(bill.paid_amount)}`, margin + padX, y + summaryH - 2.6, {
        fontSizePt: 7.5,
        bold: true,
        color: EMERALD,
      });
      doc.drawText(
        `${translations.gu['inv.pendingBalance']}: ${fmtMoney(bill.pending_amount)}`,
        rightX - padX,
        y + summaryH - 2.6,
        {
          fontSizePt: 7.5,
          bold: true,
          color: bill.pending_amount > 0 ? AMBER : SLATE_MUTED,
          align: 'right',
        }
      );
    }
  }

  // Right: Totals Breakdown
  let rIdx = 0;
  const drawSummaryRow = (
    label: string,
    val: string,
    opts?: { fill?: RGB; labelColor?: RGB; valColor?: RGB }
  ) => {
    const ry = y + rIdx * effRowH;
    if (opts?.fill) {
      doc.fillRect(rightX, ry, rightW, effRowH, opts.fill);
    }
    if (rIdx > 0) {
      doc.line(rightX, ry, margin + contentWidth, ry, BORDER, 0.3);
    }
    doc.line(rightX + rightLabelW, ry, rightX + rightLabelW, ry + effRowH, BORDER, 0.3);
    const midY = ry + effRowH / 2 + (isA5 ? 1 : 1.15);

    doc.drawText(label, rightX + padX, midY, {
      fontSizePt: isA5 ? 7 : 8.3,
      bold: true,
      color: opts?.labelColor || SLATE_DARK,
      maxWidthMm: rightLabelW - padX * 1.5,
    });
    doc.drawText(val, margin + contentWidth - padX, midY, {
      fontSizePt: isA5 ? 7.2 : 8.5,
      bold: true,
      color: opts?.valColor || SLATE_DARK,
      align: 'right',
      maxWidthMm: rightW - rightLabelW - padX * 1.5,
    });
    rIdx++;
  };

  drawSummaryRow(translations.gu['inv.totalAmount'], fmtMoney(bill.subtotal));
  if (hasLabor) {
    drawSummaryRow(`+ ${translations.gu['inv.laborCharges']}`, `+${fmtMoney(bill.labor_charges || 0)}`, {
      labelColor: AMBER,
      valColor: AMBER,
    });
  }
  const discAmt = bill.discount_amount || 0;
  drawSummaryRow(
    translations.gu['inv.discount'],
    discAmt > 0 ? `-${fmtMoney(discAmt)}` : fmtMoney(0),
    { valColor: discAmt > 0 ? EMERALD : SLATE_DARK }
  );
  drawSummaryRow(translations.gu['inv.finalBillAmount'], fmtMoney(bill.total_amount), {
    fill: LIGHT_BLUE,
    labelColor: SLATE_DARK,
    valColor: SLATE_DARK,
  });

  doc.strokeRect(margin, y, contentWidth, summaryH, BORDER, 0.3);
  y += summaryH + (isA5 ? 3.5 : 5);

  // --- 5B. PAYMENT RECEIPTS AUDIT TRAIL (Partial Paid non-Khata only) ---
  if (showPaymentTrail) {
    const trail = [...(bill.payments || [])].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
    if (y + 26 > pageHeight - margin) {
      doc.addPage();
      y = margin + 2;
    }

    const barH = isA5 ? 5.6 : 6.6;
    doc.fillRect(margin, y, contentWidth, barH, NAVY);
    doc.drawText(
      `${translations.gu['inv.auditTitle']} (${fmtDigits(trail.length)})`,
      margin + padX,
      y + (isA5 ? 3.9 : 4.5),
      { fontSizePt: isA5 ? 6.9 : 8, bold: true, color: [255, 255, 255] }
    );
    doc.drawText(
      guPayStatus('Partial Paid'),
      margin + contentWidth - padX,
      y + (isA5 ? 3.9 : 4.5),
      { fontSizePt: isA5 ? 6.2 : 7.2, bold: true, color: [253, 230, 138], align: 'right' }
    );
    y += barH;

    const trailBody = trail.map((p, idx) => {
      const refAndNote = [p.reference_number ? `Ref: ${p.reference_number}` : '', p.notes || '']
        .filter(Boolean)
        .join(' | ');
      return [
        fmtDigits(idx + 1),
        fmtDigits(p.payment_date),
        guPayMode(p.payment_mode),
        refAndNote || '-',
        fmtMoney(p.previous_paid_amount),
        `+${fmtMoney(p.amount)}`,
        fmtMoney(p.remaining_amount),
      ];
    });

    trailBody.push([
      '',
      '',
      '',
      `${translations.gu['inv.paidAmount']} / ${translations.gu['inv.pendingBalance']}:`,
      '',
      fmtMoney(bill.paid_amount),
      fmtMoney(bill.pending_amount),
    ]);

    const auditW = isA5
      ? [7, 18, 18, 30, 20, 20, 21]
      : [10, 22, 26, 48, 26, 27, 27];

    y = doc.drawTable({
      startY: y,
      marginMm: margin,
      headers: [
        translations.gu['inv.srNo'],
        translations.gu['common.date'],
        translations.gu['inv.auditMode'],
        translations.gu['inv.auditNote'],
        translations.gu['inv.auditPrevPaid'],
        translations.gu['inv.paidAmount'],
        translations.gu['inv.auditRem'],
      ],
      rows: trailBody,
      columns: [
        { widthMm: auditW[0], align: 'center', bold: true },
        { widthMm: auditW[1], align: 'center' },
        { widthMm: auditW[2], align: 'left', bold: true },
        { widthMm: auditW[3], align: 'left' },
        { widthMm: auditW[4], align: 'right' },
        { widthMm: auditW[5], align: 'right', bold: true, textColor: EMERALD },
        { widthMm: auditW[6], align: 'right', bold: true, textColor: AMBER },
      ],
      headerFill: [241, 245, 249],
      headerTextColor: SLATE_DARK,
      fontSizePt: isA5 ? 6.2 : 7.2,
      headerFontSizePt: isA5 ? 6.1 : 7,
      cellPadXMm: isA5 ? 1.2 : 1.8,
      cellPadYMm: isA5 ? 1.3 : 1.8,
      highlightLastRowFill: LIGHT_BLUE,
      lastRowAlignOverrides: { 3: 'right' },
      lastRowTextColorOverrides: { 5: EMERALD, 6: AMBER },
    });

    y += isA5 ? 3.5 : 5;
  }

  // Ensure footer fits
  const footerNeeded = footerBaseH + (showBank ? (isA5 ? 13 : 16) : 0) + (isA5 ? 10 : 14);
  if (y + footerNeeded > pageHeight - margin) {
    doc.addPage();
    y = margin + 2;
  }

  // --- OPTIONAL BANK DETAILS ---
  if (showBank) {
    const bankLine = `બેંક: ${settings?.bank_name || '-'}   •   ખાતા નં.: ${
      settings?.account_number ? fmtDigits(settings.account_number) : '-'
    }   •   IFSC: ${settings?.ifsc_code || '-'}   •   શાખા: ${settings?.branch || '-'}`;
    const bankFont = isA5 ? 6.5 : 7.5;
    const bankLines = doc.wrapText(bankLine, contentWidth - padX * 2, bankFont, true);
    const bankH = Math.max(isA5 ? 8 : 10, bankLines.length * doc.lineHeightMm(bankFont, 1.35) + 4);
    doc.fillAndStrokeRect(margin, y, contentWidth, bankH, LIGHT_SLATE, BORDER, 0.3);
    doc.drawText(bankLines, margin + padX, y + (isA5 ? 4.3 : 5.4), {
      fontSizePt: bankFont,
      bold: true,
      color: SLATE_DARK,
    });
    y += bankH + (isA5 ? 3 : 4);
  }

  // --- 6. TERMS / NOTE & SIGNATURES ---
  const termsText =
    settings?.terms_conditions?.trim() ||
    'Goods once checked and taken away. Shop return terms apply.';
  const termsFont = isA5 ? 6.4 : 7.2;
  const termsLines = doc.wrapText(termsText, leftW - padX * 2, termsFont, false);
  const footerH = Math.max(
    footerBaseH,
    termsLines.length * doc.lineHeightMm(termsFont, 1.35) + (isA5 ? 8.5 : 10.5)
  );

  doc.strokeRect(margin, y, contentWidth, footerH, BORDER, 0.3);
  doc.line(rightX, y, rightX, y + footerH, BORDER, 0.3);
  doc.line(rightX, y + footerH / 2, margin + contentWidth, y + footerH / 2, BORDER, 0.3);

  doc.drawText(translations.gu['inv.termsNote'], margin + padX, y + (isA5 ? 4.2 : 5.2), {
    fontSizePt: isA5 ? 7 : 8,
    bold: true,
    color: SLATE_DARK,
  });
  doc.drawText(termsLines, margin + padX, y + (isA5 ? 7.8 : 9.6), {
    fontSizePt: termsFont,
    color: [71, 85, 105],
  });

  doc.drawText(translations.gu['inv.driverSign'], rightX + rightW / 2, y + (isA5 ? 4.2 : 5.2), {
    fontSizePt: isA5 ? 7 : 8,
    bold: true,
    color: SLATE_DARK,
    align: 'center',
  });
  doc.drawText(
    translations.gu['inv.sellerSign'],
    rightX + rightW / 2,
    y + footerH / 2 + (isA5 ? 4.2 : 5.2),
    {
      fontSizePt: isA5 ? 6.8 : 7.8,
      bold: true,
      color: SLATE_DARK,
      align: 'center',
      maxWidthMm: rightW - 4,
    }
  );
  doc.drawText(companyName, rightX + rightW / 2, y + footerH - (isA5 ? 2 : 2.5), {
    fontSizePt: isA5 ? 6 : 6.6,
    color: SLATE_MUTED,
    align: 'center',
    maxWidthMm: rightW - 4,
  });

  // --- 7. BOTTOM COMPANY NAME ---
  y += footerH + (isA5 ? 5.5 : 7.8);
  if (y < pageHeight - 3) {
    doc.drawText(companyName, pageWidth / 2, y, {
      fontSizePt: isA5 ? 6.8 : 8,
      color: [71, 85, 105],
      align: 'center',
      maxWidthMm: contentWidth,
    });
  }

  return doc.finalize(fileName);
}
