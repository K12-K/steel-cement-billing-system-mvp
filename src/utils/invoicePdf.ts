import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Bill, ContentLanguage } from '../types';
import { numberToIndianRupeesWords } from './numberToWords';
import { PaperSize, normalizePaperSize } from './paperSize';
import { generateGujaratiInvoicePdf } from './gujaratiInvoicePdf';
import { formatPdfDigits, formatPdfMoney } from './gujaratiDigits';

/**
 * Strips characters outside Latin-1/ASCII for standard jsPDF Helvetica font
 * so non-Latin script never renders garbled bytes in exported PDFs.
 */
function toPdfSafeText(text: string | undefined | null, fallback = ''): string {
  if (!text) return fallback;
  const cleaned = text
    .replace(/₹/g, 'Rs. ')
    .replace(/[^\x20-\x7E\n\r\t]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || fallback;
}

function formatRs(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface InvoicePdfOptions {
  paperSize?: PaperSize;
  language?: ContentLanguage;
}

/**
 * Generates a crisp A4 or A5 vector PDF matching the Cash Memo bill format:
 * - Properly proportioned typography, margins, and column widths for both A4 (210x297mm) and A5 (148x210mm)
 * - Navy blue firm banner
 * - CASH MEMO header (GSTIN shown ONLY if settings.show_gstin_on_bills is true)
 * - 3-row bordered Bill & Customer info grid
 * - Navy blue bordered items table (including Labor / Majuri items)
 * - Amount in Words + Totals Breakdown (Total Amount, Labor, Discount, Final Bill Amount)
 * - Payment Receipts Audit Trail (for Partial Paid non-Khata bills)
 * - Terms / Note + Driver Signature & Authorized/Seller Signature boxes
 */
export function generateInvoicePdfFromData(
  bill: Bill,
  options: InvoicePdfOptions = {}
): { pdf: jsPDF; file: File; blob: Blob; fileName: string; paperSize: PaperSize } {
  const settings = bill.settings;
  const paperSize = normalizePaperSize(
    options.paperSize ?? settings?.default_share_paper_size,
    'a4'
  );
  if (options.language === 'gu') {
    return generateGujaratiInvoicePdf(bill, paperSize);
  }
  const isA5 = paperSize === 'a5';

  const sanitizedBillNum = bill.bill_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = isA5
    ? `Bill_${sanitizedBillNum}_A5.pdf`
    : `Bill_${sanitizedBillNum}.pdf`;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperSize,
  });

  const showGstin = settings?.show_gstin_on_bills === true && Boolean(settings?.gstin?.trim());
  const showBank = settings?.show_bank_details_on_bills === true;

  const companyName = toPdfSafeText(settings?.company_name, 'Bhawani Steel & Cement Traders');
  const rawTitle = settings?.bill_header_title?.trim() || 'CASH MEMO';
  const headerTitle = toPdfSafeText(rawTitle, 'CASH MEMO').toUpperCase();

  const pageWidth = pdf.internal.pageSize.getWidth(); // A4: 210mm, A5: 148mm
  const pageHeight = pdf.internal.pageSize.getHeight(); // A4: 297mm, A5: 210mm
  const margin = isA5 ? 7 : 12;
  const contentWidth = pageWidth - margin * 2; // A4: 186mm, A5: 134mm

  let currentY = isA5 ? 7 : 12;

  // --- 1. TOP NAVY BLUE BANNER ---
  const firmAddress = [settings?.address, settings?.city, settings?.state]
    .filter(Boolean)
    .join(', ');
  const firmAddressFull = firmAddress + (settings?.pincode ? ` - ${settings.pincode}` : '');
  const firmSubline = toPdfSafeText(
    [firmAddressFull, settings?.phone ? `Ph: ${settings.phone}` : ''].filter(Boolean).join('  |  ')
  );

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.5 : 7.5);
  const sublineLines = firmSubline ? pdf.splitTextToSize(firmSubline, contentWidth - 6) : [];
  const bannerTitleFont = isA5 ? (companyName.length > 32 ? 11.5 : 13) : 16;
  const bannerTitleY = isA5 ? (sublineLines.length ? 6.2 : 6.8) : (sublineLines.length ? 8.2 : 8.5);
  const bannerHeight = isA5
    ? sublineLines.length
      ? Math.max(13, 8.8 + sublineLines.length * 3)
      : 10
    : sublineLines.length
    ? Math.max(17, 11.5 + sublineLines.length * 3.5)
    : 13;

  pdf.setFillColor(30, 58, 95); // #1e3a5f
  pdf.rect(margin, currentY, contentWidth, bannerHeight, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(bannerTitleFont);
  pdf.text(companyName, pageWidth / 2, currentY + bannerTitleY, { align: 'center' });

  if (sublineLines.length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.5 : 7.5);
    pdf.setTextColor(226, 232, 240);
    pdf.text(sublineLines, pageWidth / 2, currentY + (isA5 ? 10 : 13), { align: 'center' });
  }

  currentY += bannerHeight + (isA5 ? 3.8 : 5);

  // --- 2. BILL SUBTITLE (CASH MEMO / TAX INVOICE) & OPTIONAL GSTIN ---
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 9.5 : 11);
  pdf.text(headerTitle, pageWidth / 2, currentY, { align: 'center' });
  currentY += isA5 ? 3.8 : 4.5;

  if (showGstin && settings?.gstin) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.3 : 8.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`GSTIN: ${toPdfSafeText(settings.gstin)}`, pageWidth / 2, currentY, { align: 'center' });
    currentY += isA5 ? 3.6 : 4.5;
  }

  currentY += isA5 ? 1 : 1.5;

  // --- 3. CUSTOMER & BILL DETAILS BORDERED GRID ---
  const col1W = contentWidth * (isA5 ? 0.36 : 0.34);
  const col2W = contentWidth * (isA5 ? 0.39 : 0.42);
  const col3W = contentWidth - col1W - col2W;
  const rowH = isA5 ? 6.5 : 7.5;
  const labelFontSize = isA5 ? 7.4 : 8.5;
  const textYOffset = isA5 ? 4.4 : 5;
  const padX = isA5 ? 2 : 2.5;

  const customerVillageText = toPdfSafeText(bill.customer_village, '-');
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(labelFontSize);
  const villageStartOffset = isA5 ? 14 : 17.5;
  const villageLines = pdf.splitTextToSize(customerVillageText, contentWidth - villageStartOffset - 3);
  const row3H = Math.max(rowH, villageLines.length * (isA5 ? 3.4 : 4) + (isA5 ? 3 : 3.5));

  const hasExtraInfo = Boolean(bill.reminder_date || bill.notes || bill.reminder_note);
  const extraParts: string[] = [];
  if (bill.reminder_date) {
    extraParts.push(
      `Reminder: ${bill.reminder_date}${bill.reminder_time ? ` at ${bill.reminder_time}` : ''}${
        bill.reminder_note ? ` (${toPdfSafeText(bill.reminder_note)})` : ''
      }`
    );
  }
  if (bill.notes) {
    extraParts.push(`Note: ${toPdfSafeText(bill.notes)}`);
  }
  pdf.setFontSize(isA5 ? 6.6 : 7.5);
  const extraLines = hasExtraInfo
    ? pdf.splitTextToSize(extraParts.join('  |  '), contentWidth - padX * 2)
    : [];
  const row4H = hasExtraInfo ? Math.max(isA5 ? 5.8 : 7, extraLines.length * (isA5 ? 3.1 : 3.6) + 2.8) : 0;

  const infoBoxHeight = rowH * 2 + row3H + row4H;

  pdf.setDrawColor(148, 163, 184); // slate-400
  pdf.setLineWidth(0.3);
  pdf.rect(margin, currentY, contentWidth, infoBoxHeight, 'S');

  // Row 1 dividers
  pdf.line(margin, currentY + rowH, margin + contentWidth, currentY + rowH);
  pdf.line(margin + col1W, currentY, margin + col1W, currentY + rowH);
  pdf.line(margin + col1W + col2W, currentY, margin + col1W + col2W, currentY + rowH);

  // Row 1 Content
  pdf.setFontSize(labelFontSize);
  pdf.setTextColor(51, 65, 85);
  pdf.setFont('helvetica', 'bold');
  pdf.text(isA5 ? 'No.:' : 'Bill No.:', margin + padX, currentY + textYOffset);
  pdf.setTextColor(15, 23, 42);
  pdf.text(toPdfSafeText(bill.bill_number), margin + (isA5 ? 8.5 : 17), currentY + textYOffset);

  pdf.setTextColor(51, 65, 85);
  pdf.text('Date:', margin + col1W + padX, currentY + textYOffset);
  pdf.setTextColor(15, 23, 42);
  pdf.text(bill.bill_date, margin + col1W + (isA5 ? 10 : 13), currentY + textYOffset);

  if (bill.customer_account_number) {
    pdf.setTextColor(180, 83, 9);
    pdf.setFontSize(isA5 ? 6.8 : 8);
    pdf.text(`A/C #${toPdfSafeText(bill.customer_account_number)}`, margin + col1W + col2W - padX, currentY + textYOffset, {
      align: 'right',
    });
  }

  pdf.setFontSize(isA5 ? 6.8 : 8);
  const statusLabel =
    bill.payment_source === 'khata'
      ? `KHATA (${toPdfSafeText(bill.khata_number, 'A/C')})`
      : bill.payment_status.toUpperCase();
  pdf.setTextColor(
    bill.payment_source === 'khata'
      ? 55
      : bill.payment_status === 'Full Paid'
      ? 6
      : bill.payment_status === 'Partial Paid'
      ? 180
      : 159,
    bill.payment_source === 'khata'
      ? 48
      : bill.payment_status === 'Full Paid'
      ? 95
      : bill.payment_status === 'Partial Paid'
      ? 83
      : 18,
    bill.payment_source === 'khata'
      ? 163
      : bill.payment_status === 'Full Paid'
      ? 70
      : bill.payment_status === 'Partial Paid'
      ? 9
      : 57
  );
  pdf.text(statusLabel, margin + col1W + col2W + col3W / 2, currentY + textYOffset, {
    align: 'center',
  });

  // Row 2 dividers & content (Customer Name | Mo./Phone)
  const row2Y = currentY + rowH;
  const nameSplitX = margin + contentWidth * 0.58;
  pdf.line(margin, row2Y + rowH, margin + contentWidth, row2Y + rowH);
  pdf.line(nameSplitX, row2Y, nameSplitX, row2Y + rowH);

  pdf.setFontSize(labelFontSize);
  pdf.setTextColor(51, 65, 85);
  pdf.setFont('helvetica', 'bold');
  const custLabel = isA5 ? 'Party:' : 'Customer Name:';
  const custValX = margin + (isA5 ? 11.5 : 28);
  pdf.text(custLabel, margin + padX, row2Y + textYOffset);
  pdf.setTextColor(15, 23, 42);
  const maxCustW = nameSplitX - custValX - 2;
  const custNameStr = toPdfSafeText(bill.customer_name);
  const custDisplay = pdf.getTextWidth(custNameStr) > maxCustW
    ? pdf.splitTextToSize(custNameStr, maxCustW)[0]
    : custNameStr;
  pdf.text(custDisplay, custValX, row2Y + textYOffset);

  pdf.setTextColor(51, 65, 85);
  pdf.text(isA5 ? 'Ph.:' : 'Mo./Phone:', nameSplitX + padX, row2Y + textYOffset);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(15, 23, 42);
  pdf.text(toPdfSafeText(bill.customer_phone, '-'), nameSplitX + (isA5 ? 9 : 21), row2Y + textYOffset);

  // Row 3 content (Village)
  const row3Y = row2Y + rowH;
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(51, 65, 85);
  pdf.text('Village:', margin + padX, row3Y + textYOffset);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(15, 23, 42);
  pdf.text(villageLines, margin + villageStartOffset, row3Y + textYOffset);

  // Optional Row 4 (Reminder / Note)
  if (hasExtraInfo) {
    const row4Y = row3Y + row3H;
    pdf.setFillColor(248, 250, 252);
    pdf.rect(margin, row4Y, contentWidth, row4H, 'F');
    pdf.line(margin, row4Y, margin + contentWidth, row4Y);
    pdf.setFontSize(isA5 ? 6.6 : 7.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(extraLines, margin + padX, row4Y + (isA5 ? 4 : 4.7));
  }

  currentY += infoBoxHeight + (isA5 ? 3.5 : 5);

  // --- 4. ITEMS TABLE (Navy Blue Header, Bordered Grid) ---
  const materialRows = (bill.items || []).map((item, index) => [
    String(index + 1),
    toPdfSafeText(
      item.variant_name_snapshot
        ? `${item.product_name_snapshot} (${item.variant_name_snapshot})`
        : item.product_name_snapshot
    ),
    `${item.quantity.toLocaleString('en-IN')} ${toPdfSafeText(item.unit)}`,
    formatRs(item.rate),
    formatRs(item.total),
  ]);

  const laborRows: string[][] = [];
  if (bill.labor_items && bill.labor_items.length > 0) {
    bill.labor_items.forEach((l, lIdx) => {
      laborRows.push([
        String(materialRows.length + lIdx + 1),
        `${toPdfSafeText(l.description, 'Labor Charges')} [Majuri]`,
        l.quantity.toLocaleString('en-IN'),
        formatRs(l.rate),
        formatRs(l.amount),
      ]);
    });
  } else if (bill.labor_charges && bill.labor_charges > 0) {
    laborRows.push([
      String(materialRows.length + 1),
      'Labor Charges (Majuri)',
      '1',
      formatRs(bill.labor_charges),
      formatRs(bill.labor_charges),
    ]);
  }

  const tableRows = [...materialRows, ...laborRows];

  // Exact column widths summing to contentWidth (A4: 186mm, A5: 134mm)
  const itemColWidths = isA5
    ? { 0: 8, 1: 54, 2: 23, 3: 23, 4: 26 }
    : { 0: 12, 1: 82, 2: 30, 3: 30, 4: 32 };

  autoTable(pdf, {
    startY: currentY,
    margin: { left: margin, right: margin },
    head: [['Sr.', isA5 ? 'Item / Description' : 'Item Name / Description', 'Qty', 'Rate (Rs.)', 'Amount (Rs.)']],
    body: tableRows,
    theme: 'grid',
    styles: {
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
      font: 'helvetica',
      fontSize: isA5 ? 7.6 : 8.5,
      cellPadding: isA5 ? 1.8 : 2.6,
      textColor: [15, 23, 42],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 58, 95], // #1e3a5f
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isA5 ? 7.4 : 8.5,
      halign: 'center',
      cellPadding: isA5 ? 1.8 : 2.6,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: itemColWidths[0], halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: itemColWidths[1], halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: itemColWidths[2], halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: itemColWidths[3], halign: 'right' },
      4: { cellWidth: itemColWidths[4], halign: 'right', fontStyle: 'bold' },
    },
  });

  const afterTableY = (pdf as any).lastAutoTable ? (pdf as any).lastAutoTable.finalY + (isA5 ? 3.5 : 5) : currentY + 40;
  let calcY = afterTableY;

  const hasLabor = (bill.labor_charges || 0) > 0;
  const totalSummaryRows = 3 + (hasLabor ? 1 : 0);
  const summaryRowH = isA5 ? 6.2 : 7;
  const leftSummaryW = contentWidth * (isA5 ? 0.46 : 0.5);
  const rightSummaryW = contentWidth - leftSummaryW;
  const rightLabelW = rightSummaryW * (isA5 ? 0.5 : 0.55);
  const rightStartX = margin + leftSummaryW;

  const words = numberToIndianRupeesWords(bill.total_amount);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 7 : 8);
  const wordsLines = pdf.splitTextToSize(words, leftSummaryW - 5);
  const minLeftH = wordsLines.length * (isA5 ? 3.1 : 3.5) + (isA5 ? 14 : 15);
  const summaryBoxH = Math.max(totalSummaryRows * summaryRowH, minLeftH);
  const effectiveSummaryRowH = summaryBoxH / totalSummaryRows;

  const footerBoxH = isA5 ? 23 : 28;
  const showPaymentTrail =
    bill.payment_status === 'Partial Paid' &&
    bill.payment_source !== 'khata' &&
    (bill.payments || []).length > 0;
  const neededBottomSpace = showPaymentTrail
    ? summaryBoxH + (isA5 ? 12 : 16)
    : summaryBoxH + footerBoxH + (showBank ? (isA5 ? 13 : 16) : 0) + (isA5 ? 10 : 14);

  if (calcY + neededBottomSpace > pageHeight - margin) {
    pdf.addPage();
    calcY = margin + 3;
  }

  // --- 5. AMOUNT IN WORDS & TOTALS SUMMARY BOX ---
  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.3);
  pdf.rect(margin, calcY, contentWidth, summaryBoxH, 'S');
  pdf.line(rightStartX, calcY, rightStartX, calcY + summaryBoxH);

  // Left: Amount in Words + Paid/Balance
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 7.3 : 8.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text('Amount in Words:', margin + padX, calcY + (isA5 ? 4.2 : 5));

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 7 : 8);
  pdf.setTextColor(15, 23, 42);
  pdf.text(wordsLines, margin + padX, calcY + (isA5 ? 7.8 : 9.5));

  if (bill.payment_source === 'khata') {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.6 : 7.5);
    pdf.setTextColor(55, 48, 163);
    pdf.text(`Khata: ${toPdfSafeText(bill.khata_number)}`, margin + padX, calcY + summaryBoxH - (isA5 ? 2 : 2.5));
    if (bill.khata_balance_after !== undefined) {
      pdf.setTextColor(
        bill.khata_balance_after >= 0 ? 6 : 185,
        bill.khata_balance_after >= 0 ? 95 : 28,
        bill.khata_balance_after >= 0 ? 70 : 28
      );
      pdf.text(
        `Rem: ${formatRs(bill.khata_balance_after)}`,
        rightStartX - padX,
        calcY + summaryBoxH - (isA5 ? 2 : 2.5),
        { align: 'right' }
      );
    }
  } else if (bill.paid_amount > 0 || bill.pending_amount > 0) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.6 : 7.5);
    if (isA5) {
      pdf.setTextColor(6, 95, 70);
      pdf.text(`Paid: ${formatRs(bill.paid_amount)}`, margin + padX, calcY + summaryBoxH - 5.2);
      pdf.setTextColor(bill.pending_amount > 0 ? 180 : 100, bill.pending_amount > 0 ? 83 : 116, bill.pending_amount > 0 ? 9 : 139);
      pdf.text(`Balance: ${formatRs(bill.pending_amount)}`, margin + padX, calcY + summaryBoxH - 1.9);
    } else {
      pdf.setTextColor(6, 95, 70);
      pdf.text(`Paid: ${formatRs(bill.paid_amount)}`, margin + padX, calcY + summaryBoxH - 2.5);
      pdf.setTextColor(bill.pending_amount > 0 ? 180 : 100, bill.pending_amount > 0 ? 83 : 116, bill.pending_amount > 0 ? 9 : 139);
      pdf.text(`Balance: ${formatRs(bill.pending_amount)}`, rightStartX - padX, calcY + summaryBoxH - 2.5, {
        align: 'right',
      });
    }
  }

  // Right: Stacked Total Rows
  let rowIdx = 0;
  const drawSummaryRow = (
    label: string,
    valText: string,
    opts?: { fill?: [number, number, number]; labelColor?: [number, number, number]; valColor?: [number, number, number] }
  ) => {
    const ry = calcY + rowIdx * effectiveSummaryRowH;
    if (opts?.fill) {
      pdf.setFillColor(opts.fill[0], opts.fill[1], opts.fill[2]);
      pdf.rect(rightStartX, ry, rightSummaryW, effectiveSummaryRowH, 'F');
    }
    if (rowIdx > 0) {
      pdf.setDrawColor(148, 163, 184);
      pdf.line(rightStartX, ry, margin + contentWidth, ry);
    }
    pdf.setDrawColor(148, 163, 184);
    pdf.line(rightStartX + rightLabelW, ry, rightStartX + rightLabelW, ry + effectiveSummaryRowH);

    const midY = ry + effectiveSummaryRowH / 2 + (isA5 ? 1.1 : 1.3);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.2 : 8.5);
    const lc = opts?.labelColor || [30, 41, 59];
    pdf.setTextColor(lc[0], lc[1], lc[2]);
    pdf.text(label, rightStartX + padX, midY);

    const vc = opts?.valColor || [15, 23, 42];
    pdf.setTextColor(vc[0], vc[1], vc[2]);
    pdf.text(valText, margin + contentWidth - padX, midY, { align: 'right' });
    rowIdx++;
  };

  drawSummaryRow('Total Amount', formatRs(bill.subtotal));

  if (hasLabor) {
    drawSummaryRow('+ Labor (Majuri)', `+${formatRs(bill.labor_charges || 0)}`, {
      labelColor: [180, 83, 9],
      valColor: [180, 83, 9],
    });
  }

  const discAmt = bill.discount_amount || 0;
  drawSummaryRow('Discount', discAmt > 0 ? `-${formatRs(discAmt)}` : formatRs(0), {
    valColor: discAmt > 0 ? [6, 95, 70] : [15, 23, 42],
  });

  drawSummaryRow(isA5 ? 'Final Amount' : 'Final Bill Amount', formatRs(bill.total_amount), {
    fill: [224, 238, 251], // #e0eefb
    labelColor: [15, 23, 42],
    valColor: [15, 23, 42],
  });

  pdf.setDrawColor(148, 163, 184);
  pdf.rect(margin, calcY, contentWidth, summaryBoxH, 'S');

  calcY += summaryBoxH + (isA5 ? 3.5 : 5);

  // --- 5B. PAYMENT RECEIPTS AUDIT TRAIL (STRICTLY Partial Paid non-Khata bills only) ---
  if (showPaymentTrail) {
    const paymentTrail = [...(bill.payments || [])].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    if (calcY + 26 > pageHeight - margin) {
      pdf.addPage();
      calcY = margin + 3;
    }

    pdf.setFillColor(30, 58, 95);
    pdf.rect(margin, calcY, contentWidth, isA5 ? 5.5 : 6.5, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7 : 8);
    pdf.text(`PAYMENT RECEIPTS AUDIT TRAIL (${paymentTrail.length})`, margin + padX, calcY + (isA5 ? 3.8 : 4.4));
    pdf.setFontSize(isA5 ? 6 : 7);
    pdf.setTextColor(253, 230, 138);
    pdf.text('PARTIAL PAYMENT RECORD', margin + contentWidth - padX, calcY + (isA5 ? 3.8 : 4.4), { align: 'right' });
    calcY += isA5 ? 5.5 : 6.5;

    const trailBody = paymentTrail.map((p, idx) => {
      const refAndNote = [p.reference_number ? `Ref: ${p.reference_number}` : '', p.notes || '']
        .filter(Boolean)
        .join(' | ');
      return [
        String(idx + 1),
        p.payment_date,
        toPdfSafeText(p.payment_mode, '-'),
        toPdfSafeText(refAndNote, '-'),
        formatRs(p.previous_paid_amount),
        `+${formatRs(p.amount)}`,
        formatRs(p.remaining_amount),
      ];
    });

    trailBody.push([
      '',
      '',
      '',
      isA5 ? 'TOTAL PAID / REMAINING:' : 'TOTAL PAID SO FAR / REMAINING BALANCE:',
      '',
      formatRs(bill.paid_amount),
      formatRs(bill.pending_amount),
    ]);

    // Exact column widths summing to contentWidth (A4: 186mm, A5: 134mm)
    const auditColW = isA5
      ? { 0: 7, 1: 17, 2: 20, 3: 31, 4: 19, 5: 20, 6: 20 }
      : { 0: 9, 1: 21, 2: 28, 3: 50, 4: 25, 5: 26, 6: 27 };

    autoTable(pdf, {
      startY: calcY,
      margin: { left: margin, right: margin },
      head: [[
        'Sr.',
        'Date',
        isA5 ? 'Mode' : 'Payment Mode',
        'Ref. / Note',
        isA5 ? 'Prev.' : 'Prev. Paid',
        isA5 ? 'Paid' : 'Amount Paid',
        isA5 ? 'Rem.' : 'Remaining Bal.',
      ]],
      body: trailBody,
      theme: 'grid',
      styles: {
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        font: 'helvetica',
        fontSize: isA5 ? 6.4 : 7.4,
        cellPadding: isA5 ? 1.4 : 2,
        textColor: [15, 23, 42],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [30, 41, 59],
        fontStyle: 'bold',
        fontSize: isA5 ? 6.3 : 7.2,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: auditColW[0], halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: auditColW[1], halign: 'center' },
        2: { cellWidth: auditColW[2], halign: 'left', fontStyle: 'bold' },
        3: { cellWidth: auditColW[3], halign: 'left' },
        4: { cellWidth: auditColW[4], halign: 'right' },
        5: { cellWidth: auditColW[5], halign: 'right', fontStyle: 'bold', textColor: [6, 95, 70] },
        6: { cellWidth: auditColW[6], halign: 'right', fontStyle: 'bold', textColor: [146, 64, 14] },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.row.index === trailBody.length - 1) {
          data.cell.styles.fillColor = [224, 238, 251];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.textColor = [15, 23, 42];
          if (data.column.index === 3) {
            data.cell.styles.halign = 'right';
          } else if (data.column.index === 5) {
            data.cell.styles.textColor = [6, 95, 70];
          } else if (data.column.index === 6) {
            data.cell.styles.textColor = [146, 64, 14];
          }
        }
      },
    });

    calcY = ((pdf as any).lastAutoTable?.finalY || calcY + 20) + (isA5 ? 3.5 : 5);
  }

  // Ensure footer section (bank details + terms + signatures) fits on page
  const footerNeeded = footerBoxH + (showBank ? (isA5 ? 14 : 16) : 0) + (isA5 ? 10 : 14);
  if (calcY + footerNeeded > pageHeight - margin) {
    pdf.addPage();
    calcY = margin + 3;
  }

  // --- OPTIONAL BANK DETAILS (only if enabled in Settings) ---
  if (showBank) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.6 : 7.5);
    const bankLine = `Bank: ${toPdfSafeText(settings?.bank_name, '-')}   |   A/C: ${toPdfSafeText(settings?.account_number, '-')}   |   IFSC: ${toPdfSafeText(settings?.ifsc_code, '-')}   |   Branch: ${toPdfSafeText(settings?.branch, '-')}`;
    const bankLines = pdf.splitTextToSize(bankLine, contentWidth - padX * 2);
    const bankH = Math.max(isA5 ? 8 : 10, bankLines.length * (isA5 ? 3.2 : 3.8) + 4);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(148, 163, 184);
    pdf.rect(margin, calcY, contentWidth, bankH, 'FD');
    pdf.setTextColor(30, 41, 59);
    pdf.text(bankLines, margin + padX, calcY + (isA5 ? 4.3 : 5.5));
    calcY += bankH + (isA5 ? 3 : 4);
  }

  // --- 6. TERMS / NOTE & DUAL SIGNATURE BOXES ---
  const termsText = toPdfSafeText(
    settings?.terms_conditions,
    'Goods once checked and taken away. Shop return terms apply.'
  );
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.3 : 7);
  const termsLines = pdf.splitTextToSize(termsText, leftSummaryW - padX * 2);
  const dynamicFooterH = Math.max(footerBoxH, termsLines.length * (isA5 ? 2.9 : 3.5) + (isA5 ? 8 : 10));

  pdf.setDrawColor(148, 163, 184);
  pdf.rect(margin, calcY, contentWidth, dynamicFooterH, 'S');
  pdf.line(rightStartX, calcY, rightStartX, calcY + dynamicFooterH);
  pdf.line(rightStartX, calcY + dynamicFooterH / 2, margin + contentWidth, calcY + dynamicFooterH / 2);

  // Left: Terms / Note
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 7 : 8);
  pdf.setTextColor(30, 41, 59);
  pdf.text('Terms / Note:', margin + padX, calcY + (isA5 ? 4 : 5));

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.3 : 7);
  pdf.setTextColor(71, 85, 105);
  pdf.text(termsLines, margin + padX, calcY + (isA5 ? 7.5 : 9.5));

  // Right Top: Driver Signature
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 7 : 8);
  pdf.setTextColor(30, 41, 59);
  pdf.text('Driver Signature', rightStartX + rightSummaryW / 2, calcY + (isA5 ? 4 : 5), { align: 'center' });

  // Right Bottom: Authorized / Seller Signature
  pdf.text(
    isA5 ? 'Seller Signature' : 'Authorized / Seller Signature',
    rightStartX + rightSummaryW / 2,
    calcY + dynamicFooterH / 2 + (isA5 ? 4 : 5),
    { align: 'center' }
  );
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6 : 6.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`For ${companyName}`, rightStartX + rightSummaryW / 2, calcY + dynamicFooterH - (isA5 ? 2 : 2.5), {
    align: 'center',
  });

  // --- 7. BOTTOM CENTERED COMPANY NAME ---
  calcY += dynamicFooterH + (isA5 ? 5.5 : 8);
  if (calcY < pageHeight - 3) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.8 : 8);
    pdf.setTextColor(71, 85, 105);
    pdf.text(companyName, pageWidth / 2, calcY, { align: 'center' });
  }

  const blob = pdf.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { pdf, file, blob, fileName, paperSize };
}

