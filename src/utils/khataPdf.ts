import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Bill, Khata } from '../types';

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
}

export function generateKhataStatementPdf(
  khata: Khata,
  options: KhataPdfOptions = {}
): { pdf: jsPDF; file: File; blob: Blob; fileName: string } {
  const sanitizedNum = khata.khata_number.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedName = khata.customer_name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
  const fileName = `Khata_${sanitizedNum}_${sanitizedName}.pdf`;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const settings = khata.settings;
  const customer = khata.customer;
  const companyName = toPdfSafeText(settings?.company_name, 'Bhawani Steel & Cement Traders');

  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let currentY = 12;

  // 1. Navy Blue Firm Banner
  const firmAddress = [settings?.address, settings?.city, settings?.state].filter(Boolean).join(', ');
  const firmAddressFull = firmAddress + (settings?.pincode ? ` - ${settings.pincode}` : '');
  const firmSubline = toPdfSafeText(
    [firmAddressFull, settings?.phone ? `Ph: ${settings.phone}` : ''].filter(Boolean).join('  |  ')
  );

  const bannerH = firmSubline ? 17 : 13;
  pdf.setFillColor(30, 58, 95);
  pdf.rect(margin, currentY, contentWidth, bannerH, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(companyName, pageWidth / 2, currentY + (firmSubline ? 8 : 8.5), { align: 'center' });

  if (firmSubline) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(226, 232, 240);
    pdf.text(firmSubline, pageWidth / 2, currentY + 13.5, { align: 'center' });
  }

  currentY += bannerH + 5;

  // 2. Document Title
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('KHATA HISAB / ACCOUNT STATEMENT', pageWidth / 2, currentY, { align: 'center' });
  currentY += 4.5;

  const periodText = `Khata No: ${toPdfSafeText(khata.khata_number)}   |   Period: ${khata.start_date} to ${
    khata.end_date || 'Present (Active)'
  }   |   Status: ${khata.status === 'active' ? 'ACTIVE' : 'CLOSED'}`;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  pdf.text(periodText, pageWidth / 2, currentY, { align: 'center' });
  currentY += 4;

  if (options.fromDate || options.toDate) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(180, 83, 9);
    pdf.text(
      `Filtered Bills View: ${options.fromDate || 'Start'} to ${options.toDate || 'Latest'}`,
      pageWidth / 2,
      currentY,
      { align: 'center' }
    );
    currentY += 4;
  }

  // 3. Customer & Financial Summary Box
  const leftW = contentWidth * 0.54;
  const rightW = contentWidth * 0.46;
  const custAddr = toPdfSafeText(
    [customer?.address, customer?.village, customer?.state].filter(Boolean).join(', '),
    '-'
  );
  const addrLines = pdf.splitTextToSize(`Address: ${custAddr}`, leftW - 6);
  const boxH = Math.max(32, 20 + addrLines.length * 3.8);

  pdf.setDrawColor(148, 163, 184);
  pdf.setLineWidth(0.3);
  pdf.rect(margin, currentY, contentWidth, boxH, 'S');
  pdf.line(margin + leftW, currentY, margin + leftW, currentY + boxH);

  // Left: Customer Info
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 58, 95);
  pdf.text('PARTY / CUSTOMER DETAILS', margin + 3, currentY + 5);

  pdf.setFontSize(9);
  pdf.setTextColor(15, 23, 42);
  const accTag = khata.customer_account_number ? ` (A/C #${toPdfSafeText(khata.customer_account_number)})` : '';
  pdf.text(`${toPdfSafeText(khata.customer_name)}${accTag}`, margin + 3, currentY + 10.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(51, 65, 85);
  pdf.text(`Phone: ${toPdfSafeText(customer?.phone, '-')}`, margin + 3, currentY + 15);
  pdf.text(`Khata Title: ${toPdfSafeText(khata.title, 'Material Khata')}`, margin + 3, currentY + 19.5);
  pdf.text(addrLines, margin + 3, currentY + 24);

  // Right: Khata Financial Ledger Summary
  const rx = margin + leftW + 3;
  const rValX = margin + contentWidth - 3;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 58, 95);
  pdf.text('KHATA FINANCIAL SUMMARY', rx, currentY + 5);

  let ry = currentY + 10;
  const drawStat = (label: string, val: string, color: [number, number, number] = [15, 23, 42], bold = false) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(51, 65, 85);
    pdf.text(label, rx, ry);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(color[0], color[1], color[2]);
    pdf.text(val, rValX, ry, { align: 'right' });
    ry += 4.6;
  };

  if (khata.carried_forward_amount !== 0) {
    drawStat('Opening / Carried Fwd:', formatRs(khata.carried_forward_amount), [30, 58, 95]);
  }
  const totalDeposited = khata.initial_advance + khata.additional_advance;
  drawStat('Advance Deposited:', formatRs(totalDeposited), [6, 95, 70]);
  drawStat('Total Available Credit:', formatRs(khata.total_advance), [15, 23, 42]);
  drawStat('Total Billed / Used:', formatRs(khata.used_amount), [180, 83, 9]);

  const rem = khata.status === 'closed' && khata.closing_balance !== null && khata.closing_balance !== undefined
    ? khata.closing_balance
    : khata.remaining_amount;
  const remLabel = khata.status === 'closed'
    ? (khata.close_action === 'carried_forward' ? 'Carried Forward Balance:' : 'Closing / Written Off:')
    : rem < 0
    ? 'Overused / Due Balance:'
    : 'Remaining Khata Balance:';
  drawStat(remLabel, formatRs(rem), rem >= 0 ? [6, 95, 70] : [185, 28, 28], true);

  currentY += boxH + 5;

  // 4. Bills Under This Khata
  const sourceBills = (options.billsOverride ?? khata.bills ?? []).slice().sort((a, b) => {
    if (a.bill_date !== b.bill_date) return a.bill_date.localeCompare(b.bill_date);
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(30, 58, 95);
  pdf.text(`BILLS CHARGED TO THIS KHATA (${sourceBills.length})`, margin, currentY);
  currentY += 2.5;

  if (sourceBills.length === 0) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('No bills have been recorded under this Khata for the selected period.', margin, currentY + 4);
    currentY += 10;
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

    autoTable(pdf, {
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Sr.', 'Bill No.', 'Date', 'Material Items & Details', 'Bill Amount', 'Khata Bal. After']],
      body: billRows,
      theme: 'grid',
      styles: {
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [30, 58, 95],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 30, fontStyle: 'bold' },
        2: { cellWidth: 21, halign: 'center' },
        3: { cellWidth: 71 },
        4: { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
        5: { cellWidth: 27, halign: 'right' },
      },
      didParseCell: (data) => {
        if (data.row.index === billRows.length - 1) {
          data.cell.styles.fillColor = [224, 238, 251];
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    currentY = ((pdf as any).lastAutoTable?.finalY || currentY + 30) + 6;
  }

  // 5. Pre-decided Stock Allocation Table (if present)
  if (khata.stock_items && khata.stock_items.length > 0) {
    if (currentY > pdf.internal.pageSize.getHeight() - 45) {
      pdf.addPage();
      currentY = margin + 4;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(30, 58, 95);
    pdf.text('PRE-DECIDED KHATA STOCK ALLOCATION', margin, currentY);
    currentY += 2.5;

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
        isOpenQty ? 'Optional / Open' : `${st.allocated_quantity!.toLocaleString('en-IN')}`,
        `${st.used_quantity.toLocaleString('en-IN')}`,
        remQty === null ? '-' : `${remQty.toLocaleString('en-IN')}`,
      ];
    });

    autoTable(pdf, {
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Sr.', 'Material / Variant', 'Unit', 'Fixed Rate', 'Pre-decided Qty', 'Used Qty', 'Remaining Qty']],
      body: stockRows,
      theme: 'grid',
      styles: {
        lineColor: [148, 163, 184],
        lineWidth: 0.25,
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 60, fontStyle: 'bold' },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 24, halign: 'right' },
        4: { cellWidth: 24, halign: 'right' },
        5: { cellWidth: 22, halign: 'right' },
        6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      },
    });

    currentY = ((pdf as any).lastAutoTable?.finalY || currentY + 25) + 6;
  }

  // 6. Advance Deposits & Settlement Log
  const advanceTxs = (khata.transactions || []).filter(t => t.type !== 'bill_usage' && t.type !== 'bill_reversal');
  if (advanceTxs.length > 0) {
    if (currentY > pdf.internal.pageSize.getHeight() - 40) {
      pdf.addPage();
      currentY = margin + 4;
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(30, 58, 95);
    pdf.text('ADVANCE DEPOSITS & SETTLEMENT HISTORY', margin, currentY);
    currentY += 2.5;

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
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 22, halign: 'center' },
        1: { cellWidth: 34, fontStyle: 'bold' },
        2: { cellWidth: 26, halign: 'center' },
        3: { cellWidth: 74 },
        4: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
      },
    });

    currentY = ((pdf as any).lastAutoTable?.finalY || currentY + 25) + 6;
  }

  // 7. Closure Note & Footer
  if (khata.status === 'closed') {
    if (currentY > pdf.internal.pageSize.getHeight() - 25) {
      pdf.addPage();
      currentY = margin + 4;
    }
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(148, 163, 184);
    pdf.rect(margin, currentY, contentWidth, 12, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(30, 41, 59);
    const closureMsg = `Khata Closed on ${khata.end_date || '-'} (${toPdfSafeText(
      khata.close_action?.replace(/_/g, ' '),
      'Closed'
    )})${khata.close_notes ? ` - ${toPdfSafeText(khata.close_notes)}` : ''}`;
    pdf.text(closureMsg, margin + 3, currentY + 7.5);
    currentY += 16;
  }

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Generated by ${companyName}`, pageWidth / 2, Math.min(currentY + 4, pdf.internal.pageSize.getHeight() - 10), {
    align: 'center',
  });

  const blob = pdf.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { pdf, file, blob, fileName };
}

export async function shareOrDownloadKhataPdf(
  khata: Khata,
  options: KhataPdfOptions = {},
  onNotify?: (msg: string, type: 'success' | 'error' | 'info') => void
): Promise<void> {
  try {
    const { pdf, file, fileName } = generateKhataStatementPdf(khata, options);

    const canShareFiles =
      typeof navigator !== 'undefined' &&
      !!navigator.canShare &&
      !!navigator.share &&
      navigator.canShare({ files: [file] });

    if (canShareFiles) {
      try {
        await navigator.share({
          title: `Khata Statement ${khata.khata_number}`,
          text: `Khata Hisab for ${khata.customer_name} (${khata.khata_number}) • Remaining Balance: Rs. ${khata.remaining_amount.toLocaleString('en-IN')}`,
          files: [file],
        });
        if (onNotify) onNotify('Shared Khata PDF statement!', 'success');
        return;
      } catch (shareErr: any) {
        if (shareErr?.name === 'AbortError') return;
      }
    }

    pdf.save(fileName);
    if (onNotify) onNotify(`Khata Statement PDF downloaded (${fileName})!`, 'success');
  } catch (err: any) {
    if (onNotify) onNotify(err?.message || 'Failed to generate Khata PDF.', 'error');
    throw err;
  }
}

export function buildKhataWhatsAppShareUrl(khata: Khata, billsOverride?: Bill[]): string {
  const bills = billsOverride ?? khata.bills ?? [];
  const totalBilled = bills.reduce((s, b) => s + b.total_amount, 0);
  const rem =
    khata.status === 'closed' && khata.closing_balance !== null && khata.closing_balance !== undefined
      ? khata.closing_balance
      : khata.remaining_amount;

  const lines = [
    `*KHATA HISAB SUMMARY*`,
    `Party: ${khata.customer_name}${khata.customer_account_number ? ` (A/C #${khata.customer_account_number})` : ''}`,
    `Khata No: ${khata.khata_number} (${khata.status === 'active' ? 'Active' : 'Closed'})`,
    `Period: ${khata.start_date} to ${khata.end_date || 'Present'}`,
    `Total Advance Credit: Rs. ${khata.total_advance.toLocaleString('en-IN')}`,
    `Total Billed (${bills.length} bills): Rs. ${totalBilled.toLocaleString('en-IN')}`,
    `${rem >= 0 ? 'Remaining Balance' : 'Overused / Due'}: Rs. ${Math.abs(rem).toLocaleString('en-IN')}`,
  ];

  if (bills.length > 0) {
    lines.push('', '*Bills:*');
    bills.slice(0, 15).forEach((b, idx) => {
      lines.push(`${idx + 1}. ${b.bill_number} (${b.bill_date}) - Rs. ${b.total_amount.toLocaleString('en-IN')}`);
    });
    if (bills.length > 15) {
      lines.push(`...and ${bills.length - 15} more bills (see attached PDF).`);
    }
  }

  const rawPhone = (khata.customer?.phone || '').replace(/\D/g, '');
  const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
  const encoded = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
