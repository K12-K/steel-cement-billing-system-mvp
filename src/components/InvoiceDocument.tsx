import React, { forwardRef } from 'react';
import { Bill } from '../types';
import { numberToIndianRupeesWords } from '../utils/numberToWords';
import { useLanguage } from '../context/LanguageContext';

import { PaperSize } from '../utils/paperSize';
import { formatPdfDigits, formatPdfMoney, formatPdfNumber } from '../utils/gujaratiDigits';

interface InvoiceDocumentProps {
  bill: Bill;
  id?: string;
  className?: string;
  paperSize?: PaperSize;
}

export const InvoiceDocument = forwardRef<HTMLDivElement, InvoiceDocumentProps>(
  ({ bill, id = 'printable-invoice', className = '', paperSize = 'a4' }, ref) => {
    const isA5 = paperSize === 'a5';
    const { language, t, tPaymentStatus, tPaymentMode } = useLanguage();
    const settings = bill.settings;
    const showGstin = settings?.show_gstin_on_bills === true && Boolean(settings?.gstin?.trim());
    const showBank = settings?.show_bank_details_on_bills === true;
    const headerTitle = settings?.bill_header_title?.trim() || 'CASH MEMO';
    const companyName = settings?.company_name || 'Bhawani Steel & Cement Traders';

    const customerVillage = bill.customer_village?.trim() || '-';

    const firmAddress = [settings?.address, settings?.city, settings?.state]
      .filter(Boolean)
      .join(', ');

    const formatMoney = (val: number) => formatPdfMoney(val, language, 2);
    const fmtNum = (val: number) => formatPdfNumber(val, language);
    const fmtDigits = (val: string | number | null | undefined) => formatPdfDigits(val, language);

    const materialItems = bill.items || [];
    const laborRows =
      bill.labor_items && bill.labor_items.length > 0
        ? bill.labor_items
        : bill.labor_charges && bill.labor_charges > 0
          ? [
            {
              id: 'labor_summary',
              description: 'Labor Charges (Majuri)',
              quantity: 1,
              rate: bill.labor_charges,
              amount: bill.labor_charges,
            },
          ]
          : [];

    const amountInWords = numberToIndianRupeesWords(bill.total_amount, language);

    const showPaymentTrail =
      bill.payment_status === 'Partial Paid' &&
      bill.payment_source !== 'khata' &&
      (bill.payments || []).length > 0;
    const paymentTrail = showPaymentTrail
      ? [...(bill.payments || [])].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      : [];

    return (
      <div
        ref={ref}
        id={id}
        data-paper-size={paperSize}
        className={`bg-white text-slate-900 ${isA5
            ? 'p-3 sm:p-5 max-w-[560px] text-[11px]'
            : 'p-4 sm:p-7 md:p-10 max-w-4xl'
          } rounded-2xl shadow-2xl border border-slate-200 mx-auto print:p-0 print:border-none print:shadow-none print:max-w-full print:rounded-none print:text-black ${className}`}
      >
        {/* Top Navy Blue Banner (Matching Cash Memo PDF Format) */}
        <div className={`bg-[#1e3a5f] text-white text-center rounded-sm ${isA5 ? 'py-2 px-3' : 'py-3 px-4'}`}>
          <h1 className={`${isA5 ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'} font-black tracking-wide break-words`}>
            {companyName}
          </h1>
          {(firmAddress || settings?.phone) && (
            <p className={`${isA5 ? 'text-[9.5px]' : 'text-[11px]'} text-slate-200 mt-0.5 leading-snug`}>
              {[
                firmAddress + (settings?.pincode ? ` - ${fmtDigits(settings.pincode)}` : ''),
                settings?.phone ? `${language === 'gu' ? 'ફોન' : 'Ph'}: ${fmtDigits(settings.phone)}` : '',
              ]
                .filter(Boolean)
                .join('  •  ')}
            </p>
          )}
        </div>

        {/* Subtitle: CASH MEMO (and optional GSTIN ONLY if explicitly enabled in Profile Settings) */}
        <div className={`text-center ${isA5 ? 'py-1.5' : 'py-2.5'}`}>
          <div className={`${isA5 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-black uppercase tracking-wider text-slate-900`}>
            {headerTitle}
          </div>
          {showGstin && (
            <div className={`${isA5 ? 'text-[10px]' : 'text-xs'} font-bold text-slate-700 mt-0.5`}>
              GSTIN: <span className="font-mono tracking-wider">{settings?.gstin}</span>
            </div>
          )}
        </div>

        {/* Customer & Bill Info Grid (Bordered 3-Row Format) */}
        <div className={`border border-slate-400 ${isA5 ? 'text-[10.5px] mb-2.5' : 'text-xs mb-4'}`}>
          {/* Row 1: Bill No, Date, A/C No & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-slate-400">
            <div className="sm:col-span-4 px-3 py-2 border-b sm:border-b-0 sm:border-r border-slate-400 flex items-center gap-2">
              <span className="font-bold text-slate-700 shrink-0">{t('inv.billNo')}</span>
              <span className="font-mono font-black text-slate-950">{fmtDigits(bill.bill_number)}</span>
            </div>
            <div className="sm:col-span-4 px-3 py-2 border-b sm:border-b-0 sm:border-r border-slate-400 flex items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-700 mr-1.5">{t('inv.date')}</span>
                <span className="font-bold text-slate-950">{fmtDigits(bill.bill_date)}</span>
              </div>
              {bill.customer_account_number && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-mono text-[10px] font-bold">
                  {t('inv.accountNo')} #{fmtDigits(bill.customer_account_number)}
                </span>
              )}
            </div>
            <div className="sm:col-span-4 px-3 py-2 flex items-center justify-between sm:justify-end gap-2">
              <span className="text-[11px] font-semibold text-slate-600 sm:hidden">{t('common.status')}:</span>
              <span
                className={`inline-block font-bold uppercase px-2 py-0.5 rounded text-[10px] border ${bill.payment_source === 'khata'
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                    : bill.payment_status === 'Full Paid'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : bill.payment_status === 'Partial Paid'
                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                        : 'bg-rose-50 text-rose-800 border-rose-300'
                  }`}
              >
                {bill.payment_source === 'khata'
                  ? `${tPaymentStatus('Khata')}${bill.khata_number ? ` (${fmtDigits(bill.khata_number)})` : ''}`
                  : tPaymentStatus(bill.payment_status)}
              </span>
            </div>
          </div>

          {/* Row 2: Customer Name & Phone */}
          <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-slate-400">
            <div className="sm:col-span-7 px-3 py-2 border-b sm:border-b-0 sm:border-r border-slate-400 flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-700 shrink-0">{t('inv.customerName')}</span>
              <span className="font-black text-slate-950 break-words">{bill.customer_name}</span>
            </div>
            <div className="sm:col-span-5 px-3 py-2 flex items-center gap-2">
              <span className="font-bold text-slate-700 shrink-0">{t('inv.phone')}</span>
              <span className="font-semibold text-slate-900">{bill.customer_phone ? fmtDigits(bill.customer_phone) : '-'}</span>
            </div>
          </div>

          {/* Row 3: Village */}
          <div className="px-3 py-2 flex items-start gap-2">
            <span className="font-bold text-slate-700 shrink-0">{t('inv.village')}</span>
            <span className="text-slate-800 break-words">{customerVillage}</span>
          </div>

          {/* Optional Reminder / Remark Row (when present) */}
          {(bill.reminder_date || bill.notes || bill.reminder_note) && (
            <div className="px-3 py-1.5 border-t border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {bill.reminder_date && (
                <div className="text-amber-800 font-semibold">
                  {language === 'gu' ? 'યાદગીરી:' : 'Reminder:'} {fmtDigits(bill.reminder_date)}
                  {bill.reminder_time ? ` ${language === 'gu' ? 'સમય' : 'at'} ${fmtDigits(bill.reminder_time)}` : ''}
                  {bill.reminder_note ? ` (${bill.reminder_note})` : ''}
                </div>
              )}
              {bill.notes && (
                <div className="text-slate-600 italic">
                  {language === 'gu' ? 'નોંધ:' : 'Note:'} {bill.notes}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile Swipe Hint (hidden in print and excluded from PDF export) */}
        <div
          data-pdf-ignore="true"
          className="sm:hidden flex items-center justify-between text-[11px] text-slate-500 pb-1.5 font-medium select-none print:hidden"
        >
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1e3a5f] animate-pulse" />
            {t('common.swipeHint')}
          </span>
          <span className="text-[#1e3a5f] font-semibold text-[10px] bg-slate-100 px-2 py-0.5 rounded-full border border-slate-300">
            ↔
          </span>
        </div>

        {/* Items Table (Navy Blue Header, Bordered Grid) */}
        <div className={`overflow-x-auto print:overflow-visible ${isA5 ? 'mb-2.5' : '-mx-4 sm:mx-0 px-4 sm:px-0 mb-4'}`}>
          <div className="inline-block min-w-full align-middle">
            <table
              className={`w-full text-left border-collapse border border-slate-400 ${isA5 ? 'min-w-0 text-[10.5px]' : 'min-w-[540px] print:min-w-0 text-xs'
                }`}
            >
              <thead>
                <tr className={`bg-[#1e3a5f] text-white font-bold uppercase tracking-wider ${isA5 ? 'text-[9.5px]' : 'text-[11px]'}`}>
                  <th className={`${isA5 ? 'py-1.5 px-1.5 w-8' : 'py-2.5 px-2.5 w-12'} text-center border-r border-slate-300/40 whitespace-nowrap`}>
                    {t('inv.srNo')}
                  </th>
                  <th className={`${isA5 ? 'py-1.5 px-2' : 'py-2.5 px-3 min-w-[180px] print:min-w-0'} border-r border-slate-300/40`}>
                    {t('inv.itemDesc')}
                  </th>
                  <th className={`${isA5 ? 'py-1.5 px-1.5 w-20' : 'py-2.5 px-3 w-28'} text-center border-r border-slate-300/40 whitespace-nowrap`}>
                    {t('inv.qty')}
                  </th>
                  <th className={`${isA5 ? 'py-1.5 px-1.5 w-20' : 'py-2.5 px-3 w-28'} text-right border-r border-slate-300/40 whitespace-nowrap`}>
                    {t('inv.rate')}
                  </th>
                  <th className={`${isA5 ? 'py-1.5 px-1.5 w-22' : 'py-2.5 px-3 w-32'} text-right whitespace-nowrap`}>{t('inv.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {materialItems.map((item, index) => (
                  <tr
                    key={item.id}
                    className={`border-b border-slate-300 ${index % 2 === 1 ? 'bg-slate-50/90' : 'bg-white'}`}
                  >
                    <td className="py-2 px-2.5 text-center text-slate-700 font-semibold border-r border-slate-300">
                      {fmtDigits(index + 1)}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-300">
                      <span className="font-bold text-slate-900">{item.product_name_snapshot}</span>
                      {item.variant_name_snapshot && (
                        <span className="text-slate-600 text-[11px] ml-1.5">
                          ({item.variant_name_snapshot})
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center font-bold text-slate-900 border-r border-slate-300 whitespace-nowrap">
                      {fmtNum(item.quantity)} {item.unit}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-800 border-r border-slate-300 whitespace-nowrap">
                      {formatMoney(item.rate)}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-slate-950 whitespace-nowrap">
                      {formatMoney(item.total)}
                    </td>
                  </tr>
                ))}

                {laborRows.map((labor, lIdx) => {
                  const rowIndex = materialItems.length + lIdx;
                  return (
                    <tr
                      key={labor.id || `labor_${lIdx}`}
                      className={`border-b border-slate-300 ${rowIndex % 2 === 1 ? 'bg-amber-50/40' : 'bg-amber-50/20'}`}
                    >
                      <td className="py-2 px-2.5 text-center text-amber-800 font-semibold border-r border-slate-300">
                        {fmtDigits(rowIndex + 1)}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-300">
                        <span className="font-bold text-slate-900">{labor.description}</span>
                        <span className="ml-1.5 text-[10px] font-semibold uppercase px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded">
                          {language === 'gu' ? 'મજૂરી' : 'Majuri / Labor'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center font-bold text-slate-900 border-r border-slate-300 whitespace-nowrap">
                        {fmtNum(labor.quantity)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-800 border-r border-slate-300 whitespace-nowrap">
                        {formatMoney(labor.rate)}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-950 whitespace-nowrap">
                        {formatMoney(labor.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Summary Section: Amount in Words (Left) & Totals Breakdown (Right) */}
        <div className={`grid grid-cols-1 sm:grid-cols-12 border border-slate-400 ${isA5 ? 'text-[10.5px] mb-2.5' : 'text-xs mb-4'}`}>
          {/* Amount in Words + Paid / Pending Snapshot */}
          <div className="sm:col-span-6 p-3 border-b sm:border-b-0 sm:border-r border-slate-400 flex flex-col justify-between gap-3">
            <div>
              <span className="font-bold text-slate-800 block mb-1">{t('inv.amountInWords')}</span>
              <p className="text-slate-900 font-semibold leading-relaxed">{amountInWords}</p>
            </div>

            {bill.payment_source === 'khata' ? (
              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                <span className="text-indigo-800 font-bold">
                  {t('inv.khataSettledNote', { khata: fmtDigits(bill.khata_number || '') })}
                </span>
                {bill.khata_balance_after !== undefined && (
                  <span
                    className={`font-bold ${bill.khata_balance_after >= 0 ? 'text-emerald-800' : 'text-rose-700'
                      }`}
                  >
                    {t('inv.khataBalAfter')}: {formatMoney(bill.khata_balance_after)}
                  </span>
                )}
              </div>
            ) : (
              (bill.paid_amount > 0 || bill.pending_amount > 0) && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                  <span className="text-emerald-800 font-bold">
                    {t('inv.paidAmount')}: {formatMoney(bill.paid_amount)}
                  </span>
                  <span
                    className={`font-bold ${bill.pending_amount > 0 ? 'text-amber-800' : 'text-slate-500'
                      }`}
                  >
                    {t('inv.pendingBalance')}: {formatMoney(bill.pending_amount)}
                  </span>
                </div>
              )
            )}
          </div>

          {/* Totals Column */}
          <div className="sm:col-span-6">
            <div className="grid grid-cols-2 border-b border-slate-300">
              <div className="px-3 py-2 font-bold text-slate-800 border-r border-slate-300">
                {t('inv.totalAmount')}
              </div>
              <div className="px-3 py-2 text-right font-bold text-slate-900">
                {formatMoney(bill.subtotal)}
              </div>
            </div>

            {(bill.labor_charges || 0) > 0 && (
              <div className="grid grid-cols-2 border-b border-slate-300 bg-amber-50/40">
                <div className="px-3 py-2 font-bold text-amber-900 border-r border-slate-300">
                  + {t('inv.laborCharges')}
                </div>
                <div className="px-3 py-2 text-right font-bold text-amber-900">
                  +{formatMoney(bill.labor_charges || 0)}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 border-b border-slate-300">
              <div className="px-3 py-2 font-bold text-slate-800 border-r border-slate-300">
                {t('inv.discount')}
              </div>
              <div className="px-3 py-2 text-right font-bold text-emerald-700">
                {(bill.discount_amount || 0) > 0
                  ? `-${formatMoney(bill.discount_amount || 0)}`
                  : formatMoney(0)}
              </div>
            </div>

            <div className="grid grid-cols-2 bg-[#e0eefb]">
              <div className="px-3 py-2.5 font-black text-slate-950 border-r border-slate-300">
                {t('inv.finalBillAmount')}
              </div>
              <div className="px-3 py-2.5 text-right font-black text-slate-950 text-sm">
                {formatMoney(bill.total_amount)}
              </div>
            </div>
          </div>
        </div>

        {/* Payment Receipts Audit Trail (STRICTLY Partial Paid non-Khata bills only) */}
        {showPaymentTrail && (
          <div className="mb-4 border border-slate-400">
            <div className="bg-[#1e3a5f] text-white px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider">
                {t('inv.auditTitle')} ({fmtDigits(paymentTrail.length)})
              </span>
              <span className="text-[10px] font-semibold text-amber-200 uppercase tracking-wide">
                {tPaymentStatus('Partial Paid')}
              </span>
            </div>
            <div className="overflow-x-auto print:overflow-visible">
              <table className={`w-full text-left border-collapse ${isA5 ? 'min-w-0 text-[9.5px]' : 'min-w-[560px] print:min-w-0 text-[11px]'}`}>
                <thead>
                  <tr className={`bg-slate-100 text-slate-800 font-bold uppercase tracking-wider border-b border-slate-400 ${isA5 ? 'text-[8.5px]' : 'text-[10px]'}`}>
                    <th className="py-1.5 px-2 w-9 text-center border-r border-slate-300">{t('inv.srNo')}</th>
                    <th className="py-1.5 px-2.5 w-24 border-r border-slate-300 whitespace-nowrap">{t('common.date')}</th>
                    <th className="py-1.5 px-2.5 w-32 border-r border-slate-300 whitespace-nowrap">{t('inv.auditMode')}</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300">{t('inv.auditNote')}</th>
                    <th className="py-1.5 px-2.5 w-24 text-right border-r border-slate-300 whitespace-nowrap">{t('inv.auditPrevPaid')}</th>
                    <th className="py-1.5 px-2.5 w-26 text-right border-r border-slate-300 whitespace-nowrap">{t('inv.paidAmount')}</th>
                    <th className="py-1.5 px-2.5 w-28 text-right whitespace-nowrap">{t('inv.auditRem')}</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentTrail.map((p, idx) => (
                    <tr
                      key={p.id}
                      className={`border-b border-slate-300 ${idx % 2 === 1 ? 'bg-slate-50/90' : 'bg-white'}`}
                    >
                      <td className="py-1.5 px-2 text-center font-semibold text-slate-700 border-r border-slate-300">
                        {fmtDigits(idx + 1)}
                      </td>
                      <td className="py-1.5 px-2.5 font-medium text-slate-900 border-r border-slate-300 whitespace-nowrap">
                        {fmtDigits(p.payment_date)}
                      </td>
                      <td className="py-1.5 px-2.5 font-semibold text-slate-900 border-r border-slate-300 whitespace-nowrap">
                        {tPaymentMode(p.payment_mode)}
                      </td>
                      <td className="py-1.5 px-2.5 text-slate-700 border-r border-slate-300 break-words">
                        {[p.reference_number ? `Ref: ${p.reference_number}` : '', p.notes || '']
                          .filter(Boolean)
                          .join(' • ') || '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-right text-slate-700 border-r border-slate-300 whitespace-nowrap">
                        {formatMoney(p.previous_paid_amount)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-emerald-800 border-r border-slate-300 whitespace-nowrap">
                        +{formatMoney(p.amount)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-bold text-amber-900 whitespace-nowrap">
                        {formatMoney(p.remaining_amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#e0eefb] font-bold text-slate-950">
                    <td colSpan={5} className="py-1.5 px-2.5 text-right uppercase text-[10px] tracking-wide border-r border-slate-300">
                      {t('inv.paidAmount')} / {t('inv.pendingBalance')}:
                    </td>
                    <td className="py-1.5 px-2.5 text-right text-emerald-900 border-r border-slate-300 whitespace-nowrap">
                      {formatMoney(bill.paid_amount)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right text-amber-950 whitespace-nowrap">
                      {formatMoney(bill.pending_amount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Optional Bank Details (only shown if enabled in Profile Settings) */}
        {showBank && (
          <div className="mb-4 p-3 bg-slate-50 border border-slate-300 text-[11px] flex flex-wrap gap-x-6 gap-y-1">
            <span className="font-bold text-slate-800 uppercase">
              {language === 'gu' ? 'બેંક વિગતો:' : 'Bank Details:'}
            </span>
            <span>
              {language === 'gu' ? 'બેંક:' : 'Bank:'} <strong className="text-slate-900">{settings?.bank_name || '-'}</strong>
            </span>
            <span>
              {language === 'gu' ? 'ખાતા નં.:' : 'A/C No:'}{' '}
              <strong className="font-mono text-slate-900">{settings?.account_number ? fmtDigits(settings.account_number) : '-'}</strong>
            </span>
            <span>
              IFSC: <strong className="font-mono text-slate-900">{settings?.ifsc_code || '-'}</strong>
            </span>
            <span>
              {language === 'gu' ? 'શાખા:' : 'Branch:'} <strong className="text-slate-900">{settings?.branch || '-'}</strong>
            </span>
          </div>
        )}

        {/* Footer Grid: Terms / Note (Left) + Driver Signature & Seller Signature (Right) */}
        <div className={`grid grid-cols-1 sm:grid-cols-12 border border-slate-400 ${isA5 ? 'text-[10px]' : 'text-xs'}`}>
          <div className={`sm:col-span-6 ${isA5 ? 'p-2' : 'p-3'} border-b sm:border-b-0 sm:border-r border-slate-400 space-y-1`}>
            <span className="font-bold text-slate-800 block">{t('inv.termsNote')}</span>
            <pre className={`font-sans whitespace-pre-line text-slate-700 leading-relaxed ${isA5 ? 'text-[9.5px]' : 'text-[11px]'}`}>
              {settings?.terms_conditions ||
                'Goods once checked and taken away. Shop return terms apply.'}
            </pre>
          </div>

          <div className="sm:col-span-6 flex flex-col">
            <div className={`flex-1 ${isA5 ? 'min-h-[42px] px-2 py-1.5' : 'min-h-[54px] px-3 py-2'} border-b border-slate-400 flex flex-col justify-between items-center text-center`}>
              <span className={`font-bold text-slate-800 ${isA5 ? 'text-[10px]' : 'text-[11px]'}`}>{t('inv.driverSign')}</span>
              <span className="text-[10px] text-slate-400">&nbsp;</span>
            </div>
            <div className={`flex-1 ${isA5 ? 'min-h-[42px] px-2 py-1.5' : 'min-h-[54px] px-3 py-2'} flex flex-col justify-between items-center text-center`}>
              <span className={`font-bold text-slate-800 ${isA5 ? 'text-[10px]' : 'text-[11px]'}`}>
                {t('inv.sellerSign')}
              </span>
              <span className="text-[10px] text-slate-500">{companyName}</span>
            </div>
          </div>
        </div>

        {/* Bottom Centered Company Name Footer */}
        <div className={`text-center font-semibold text-slate-600 ${isA5 ? 'pt-2.5 text-[10px]' : 'pt-4 text-[11px]'}`}>
          {companyName}
        </div>
      </div>
    );
  }
);

InvoiceDocument.displayName = 'InvoiceDocument';
