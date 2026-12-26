import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Bill, ContentLanguage, Khata } from '../types';
import { PaperSize, normalizePaperSize } from './paperSize';
import { generateGujaratiKhataStatementPdf } from './gujaratiKhataPdf';
import { formatPdfDigits, formatPdfMoney } from './gujaratiDigits';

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
  const abs = Math.abs(amount);
  const formatted = `Rs. ${abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  return amount < 0 ? `-${formatted}` : formatted;
}

export interface KhataPdfOptions {
  billsOverride?: Bill[];
  fromDate?: string;
  toDate?: string;
  paperSize?: PaperSize;
  language?: ContentLanguage;
}

export function generateKhataStatementPdf(
  khata: Khata,
  options: KhataPdfOptions = {}
): { pdf: jsPDF; file: File; blob: Blob; fileName: string; paperSize: PaperSize } {
  const settings = khata.settings;
  const customer = khata.customer;
  const paperSize = normalizePaperSize(
    options.paperSize ?? settings?.default_share_paper_size,
    'a4'
  );
  if (options.language === 'gu') {
    return generateGujaratiKhataStatementPdf(khata, {
      billsOverride: options.billsOverride,
      fromDate: options.fromDate,
      toDate: options.toDate,
      paperSize,
    });
  }
  const isA5 = paperSize === 'a5';

  const sanitizedNum = khata.khata_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedName = khata.customer_name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
  const fileName = isA5
    ? `Khata_${sanitizedNum}_${sanitizedName}_A5.pdf`
    : `Khata_${sanitizedNum}_${sanitizedName}.pdf`;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperSize,
  });

  const companyName = toPdfSafeText(settings?.company_name, 'Bhawani Steel & Cement Traders');

  const pageWidth = pdf.internal.pageSize.getWidth(); // A4: 210mm, A5: 148mm
  const pageHeight = pdf.internal.pageSize.getHeight(); // A4: 297mm, A5: 210mm
  const margin = isA5 ? 7 : 12;
  const contentWidth = pageWidth - margin * 2; // A4: 186mm, A5: 134mm
  const padX = isA5 ? 2 : 3;
  let currentY = isA5 ? 7 : 12;

  // 1. Navy Blue Firm Banner
  const firmAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const firmAddressFull = firmAddress + (settings?.pincode ? ` - ${settings.pincode}` : '');
  const firmSubline = toPdfSafeText(
    [firmAddressFull, settings?.phone ? `Ph: ${settings.phone}` : ''].filter(Boolean).join('  |  ')
  );

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.4 : 7.5);
  const sublineLines = firmSubline ? pdf.splitTextToSize(firmSubline, contentWidth - 6) : [];
  const bannerTitleFont = isA5 ? (companyName.length > 32 ? 11 : 12.5) : 15;
  const bannerH = isA5
    ? sublineLines.length
      ? Math.max(13, 8.8 + sublineLines.length * 3)
      : 10
    : sublineLines.length
    ? Math.max(17, 11.5 + sublineLines.length * 3.5)
    : 13;

  pdf.setFillColor(30, 58, 95);
  pdf.rect(margin, currentY, contentWidth, bannerH, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(bannerTitleFont);
  pdf.text(companyName, pageWidth / 2, currentY + (isA5 ? 6.2 : 8), { align: 'center' });

  if (sublineLines.length > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.4 : 7.5);
    pdf.setTextColor(226, 232, 240);
    pdf.text(sublineLines, pageWidth / 2, currentY + (isA5 ? 10 : 13), { align: 'center' });
  }

  currentY += bannerH + (isA5 ? 3.8 : 5);

  // 2. Document Title
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 9.5 : 11);
  pdf.text('KHATA HISAB / ACCOUNT STATEMENT', pageWidth / 2, currentY, { align: 'center' });
  currentY += isA5 ? 3.8 : 4.5;

  const periodText = `Khata No: ${toPdfSafeText(khata.khata_number)}  |  ${khata.start_date} to ${
    khata.end_date || 'Present (Active)'
  }  |  ${khata.status === 'active' ? 'ACTIVE' : 'CLOSED'}`;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 6.8 : 8);
  pdf.setTextColor(71, 85, 105);
  const periodLines = pdf.splitTextToSize(periodText, contentWidth);
  pdf.text(periodLines, pageWidth / 2, currentY, { align: 'center' });
  currentY += periodLines.length * (isA5 ? 3.2 : 3.8) + 1;

  if (options.fromDate || options.toDate) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isA5 ? 6.6 : 7.5);
    pdf.setTextColor(180, 83, 9);
    pdf.text(
      `Filtered Bills View: ${options.fromDate || 'Start'} to ${options.toDate || 'Latest'}`,
      pageWidth / 2,
      currentY,
      { align: 'center' }
    );
    currentY += isA5 ? 3.4 : 4;
  }

  // 3. Customer & Financial Summary Box
  const leftW = contentWidth * (isA5 ? 0.5 : 0.54);
  const custVillage = toPdfSafeText(customer?.village, '-');
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 7 : 8);
  const addrLines = pdf.splitTextToSize(`Village: ${custVillage}`, leftW - padX * 2);
  const boxH = Math.max(isA5 ? 27 : 32, (isA5 ? 17 : 20) + addrLines.length * (isA5 ? 3.2 : 3.8));

  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.3);
  pdf.rect(margin, currentY, contentWidth, boxH, 'S');
  pdf.line(margin + leftW, currentY, margin + leftW, currentY + boxH);

  // Left: Customer Info
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 7.2 : 8.5);
  pdf.setTextColor(30, 58, 95);
  pdf.text('PARTY / CUSTOMER DETAILS', margin + padX, currentY + (isA5 ? 4.2 : 5));

  pdf.setFontSize(isA5 ? 7.8 : 9);
  pdf.setTextColor(15, 23, 42);
  const accTag = khata.customer_account_number ? ` (A/C #${toPdfSafeText(khata.customer_account_number)})` : '';
  const partyTitle = pdf.splitTextToSize(`${toPdfSafeText(khata.customer_name)}${accTag}`, leftW - padX * 2)[0];
  pdf.text(partyTitle, margin + padX, currentY + (isA5 ? 8.8 : 10.5));

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.9 : 8);
  pdf.setTextColor(51, 65, 85);
  pdf.text(`Phone: ${toPdfSafeText(customer?.phone, '-')}`, margin + padX, currentY + (isA5 ? 12.6 : 15));
  const khTitle = pdf.splitTextToSize(`Khata: ${toPdfSafeText(khata.title, 'Material Khata')}`, leftW - padX * 2)[0];
  pdf.text(khTitle, margin + padX, currentY + (isA5 ? 16.4 : 19.5));
  pdf.text(addrLines, margin + padX, currentY + (isA5 ? 20.2 : 24));

  // Right: Khata Financial Ledger Summary
  const rx = margin + leftW + padX;
  const rValX = margin + contentWidth - padX;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 7.2 : 8.5);
  pdf.setTextColor(30, 58, 95);
  pdf.text(isA5 ? 'FINANCIAL SUMMARY' : 'KHATA FINANCIAL SUMMARY', rx, currentY + (isA5 ? 4.2 : 5));

  let ry = currentY + (isA5 ? 8.6 : 10);
  const drawStat = (label: string, val: string, color: [number, number, number] = [15, 23, 42], bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(isA5 ? 6.8 : 8);
    pdf.setTextColor(51, 65, 85);
    pdf.text(label, rx, ry);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(color[0], color[1], color[2]);
    pdf.text(val, rValX, ry, { align: 'right' });
    ry += isA5 ? 3.9 : 4.6;
  };

  if (khata.carried_forward_amount !== 0) {
    drawStat(isA5 ? 'Carried Fwd:' : 'Opening / Carried Fwd:', formatRs(khata.carried_forward_amount), [30, 58, 95]);
  }
  const totalDeposited = khata.initial_advance + khata.additional_advance;
  drawStat(isA5 ? 'Advance:' : 'Advance Deposited:', formatRs(totalDeposited), [6, 95, 70]);
  drawStat(isA5 ? 'Total Credit:' : 'Total Available Credit:', formatRs(khata.total_advance), [15, 23, 42]);
  drawStat(isA5 ? 'Used / Billed:' : 'Total Billed / Used:', formatRs(khata.used_amount), [180, 83, 9]);

  const rem =
    khata.status === 'closed' && khata.closing_balance !== null && khata.closing_balance !== undefined
      ? khata.closing_balance
      : khata.remaining_amount;
  const remLabel =
    khata.status === 'closed'
      ? khata.close_action === 'carried_forward'
        ? isA5 ? 'Carried Fwd:' : 'Carried Forward Balance:'
        : isA5 ? 'Closing Bal:' : 'Closing / Written Off:'
      : rem < 0
      ? isA5 ? 'Due Balance:' : 'Overused / Due Balance:'
      : isA5 ? 'Remaining Bal:' : 'Remaining Khata Balance:';
  drawStat(remLabel, formatRs(rem), rem >= 0 ? [6, 95, 70] : [185, 28, 28], true);

  currentY += boxH + (isA5 ? 4 : 5);

  // 4. Bills Under This Khata
  const sourceBills = (options.billsOverride ?? khata.bills ?? []).slice().sort((a, b) => {
    if (a.bill_date !== b.bill_date) return a.bill_date.localeCompare(b.bill_date);
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isA5 ? 7.8 : 9);
  pdf.setTextColor(30, 58, 95);
  pdf.text(`BILLS CHARGED TO THIS KHATA (${sourceBills.length})`, margin, currentY);
  currentY += 2.2;

  if (sourceBills.length === 0) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(isA5 ? 7 : 8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('No bills have been recorded under this Khata for the selected period.', margin, currentY + 4);
    currentY += 9;
  } else {
    const billRows = sourceBills.map((b, idx) => {
      const itemsText = (b.items || [])
        .map(it => `${it.quantity} ${it.unit} ${it.variant_name_snapshot || it.product_name_snapshot}`)
        .join(', ');
      const laborNote = (b.labor_charges || 0) > 0 ? ` + Majuri` : '';
      const discNote = (b.discount_amount || 0) > 0 ? ` (-Disc)` : '';
      return [
        String(idx + 1),
        toPdfSafeText(b.bill_number),
        b.bill_date,
        toPdfSafeText((itemsText || b.items_summary || 'Material Dispatch') + laborNote + discNote, '-'),
        formatRs(b.total_amount),
        b.khata_balance_after !== undefined ? formatRs(b.khata_balance_after) : '-',
      ];
    });

    const filteredTotal = sourceBills.reduce((s, b) => s + b.total_amount, 0);
    billRows.push(['', 'TOTAL', `${sourceBills.length} Bill(s)`, '', formatRs(filteredTotal), '']);

    // Exact column widths summing to contentWidth (A4: 186mm, A5: 134mm)
    const billColW = isA5
      ? { 0: 7, 1: 23, 2: 17, 3: 43, 4: 22, 5: 22 }
      : { 0: 10, 1: 30, 2: 21, 3: 71, 4: 27, 5: 27 };

    autoTable(pdf, {
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [[
        'Sr.',
        'Bill No.',
        'Date',
        isA5 ? 'Items / Details' : 'Material Items & Details',
        isA5 ? 'Amount' : 'Bill Amount',
        isA5 ? 'Bal. After' : 'Khata Bal. After',
      ]],
      body: billRows,
      theme: 'grid',
      styles: {
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        font: 'helvetica',
        fontSize: isA5 ? 6.6 : 7.8,
        cellPadding: isA5 ? 1.5 : 2.2,
        textColor: [15, 23, 42],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [30, 58, 95],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: isA5 ? 6.6 : 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: billColW[0], halign: 'center' },
        1: { cellWidth: billColW[1], fontStyle: 'bold' },
        2: { cellWidth: billColW[2], halign: 'center' },
        3: { cellWidth: billColW[3] },
        4: { cellWidth: billColW[4], halign: 'right', fontStyle: 'bold' },
        5: { cellWidth: billColW[5], halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.row.index === billRows.length - 1) {
          data.cell.styles.fillColor = [224, 238, 251];
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    currentY = ((pdf as any).lastAutoTable?.finalY || currentY + 25) + (isA5 ? 4.5 : 6);
  }

  // 5. Pre-decided Stock Allocation Table (if present)
  if (khata.stock_items && khata.stock_items.length > 0) {
    if (currentY > pageHeight - (isA5 ? 36 : 45)) {
      pdf.addPage();
      currentY = margin + 3;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.8 : 9);
    pdf.setTextColor(30, 58, 95);
    pdf.text('PRE-DECIDED KHATA STOCK ALLOCATION', margin, currentY);
    currentY += 2.2;

    const stockRows = khata.stock_items.map((st, idx) => {
      const isOpenQty = st.allocated_quantity === null || st.allocated_quantity === undefined;
      const remQty = isOpenQty
        ? null
        : Math.round((st.allocated_quantity! - st.used_quantity) * 100) / 100;
      return [
        String(idx + 1),
        toPdfSafeText(`${st.product_name} (${st.variant_name})`),
        toPdfSafeText(st.unit),
        formatRs(st.rate),
        isOpenQty ? (isA5 ? 'Open' : 'Optional / Open') : `${st.allocated_quantity!.toLocaleString('en-IN')}`,
        `${st.used_quantity.toLocaleString('en-IN')}`,
        remQty === null ? '-' : `${remQty.toLocaleString('en-IN')}`,
      ];
    });

    // Exact column widths summing to contentWidth (A4: 186mm, A5: 134mm)
    const stockColW = isA5
      ? { 0: 7, 1: 39, 2: 15, 3: 19, 4: 19, 5: 16, 6: 19 }
      : { 0: 10, 1: 60, 2: 20, 3: 24, 4: 24, 5: 22, 6: 26 };

    autoTable(pdf, {
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [[
        'Sr.',
        isA5 ? 'Material' : 'Material / Variant',
        'Unit',
        'Rate',
        isA5 ? 'Decided' : 'Pre-decided Qty',
        'Used',
        'Rem.',
      ]],
      body: stockRows,
      theme: 'grid',
      styles: {
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        font: 'helvetica',
        fontSize: isA5 ? 6.5 : 7.8,
        cellPadding: isA5 ? 1.5 : 2.2,
        textColor: [15, 23, 42],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: isA5 ? 6.5 : 8,
      },
      columnStyles: {
        0: { cellWidth: stockColW[0], halign: 'center' },
        1: { cellWidth: stockColW[1], fontStyle: 'bold' },
        2: { cellWidth: stockColW[2], halign: 'center' },
        3: { cellWidth: stockColW[3], halign: 'right' },
        4: { cellWidth: stockColW[4], halign: 'right' },
        5: { cellWidth: stockColW[5], halign: 'right' },
        6: { cellWidth: stockColW[6], halign: 'right', fontStyle: 'bold' },
      },
    });

    currentY = ((pdf as any).lastAutoTable?.finalY || currentY + 25) + (isA5 ? 4.5 : 6);
  }

  // 6. Advance Deposits & Settlement Log
  const advanceTxs = (khata.transactions || []).filter(t => t.type !== 'bill_usage' && t.type !== 'bill_reversal');
  if (advanceTxs.length > 0) {
    if (currentY > pageHeight - (isA5 ? 32 : 40)) {
      pdf.addPage();
      currentY = margin + 3;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 7.8 : 9);
    pdf.setTextColor(30, 58, 95);
    pdf.text('ADVANCE DEPOSITS & SETTLEMENT HISTORY', margin, currentY);
    currentY += 2.2;

    const txRows = advanceTxs
      .slice()
      .reverse()
      .map(t => [
        t.date,
        toPdfSafeText(t.type.replace(/_/g, ' ').toUpperCase()),
        toPdfSafeText(t.payment_mode || '-'),
        toPdfSafeText(t.notes || '-'),
        formatRs(t.amount),
      ]);

    // Exact column widths summing to contentWidth (A4: 186mm, A5: 134mm)
    const txColW = isA5
      ? { 0: 17, 1: 25, 2: 19, 3: 49, 4: 24 }
      : { 0: 22, 1: 34, 2: 26, 3: 74, 4: 30 };

    autoTable(pdf, {
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Date', 'Entry Type', 'Mode', 'Particulars', 'Amount']],
      body: txRows,
      theme: 'grid',
      styles: {
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        font: 'helvetica',
        fontSize: isA5 ? 6.5 : 7.8,
        cellPadding: isA5 ? 1.5 : 2.2,
        textColor: [15, 23, 42],
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: isA5 ? 6.5 : 8,
      },
      columnStyles: {
        0: { cellWidth: txColW[0], halign: 'center' },
        1: { cellWidth: txColW[1], fontStyle: 'bold' },
        2: { cellWidth: txColW[2], halign: 'center' },
        3: { cellWidth: txColW[3] },
        4: { cellWidth: txColW[4], halign: 'right', fontStyle: 'bold' },
      },
    });

    currentY = ((pdf as any).lastAutoTable?.finalY || currentY + 25) + (isA5 ? 4.5 : 6);
  }

  // 7. Closure Note & Footer
  if (khata.status === 'closed') {
    if (currentY > pageHeight - 22) {
      pdf.addPage();
      currentY = margin + 3;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(isA5 ? 6.8 : 8);
    const closureMsg = `Khata Closed on ${khata.end_date || '-'} (${toPdfSafeText(
      khata.close_action?.replace(/_/g, ' '),
      'Closed'
    )})${khata.close_notes ? ` - ${toPdfSafeText(khata.close_notes)}` : ''}`;
    const closureLines = pdf.splitTextToSize(closureMsg, contentWidth - padX * 2);
    const closureH = Math.max(isA5 ? 9 : 12, closureLines.length * (isA5 ? 3.2 : 3.8) + 4.5);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(148, 163, 184);
    pdf.rect(margin, currentY, contentWidth, closureH, 'FD');
    pdf.setTextColor(30, 41, 59);
    pdf.text(closureLines, margin + padX, currentY + (isA5 ? 4.8 : 6.5));
    currentY += closureH + 4;
  }

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(isA5 ? 6.8 : 8);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Generated by ${companyName}`, pageWidth / 2, Math.min(currentY + 4, pageHeight - 7), {
    align: 'center',
  });

  const blob = pdf.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { pdf, file, blob, fileName, paperSize };
}

export async function shareOrDownloadKhataPdf(
  khata: Khata,
  options: KhataPdfOptions = {},
  onNotify?: (msg: string, type: 'success' | 'error' | 'info') => void
): Promise<void> {
  try {
    const lang: ContentLanguage = options.language === 'gu' ? 'gu' : 'en';
    const { pdf, file, fileName, paperSize } = generateKhataStatementPdf(khata, options);

    const canShareFiles =
      typeof navigator !== 'undefined' &&
      !!navigator.canShare &&
      !!navigator.share &&
      navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share({
          title:
            lang === 'gu'
              ? `ખાતા હિસાબ ${formatPdfDigits(khata.khata_number, 'gu')} (${paperSize.toUpperCase()})`
              : `Khata Statement ${khata.khata_number} (${paperSize.toUpperCase()})`,
          text:
            lang === 'gu'
              ? `${khata.customer_name} નો ખાતા હિસાબ (${formatPdfDigits(khata.khata_number, 'gu')}) • બાકી બેલેન્સ: ${formatPdfMoney(khata.remaining_amount, 'gu', 2)}`
              : `Khata Hisab for ${khata.customer_name} (${khata.khata_number}) • Remaining Balance: Rs. ${khata.remaining_amount.toLocaleString('en-IN')}`,
          files: [file],
        });
        if (onNotify) {
          onNotify(
            lang === 'gu'
              ? `ખાતા હિસાબ PDF (${paperSize.toUpperCase()}) શેર થઈ!`
              : `Shared Khata PDF statement (${paperSize.toUpperCase()})!`,
            'success'
          );
        }
        return;
      } catch (shareErr: any) {
        if (shareErr?.name === 'AbortError') return;
      }
    }

    pdf.save(fileName);
    if (onNotify) {
      onNotify(
        lang === 'gu'
          ? `ખાતા હિસાબ PDF (${paperSize.toUpperCase()}) ડાઉનલોડ થઈ (${fileName})!`
          : `Khata Statement PDF (${paperSize.toUpperCase()}) downloaded (${fileName})!`,
        'success'
      );
    }
  } catch (err: any) {
    if (onNotify) onNotify(err?.message || 'Failed to generate Khata PDF.', 'error');
    throw err;
  }
}

export function buildKhataWhatsAppShareUrl(
  khata: Khata,
  billsOverride?: Bill[],
  lang: ContentLanguage = 'en'
): string {
  const bills = billsOverride ?? khata.bills ?? [];
  const totalBilled = bills.reduce((s, b) => s + b.total_amount, 0);
  const rem =
    khata.status === 'closed' && khata.closing_balance !== null && khata.closing_balance !== undefined
      ? khata.closing_balance
      : khata.remaining_amount;

  const lines =
    lang === 'gu'
      ? [
          `*ખાતા હિસાબ સારાંશ*`,
          `પાર્ટી: ${khata.customer_name}${
            khata.customer_account_number
              ? ` (ખાતા નં. #${formatPdfDigits(khata.customer_account_number, 'gu')})`
              : ''
          }`,
          `ખાતા નં.: ${formatPdfDigits(khata.khata_number, 'gu')} (${khata.status === 'active' ? 'ચાલુ' : 'બંધ'})`,
          `અવધિ: ${formatPdfDigits(khata.start_date, 'gu')} થી ${
            khata.end_date ? formatPdfDigits(khata.end_date, 'gu') : 'હાલ સુધી'
          }`,
          `કુલ એડવાન્સ ક્રેડિટ: ${formatPdfMoney(khata.total_advance, 'gu', 0)}`,
          `કુલ બિલ (${formatPdfDigits(bills.length, 'gu')} બિલ): ${formatPdfMoney(totalBilled, 'gu', 0)}`,
          `${rem >= 0 ? 'બાકી બેલેન્સ' : 'બાકી લેવાની રકમ'}: ${formatPdfMoney(Math.abs(rem), 'gu', 0)}`,
        ]
      : [
          `*KHATA HISAB SUMMARY*`,
          `Party: ${khata.customer_name}${khata.customer_account_number ? ` (A/C #${khata.customer_account_number})` : ''}`,
          `Khata No: ${khata.khata_number} (${khata.status === 'active' ? 'Active' : 'Closed'})`,
          `Period: ${khata.start_date} to ${khata.end_date || 'Present'}`,
          `Total Advance Credit: Rs. ${khata.total_advance.toLocaleString('en-IN')}`,
          `Total Billed (${bills.length} bills): Rs. ${totalBilled.toLocaleString('en-IN')}`,
          `${rem >= 0 ? 'Remaining Balance' : 'Overused / Due'}: Rs. ${Math.abs(rem).toLocaleString('en-IN')}`,
        ];

  if (bills.length > 0) {
    lines.push('', lang === 'gu' ? '*બિલ:*' : '*Bills:*');
    bills.slice(0, 15).forEach((b, idx) => {
      if (lang === 'gu') {
        lines.push(
          `${formatPdfDigits(idx + 1, 'gu')}. ${formatPdfDigits(b.bill_number, 'gu')} (${formatPdfDigits(
            b.bill_date,
            'gu'
          )}) - ${formatPdfMoney(b.total_amount, 'gu', 0)}`
        );
      } else {
        lines.push(`${idx + 1}. ${b.bill_number} (${b.bill_date}) - Rs. ${b.total_amount.toLocaleString('en-IN')}`);
      }
    });
    if (bills.length > 15) {
      lines.push(
        lang === 'gu'
          ? `...અને વધુ ${formatPdfDigits(bills.length - 15, 'gu')} બિલ (જોડેલી PDF જુઓ).`
          : `...and ${bills.length - 15} more bills (see attached PDF).`
      );
    }
  }

  const rawPhone = (khata.customer?.phone || '').replace(/\D/g, '');
  const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
  const encoded = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