export async function generateInvoicePdf(
  _invoiceElement: HTMLElement | null,
  bill: Bill,
  options: InvoicePdfOptions = {}
): Promise<{ pdf: jsPDF; file: File; blob: Blob; fileName: string; paperSize: PaperSize }> {
  return generateInvoicePdfFromData(bill, options);
}

export async function shareOrDownloadPdf(
  _invoiceElement: HTMLElement | null,
  bill: Bill,
  onNotify?: (msg: string, type: 'success' | 'error' | 'info') => void,
  options: InvoicePdfOptions = {}
): Promise<void> {
  try {
    const lang: ContentLanguage = options.language === 'gu' ? 'gu' : 'en';
    const { pdf, file, fileName, paperSize } = generateInvoicePdfFromData(bill, options);
    const docTitle =
      lang === 'gu'
        ? bill.settings?.bill_header_title?.trim() || 'રોકડ મેમો'
        : toPdfSafeText(bill.settings?.bill_header_title, 'Cash Memo');

    const canShareFiles =
      typeof navigator !== 'undefined' &&
      !!navigator.canShare &&
      !!navigator.share &&
      navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share({
          title: `${docTitle} ${formatPdfDigits(bill.bill_number, lang)} (${paperSize.toUpperCase()})`,
          text:
            lang === 'gu'
              ? `${docTitle} #${formatPdfDigits(bill.bill_number, 'gu')} • ${bill.customer_name} (કુલ: ${formatPdfMoney(bill.total_amount, 'gu', 2)})`
              : `${docTitle} #${bill.bill_number} for ${bill.customer_name} (Total: Rs. ${bill.total_amount.toLocaleString('en-IN')})`,
          files: [file],
        });
        if (onNotify) {
          onNotify(
            lang === 'gu'
              ? `બિલ PDF (${paperSize.toUpperCase()}) સફળતાપૂર્વક શેર થઈ!`
              : `Shared bill PDF (${paperSize.toUpperCase()}) successfully!`,
            'success'
          );
        }
        return;
      } catch (shareErr: any) {
        if (shareErr.name === 'AbortError') {
          return;
        }
      }
    }

    pdf.save(fileName);
    if (onNotify) {
      onNotify(
        lang === 'gu'
          ? `બિલ PDF (${paperSize.toUpperCase()}) ડાઉનલોડ થઈ (${fileName})!`
          : `Bill PDF (${paperSize.toUpperCase()}) generated and downloaded (${fileName})!`,
        'success'
      );
    }
  } catch (error: any) {
    if (onNotify) {
      onNotify(error?.message || 'Failed to generate bill PDF.', 'error');
    }
    throw error;
  }
}
