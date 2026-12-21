import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  Plus,
  Edit3,
  Download,
  Share2,
  FilePlus2,
  Calendar,
  Package,
  Receipt,
  History,
  XCircle,
  RefreshCw,
  Trash2,
  X,
  IndianRupee,
  MessageCircle,
  Eye,
  Archive,
} from 'lucide-react';
import { Customer, Khata, Product, Bill } from '../types';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import {
  generateKhataStatementPdf,
  shareOrDownloadKhataPdf,
  buildKhataWhatsAppShareUrl,
} from '../utils/khataPdf';
import { PaperSizeToggle } from '../components/PaperSizeToggle';
import { PaperSize, normalizePaperSize } from '../utils/paperSize';

interface CustomerKhataProps {
  customerId: string;
  onNavigate: (view: string, id?: string) => void;
}

interface StockFormRow {
  productId: string;
  variant_id: string;
  allocated_quantity: string;
  rate: string;
  used_quantity?: number;
}

export const CustomerKhata: React.FC<CustomerKhataProps> = ({ customerId, onNavigate }) => {
  const { showToast } = useToast();
  const { t, tPaymentMode, tKhataTxType, tCloseAction, tServerMessage } = useLanguage();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [activeKhata, setActiveKhata] = useState<Khata | null>(null);
  const [pastKhatas, setPastKhatas] = useState<Khata[]>([]);
  const [selectedPastKhata, setSelectedPastKhata] = useState<Khata | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Bills date filter inside currently viewed Khata
  const [billFromDate, setBillFromDate] = useState<string>('');
  const [billToDate, setBillToDate] = useState<string>('');

  // Create / Edit Khata Modal
  const [isKhataFormOpen, setIsKhataFormOpen] = useState<boolean>(false);
  const [khataFormMode, setKhataFormMode] = useState<'create' | 'edit'>('create');
  const [formTitle, setFormTitle] = useState<string>('Material Khata');
  const [formStartDate, setFormStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formInitialAdvance, setFormInitialAdvance] = useState<string>('');
  const [formPaymentMode, setFormPaymentMode] = useState<string>('Cash');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formStocks, setFormStocks] = useState<StockFormRow[]>([]);
  const [savingKhataForm, setSavingKhataForm] = useState<boolean>(false);

  // Add Advance Deposit Modal
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState<boolean>(false);
  const [advAmount, setAdvAmount] = useState<string>('');
  const [advDate, setAdvDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [advMode, setAdvMode] = useState<string>('Cash');
  const [advNotes, setAdvNotes] = useState<string>('');
  const [savingAdvance, setSavingAdvance] = useState<boolean>(false);

  // Close / Write-off / Restart Modal
  const [isCloseModalOpen, setIsCloseModalOpen] = useState<boolean>(false);
  const [closeActionType, setCloseActionType] = useState<'close_only' | 'close_and_restart'>('close_and_restart');
  const [balanceDisposition, setBalanceDisposition] = useState<'carried_forward' | 'written_off' | 'settled_zero'>('carried_forward');
  const [closeDate, setCloseDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [closeNotes, setCloseNotes] = useState<string>('');
  const [newStartDate, setNewStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newTitle, setNewTitle] = useState<string>('Material Khata');
  const [newAdvance, setNewAdvance] = useState<string>('');
  const [newPaymentMode, setNewPaymentMode] = useState<string>('Cash');
  const [carryForwardStocks, setCarryForwardStocks] = useState<boolean>(true);
  const [newNotes, setNewNotes] = useState<string>('');
  const [savingClose, setSavingClose] = useState<boolean>(false);

  const [sharingPdf, setSharingPdf] = useState<boolean>(false);
  const [paperSize, setPaperSize] = useState<PaperSize>('a4');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [khataRes, prodRes] = await Promise.all([
        api.khatas.byCustomer(customerId),
        api.products.list(),
      ]);

      if (khataRes.success) {
        setCustomer(khataRes.customer);
        setActiveKhata(khataRes.active_khata);
        setPastKhatas(khataRes.past_khatas || []);
        const defaultShareSize =
          khataRes.active_khata?.settings?.default_share_paper_size ||
          khataRes.past_khatas?.[0]?.settings?.default_share_paper_size;
        if (defaultShareSize) {
          setPaperSize(normalizePaperSize(defaultShareSize, 'a4'));
        }
        setSelectedPastKhata(prev => {
          if (!prev) return null;
          return (khataRes.past_khatas || []).find(k => k.id === prev.id) || null;
        });
      }

      if (prodRes.success) {
        setProducts(prodRes.products.filter(p => p.status === 'active'));
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('khata.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  }, [customerId, showToast, t, tServerMessage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const viewedKhata = selectedPastKhata || activeKhata;

  const getFilteredBills = (khata: Khata | null): Bill[] => {
    if (!khata) return [];
    let list = khata.bills || [];
    if (billFromDate) list = list.filter(b => b.bill_date >= billFromDate);
    if (billToDate) list = list.filter(b => b.bill_date <= billToDate);
    return list;
  };

  const openCreateKhataModal = () => {
    setKhataFormMode('create');
    setFormTitle(t('khata.defaultTitle'));
    setFormStartDate(new Date().toISOString().split('T')[0]);
    setFormInitialAdvance('');
    setFormPaymentMode('Cash');
    setFormNotes('');

    const firstProd = products[0];
    const firstVar = firstProd?.variants[0];
    if (firstProd && firstVar) {
      setFormStocks([
        {
          productId: firstProd.id,
          variant_id: firstVar.id,
          allocated_quantity: '',
          rate: String(firstVar.price),
          used_quantity: 0,
        },
      ]);
    } else {
      setFormStocks([]);
    }
    setIsKhataFormOpen(true);
  };

  const openEditKhataModal = () => {
    if (!activeKhata) return;
    setKhataFormMode('edit');
    setFormTitle(activeKhata.title || t('khata.defaultTitle'));
    setFormStartDate(activeKhata.start_date);
    setFormNotes(activeKhata.notes || '');
    setFormStocks(
      (activeKhata.stock_items || []).map(st => ({
        productId: st.product_id,
        variant_id: st.variant_id,
        allocated_quantity:
          st.allocated_quantity === null || st.allocated_quantity === undefined
            ? ''
            : String(st.allocated_quantity),
        rate: String(st.rate),
        used_quantity: st.used_quantity,
      }))
    );
    setIsKhataFormOpen(true);
  };

  const handleAddStockRow = () => {
    const usedIds = new Set(formStocks.map(s => s.variant_id));
    for (const p of products) {
      for (const v of p.variants) {
        if (!usedIds.has(v.id)) {
          setFormStocks(prev => [
            ...prev,
            {
              productId: p.id,
              variant_id: v.id,
              allocated_quantity: '',
              rate: String(v.price),
              used_quantity: 0,
            },
          ]);
          return;
        }
      }
    }
    showToast(t('khata.allVariantsAdded'), 'info');
  };

  const handleStockProductChange = (idx: number, prodId: string) => {
    const prod = products.find(p => p.id === prodId);
    const firstVar = prod?.variants[0];
    if (!prod || !firstVar) return;
    setFormStocks(prev => {
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        productId: prod.id,
        variant_id: firstVar.id,
        rate: String(firstVar.price),
      };
      return next;
    });
  };

  const handleStockVariantChange = (idx: number, variantId: string) => {
    const row = formStocks[idx];
    const prod = products.find(p => p.id === row.productId);
    const variant = prod?.variants.find(v => v.id === variantId);
    if (!variant) return;
    setFormStocks(prev => {
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        variant_id: variant.id,
        rate: String(variant.price),
      };
      return next;
    });
  };

  const handleSaveKhataForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;

    const cleanedStocks = formStocks
      .filter(s => s.variant_id)
      .map(s => ({
        variant_id: s.variant_id,
        allocated_quantity:
          s.allocated_quantity.trim() === ''
            ? null
            : Math.max(0, parseFloat(s.allocated_quantity) || 0),
        rate: Math.max(0, parseFloat(s.rate) || 0),
      }));

    try {
      setSavingKhataForm(true);
      if (khataFormMode === 'create') {
        const res = await api.khatas.create({
          customer_id: customer.id,
          title: formTitle.trim() || t('khata.defaultTitle'),
          start_date: formStartDate,
          initial_advance: parseFloat(formInitialAdvance) || 0,
          payment_mode: formPaymentMode,
          stock_items: cleanedStocks,
          notes: formNotes.trim(),
        });
        if (res.success) {
          showToast(tServerMessage(res.message), 'success');
          setIsKhataFormOpen(false);
          setSelectedPastKhata(null);
          await loadData();
        }
      } else if (activeKhata) {
        const res = await api.khatas.update(activeKhata.id, {
          title: formTitle.trim() || t('khata.defaultTitle'),
          start_date: formStartDate,
          notes: formNotes.trim(),
          stock_items: cleanedStocks,
        });
        if (res.success) {
          showToast(tServerMessage(res.message), 'success');
          setIsKhataFormOpen(false);
          await loadData();
        }
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('khata.saveError'), 'error');
    } finally {
      setSavingKhataForm(false);
    }
  };

  const handleAddAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKhata) return;
    const amt = parseFloat(advAmount);
    if (isNaN(amt) || amt <= 0) {
      showToast(t('khata.invalidAdvAmount'), 'error');
      return;
    }

    try {
      setSavingAdvance(true);
      const res = await api.khatas.addAdvance(activeKhata.id, {
        amount: amt,
        date: advDate,
        payment_mode: advMode,
        notes: advNotes.trim(),
      });
      if (res.success) {
        showToast(tServerMessage(res.message), 'success');
        setIsAdvanceModalOpen(false);
        setAdvAmount('');
        setAdvNotes('');
        await loadData();
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('khata.advanceError'), 'error');
    } finally {
      setSavingAdvance(false);
    }
  };

  const openCloseModal = () => {
    if (!activeKhata) return;
    const today = new Date().toISOString().split('T')[0];
    setCloseActionType('close_and_restart');
    setBalanceDisposition(activeKhata.remaining_amount !== 0 ? 'carried_forward' : 'settled_zero');
    setCloseDate(today);
    setCloseNotes('');
    setNewStartDate(today);
    setNewTitle(activeKhata.title || t('khata.defaultTitle'));
    setNewAdvance('');
    setNewPaymentMode('Cash');
    setCarryForwardStocks(true);
    setNewNotes('');
    setIsCloseModalOpen(true);
  };

  const handleCloseKhataSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKhata) return;

    const effectiveDisposition =
      closeActionType === 'close_only' && balanceDisposition === 'carried_forward'
        ? 'written_off'
        : balanceDisposition;

    try {
      setSavingClose(true);
      const res = await api.khatas.close(activeKhata.id, {
        action: closeActionType,
        close_action: effectiveDisposition,
        close_date: closeDate,
        close_notes: closeNotes.trim(),
        new_start_date: closeActionType === 'close_and_restart' ? newStartDate : undefined,
        new_title: closeActionType === 'close_and_restart' ? newTitle.trim() : undefined,
        new_advance: closeActionType === 'close_and_restart' ? parseFloat(newAdvance) || 0 : undefined,
        new_payment_mode: closeActionType === 'close_and_restart' ? newPaymentMode : undefined,
        carry_forward_stocks: closeActionType === 'close_and_restart' ? carryForwardStocks : undefined,
        new_notes: closeActionType === 'close_and_restart' ? newNotes.trim() : undefined,
      });

      if (res.success) {
        showToast(tServerMessage(res.message), 'success');
        setIsCloseModalOpen(false);
        setSelectedPastKhata(null);
        await loadData();
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('khata.closeError'), 'error');
    } finally {
      setSavingClose(false);
    }
  };

  const handleDownloadKhataPdf = (khata: Khata) => {
    try {
      const filteredBills = getFilteredBills(khata);
      const { pdf, fileName } = generateKhataStatementPdf(khata, {
        billsOverride: filteredBills,
        fromDate: billFromDate || undefined,
        toDate: billToDate || undefined,
        paperSize,
      });
      pdf.save(fileName);
      showToast(t('khata.pdfDownloaded', { file: fileName }), 'success');
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('khata.pdfError'), 'error');
    }
  };

  const handleShareKhataPdf = async (khata: Khata) => {
    try {
      setSharingPdf(true);
      const filteredBills = getFilteredBills(khata);
      await shareOrDownloadKhataPdf(
        khata,
        {
          billsOverride: filteredBills,
          fromDate: billFromDate || undefined,
          toDate: billToDate || undefined,
          paperSize,
        },
        (msg, type) => showToast(tServerMessage(msg), type)
      );
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('khata.pdfError'), 'error');
    } finally {
      setSharingPdf(false);
    }
  };

  if (loading || !customer) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-3 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
        <p className="mt-3 text-xs text-slate-400">{t('khata.loadingLedger')}</p>
      </div>
    );
  }

  const filteredBills = getFilteredBills(viewedKhata);
  const filteredBillsTotal = filteredBills.reduce((s, b) => s + b.total_amount, 0);
  const waShareUrl = viewedKhata ? buildKhataWhatsAppShareUrl(viewedKhata, filteredBills) : '#';

  const getBalanceTone = (rem: number) => {
    if (rem > 0) return 'text-emerald-400';
    if (rem < 0) return 'text-rose-400';
    return 'text-slate-300';
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 bg-slate-900 rounded-2xl border border-slate-800 shadow-xl">
        <div className="flex items-start gap-3">
          <button
            onClick={() => onNavigate('customers')}
            className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800 hover:bg-slate-700 transition-colors shrink-0"
            title={t('khata.backToCustomers')}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <BookOpenCheck className="w-5 h-5 text-amber-500" />
              <h2 className="text-xl font-bold text-white tracking-tight">
                {customer.name} • {t('khata.khataBookSuffix')}
              </h2>
              {customer.account_number && (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 font-mono text-xs font-bold text-amber-300">
                  A/C #{customer.account_number}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {t('khata.phoneVillage', { phone: customer.phone || '-', village: customer.village || '-' })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => loadData()}
            className="p-2.5 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            title={t('common.refresh')}
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => onNavigate('create-bill', customer.id)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-lg shadow-amber-950/50 transition-colors"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>{t('khata.createBillForCust')}</span>
          </button>

          {!activeKhata && (
            <button
              onClick={openCreateKhataModal}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-950/50 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t('khata.startNewKhata')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Archived Viewing Banner */}
      {selectedPastKhata && (
        <div className="p-4 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-indigo-200">
            <Archive className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>
              {t('khata.viewingArchived')} <strong>{selectedPastKhata.khata_number}</strong> ({selectedPastKhata.start_date} {t('khata.toWord')} {selectedPastKhata.end_date || '-'})
            </span>
          </div>
          <button
            onClick={() => {
              setSelectedPastKhata(null);
              setBillFromDate('');
              setBillToDate('');
            }}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold self-start sm:self-auto"
          >
            {activeKhata ? t('khata.returnToActive') : t('khata.closePastView')}
          </button>
        </div>
      )}

      {/* Main Viewed Khata Section */}
      {!viewedKhata ? (
        <div className="p-10 text-center bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
          <BookOpenCheck className="w-12 h-12 text-amber-500/60 mx-auto" />
          <h3 className="text-base font-bold text-white">{t('khata.noActiveForCustomer', { name: customer.name })}</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {t('khata.noActiveHint')}
          </p>
          <button
            onClick={openCreateKhataModal}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg"
          >
            {t('khata.openCustomerKhata')}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Khata Status & Action Strip */}
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/30 font-mono font-bold text-amber-300 text-xs">
                    {viewedKhata.khata_number}
                  </span>
                  <h3 className="text-base font-bold text-white">{viewedKhata.title}</h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${viewedKhata.status === 'active'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                  >
                    {viewedKhata.status === 'active'
                      ? t('khata.activeKhata')
                      : `${t('common.closed')} (${viewedKhata.close_action ? tCloseAction(viewedKhata.close_action) : t('khata.overStatus')})`}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    {t('khata.startDate')}: <strong className="text-slate-200">{viewedKhata.start_date}</strong>
                  </span>
                  {viewedKhata.end_date && (
                    <span>
                      • {t('khata.endDate')}: <strong className="text-slate-200">{viewedKhata.end_date}</strong>
                    </span>
                  )}
                  {viewedKhata.notes && <span>• {viewedKhata.notes}</span>}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                {viewedKhata.status === 'active' && (
                  <>
                    <button
                      onClick={() => {
                        setAdvAmount('');
                        setAdvDate(new Date().toISOString().split('T')[0]);
                        setAdvMode('Cash');
                        setAdvNotes('');
                        setIsAdvanceModalOpen(true);
                      }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('khata.addAdvance')}</span>
                    </button>

                    <button
                      onClick={openEditKhataModal}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                      <span>{t('khata.editKhata')}</span>
                    </button>

                    <button
                      onClick={openCloseModal}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{t('khata.closeRestart')}</span>
                    </button>
                  </>
                )}

                <PaperSizeToggle value={paperSize} onChange={setPaperSize} />

                <button
                  onClick={() => handleShareKhataPdf(viewedKhata)}
                  disabled={sharingPdf}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-md transition-colors disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{sharingPdf ? t('common.generatingPdf') : t('khata.shareHisabPdf')}</span>
                </button>

                <button
                  onClick={() => handleDownloadKhataPdf(viewedKhata)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>PDF</span>
                </button>

                <a
                  href={waShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                  title={t('khata.whatsappTitle')}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>

            {/* 4 Financial KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 bg-slate-950/70 rounded-xl border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {t('khata.advanceOpeningCredit')}
                </span>
                <div className="text-xl font-black text-white mt-1">
                  ₹{viewedKhata.total_advance.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 space-x-2">
                  <span>{t('khata.initLabel', { amt: viewedKhata.initial_advance.toLocaleString('en-IN') })}</span>
                  {viewedKhata.additional_advance > 0 && (
                    <span>{t('khata.topUpLabel', { amt: viewedKhata.additional_advance.toLocaleString('en-IN') })}</span>
                  )}
                  {viewedKhata.carried_forward_amount !== 0 && (
                    <span className="text-amber-300">
                      {t('khata.carryFwdLabel', { amt: viewedKhata.carried_forward_amount.toLocaleString('en-IN') })}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 bg-slate-950/70 rounded-xl border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                  {t('khata.usedAmount')}
                </span>
                <div className="text-xl font-black text-amber-300 mt-1">
                  ₹{viewedKhata.used_amount.toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {t('khata.acrossBills', { count: (viewedKhata.bills || []).length })}
                </div>
              </div>

              <div className="p-4 bg-slate-950/70 rounded-xl border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {viewedKhata.status === 'closed'
                    ? t('khata.closingBalance')
                    : viewedKhata.remaining_amount < 0
                      ? t('khata.overusedFromParty')
                      : t('khata.remainingBalance')}
                </span>
                <div className={`text-xl font-black mt-1 ${getBalanceTone(viewedKhata.remaining_amount)}`}>
                  {viewedKhata.remaining_amount < 0 ? '-' : ''}₹
                  {Math.abs(viewedKhata.remaining_amount).toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {viewedKhata.status === 'closed'
                    ? viewedKhata.close_action === 'carried_forward'
                      ? t('khata.carriedToNext')
                      : t('khata.writtenOffLabel', { amt: Math.abs(viewedKhata.written_off_amount || 0).toLocaleString('en-IN') })
                    : viewedKhata.remaining_amount > 0
                      ? t('khata.creditForBilling')
                      : viewedKhata.remaining_amount < 0
                        ? t('khata.exceededAdvance')
                        : t('khata.fullyBalanced')}
                </div>
              </div>

              <div className="p-4 bg-slate-950/70 rounded-xl border border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {t('khata.preDecidedStock')}
                </span>
                <div className="text-xl font-black text-white mt-1">
                  {(viewedKhata.stock_items || []).length}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {viewedKhata.status === 'active'
                    ? t('khata.editableQuota')
                    : t('khata.closedOn', { date: viewedKhata.end_date || '-' })}
                </div>
              </div>
            </div>
          </div>

          {/* Pre-decided Stocks Section */}
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-400" />
                  {t('khata.preDecidedStock')} ({(viewedKhata.stock_items || []).length})
                </h3>
                <p className="text-xs text-slate-400">
                  {t('khata.preDecidedHint')}
                </p>
              </div>
              {viewedKhata.status === 'active' && (
                <button
                  onClick={openEditKhataModal}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t('khata.editStocksBtn')}</span>
                </button>
              )}
            </div>

            {(viewedKhata.stock_items || []).length === 0 ? (
              <div className="p-6 text-center bg-slate-950/50 border border-dashed border-slate-800 rounded-xl text-xs text-slate-400">
                {t('khata.noStockItems')}{' '}
                {viewedKhata.status === 'active' && (
                  <button onClick={openEditKhataModal} className="text-amber-400 underline font-semibold ml-1">
                    {t('khata.addPreDecidedLink')}
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <th className="py-2.5 px-3">{t('khata.productVariant')}</th>
                      <th className="py-2.5 px-3 text-right">{t('khata.preDecidedRate')}</th>
                      <th className="py-2.5 px-3 text-right">{t('khata.allocated')}</th>
                      <th className="py-2.5 px-3 text-right">{t('khata.used')}</th>
                      <th className="py-2.5 px-3 text-right">{t('khata.left')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {viewedKhata.stock_items.map(st => {
                      const isOpenQty =
                        st.allocated_quantity === null || st.allocated_quantity === undefined;
                      const remQty = isOpenQty
                        ? null
                        : Math.round((st.allocated_quantity! - st.used_quantity) * 100) / 100;
                      return (
                        <tr key={st.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-white">{st.product_name}</div>
                            <div className="text-[11px] text-slate-400">
                              {st.variant_name} ({st.unit})
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-300 whitespace-nowrap">
                            ₹{st.rate.toLocaleString('en-IN')} / {st.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-white whitespace-nowrap">
                            {isOpenQty ? (
                              <span className="text-slate-400 font-normal italic">{t('khata.openOptional')}</span>
                            ) : (
                              `${st.allocated_quantity!.toLocaleString('en-IN')} ${st.unit}`
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-amber-300 whitespace-nowrap">
                            {st.used_quantity.toLocaleString('en-IN')} {st.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {remQty === null ? (
                              <span className="font-semibold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300">
                                {t('khata.openRateFixed')}
                              </span>
                            ) : (
                              <span
                                className={`font-bold px-2 py-0.5 rounded ${remQty > 0
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : remQty < 0
                                      ? 'bg-rose-500/15 text-rose-300'
                                      : 'bg-slate-800 text-slate-300'
                                  }`}
                              >
                                {remQty.toLocaleString('en-IN')} {st.unit}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bills Charged to This Khata */}
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-amber-400" />
                  {t('khata.billsInKhata')} {viewedKhata.khata_number} ({filteredBills.length})
                </h3>
                <p className="text-xs text-slate-400">
                  {t('khata.billsSince', { date: viewedKhata.start_date })}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="date"
                  value={billFromDate}
                  onChange={e => setBillFromDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  title={t('roz.fromDate')}
                />
                <span className="text-slate-500 text-xs">{t('khata.toWord')}</span>
                <input
                  type="date"
                  value={billToDate}
                  onChange={e => setBillToDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  title={t('roz.toDate')}
                />
                {(billFromDate || billToDate) && (
                  <button
                    onClick={() => {
                      setBillFromDate('');
                      setBillToDate('');
                    }}
                    className="text-xs text-amber-400 underline"
                  >
                    {t('khata.clearBtn')}
                  </button>
                )}
              </div>
            </div>

            {filteredBills.length === 0 ? (
              <div className="p-8 text-center bg-slate-950/50 border border-slate-800 rounded-xl text-xs text-slate-400">
                {billFromDate || billToDate ? t('khata.noBillsInRange') : t('khata.noBillsInKhata')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[650px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <th className="py-2.5 px-3">{t('common.billNo')}</th>
                      <th className="py-2.5 px-3">{t('common.date')}</th>
                      <th className="py-2.5 px-3">{t('khata.materialItemsCol')}</th>
                      <th className="py-2.5 px-3 text-right">{t('khata.billAmountCol')}</th>
                      <th className="py-2.5 px-3 text-right">{t('khata.khataBalAfterCol')}</th>
                      <th className="py-2.5 px-3 text-right">{t('common.view')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredBills.map(b => {
                      const itemsLabel = (b.items || [])
                        .map(it => `${it.quantity} ${it.unit} ${it.variant_name_snapshot}`)
                        .join(', ');
                      return (
                        <tr key={b.id} className="hover:bg-slate-800/30">
                          <td className="py-2.5 px-3 font-mono font-bold text-white whitespace-nowrap">
                            <button
                              onClick={() => onNavigate('bill-detail', b.id)}
                              className="hover:text-amber-400 transition-colors"
                            >
                              {b.bill_number}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{b.bill_date}</td>
                          <td className="py-2.5 px-3 text-slate-300 max-w-md">
                            <div className="truncate" title={itemsLabel}>
                              {itemsLabel || b.items_summary || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-white whitespace-nowrap">
                            ₹{b.total_amount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                            {b.khata_balance_after !== undefined ? (
                              <span className={getBalanceTone(b.khata_balance_after)}>
                                {b.khata_balance_after < 0 ? '-' : ''}₹
                                {Math.abs(b.khata_balance_after).toLocaleString('en-IN')}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              onClick={() => onNavigate('bill-detail', b.id)}
                              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
                              title={t('khata.openInvoiceTitle')}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-700 bg-slate-950/60 font-bold">
                      <td colSpan={3} className="py-2.5 px-3 text-slate-300">
                        {t('khata.totalBillsFooter', { count: filteredBills.length })}
                      </td>
                      <td className="py-2.5 px-3 text-right text-amber-300">
                        ₹{filteredBillsTotal.toLocaleString('en-IN')}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Khata Transactions / Advance Ledger */}
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-emerald-400" />
              {t('khata.transactionsLog')} ({(viewedKhata.transactions || []).length})
            </h3>

            {(viewedKhata.transactions || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {t('khata.noTransactions')}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <th className="py-2 px-3">{t('common.date')}</th>
                      <th className="py-2 px-3">{t('roz.entryType')}</th>
                      <th className="py-2 px-3">{t('roz.particularsNotesCol')}</th>
                      <th className="py-2 px-3 text-right">{t('common.amount')}</th>
                      <th className="py-2 px-3 text-right">{t('khata.balanceAfter')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(viewedKhata.transactions || []).map(tx => (
                      <tr key={tx.id} className="hover:bg-slate-800/30">
                        <td className="py-2 px-3 text-slate-300 whitespace-nowrap">{tx.date}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold uppercase">
                            {tKhataTxType(tx.type)}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-300">
                          {tx.notes || '-'}
                          {tx.payment_mode && tx.payment_mode !== 'Khata' && (
                            <span className="ml-2 text-[10px] text-slate-500">({tPaymentMode(tx.payment_mode)})</span>
                          )}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold whitespace-nowrap ${tx.amount >= 0 ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                        >
                          {tx.amount >= 0 ? '+' : '-'}₹{Math.abs(tx.amount).toLocaleString('en-IN')}
                        </td>
                        <td className={`py-2 px-3 text-right font-semibold whitespace-nowrap ${getBalanceTone(tx.balance_after)}`}>
                          {tx.balance_after < 0 ? '-' : ''}₹{Math.abs(tx.balance_after).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Past / Closed Khatas Archive (2-3+ Months Old History) */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Archive className="w-4 h-4 text-indigo-400" />
            {t('khata.pastArchiveTitle')} ({pastKhatas.length})
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {t('khata.pastArchiveSub')}
          </p>
        </div>

        {pastKhatas.length === 0 ? (
          <div className="p-6 text-center bg-slate-950/40 border border-slate-800 rounded-xl text-xs text-slate-500">
            {t('khata.noClosedArchive')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pastKhatas.map(pk => {
              const isSelected = selectedPastKhata?.id === pk.id;
              const closingBal = pk.closing_balance ?? pk.remaining_amount;
              return (
                <div
                  key={pk.id}
                  className={`p-4 rounded-xl border transition-all ${isSelected
                      ? 'bg-indigo-950/30 border-indigo-500/60'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs text-amber-300">
                          {pk.khata_number}
                        </span>
                        <span className="text-xs font-bold text-white">{pk.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {pk.start_date} &rarr; {pk.end_date || '-'} • {t('khata.acrossBills', { count: (pk.bills || []).length })}
                      </div>
                    </div>

                    <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 uppercase">
                      {pk.close_action ? tCloseAction(pk.close_action) : t('common.closed')}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800/80 text-[11px]">
                    <div>
                      <span className="text-slate-500 block">{t('khata.initialAdvance')}</span>
                      <span className="font-bold text-slate-200">₹{pk.total_advance.toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('khata.used')}</span>
                      <span className="font-bold text-amber-300">₹{pk.used_amount.toLocaleString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('khata.closingBalance')}</span>
                      <span className={`font-bold ${getBalanceTone(closingBal)}`}>
                        {closingBal < 0 ? '-' : ''}₹{Math.abs(closingBal).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {pk.close_notes && (
                    <div className="text-[11px] text-slate-400 mt-2 italic">{t('khata.notePrefix')} {pk.close_notes}</div>
                  )}

                  <div className="flex items-center justify-end gap-2 mt-3">
                    <button
                      onClick={() => handleShareKhataPdf(pk)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>{t('khata.sharePdf')}</span>
                    </button>
                    <button
                      onClick={() => {
                        setSelectedPastKhata(pk);
                        setBillFromDate('');
                        setBillToDate('');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold"
                    >
                      {isSelected ? t('khata.viewingNow') : t('khata.viewHisabBills')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL 1: Create / Edit Khata & Pre-decided Stocks */}
      {isKhataFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-6">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
              <div>
                <h3 className="text-base font-bold text-white">
                  {khataFormMode === 'create'
                    ? t('khata.modalNewFor', { name: customer.name })
                    : t('khata.editStocksModalTitle')}
                </h3>
                <p className="text-xs text-slate-400">
                  {t('khata.preDecidedModalSub')}
                </p>
              </div>
              <button
                onClick={() => setIsKhataFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveKhataForm} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    {t('khata.khataTitle')}
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={e => setFormTitle(e.target.value)}
                    placeholder={t('khata.khataTitlePlaceholder')}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    {t('khata.startDate')}
                  </label>
                  <input
                    type="date"
                    value={formStartDate}
                    onChange={e => setFormStartDate(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-hidden focus:border-amber-500"
                    required
                  />
                </div>
              </div>

              {khataFormMode === 'create' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-950/70 border border-slate-800 rounded-xl">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-300 uppercase tracking-wider mb-1.5">
                      {t('khata.advanceAmount')}
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-sm text-slate-400">₹</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={formInitialAdvance}
                        onChange={e => setFormInitialAdvance(e.target.value)}
                        placeholder="100000"
                        className="w-full pl-8 pr-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm font-bold text-emerald-400 focus:outline-hidden focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                      {t('bill.paymentModeLabel')}
                    </label>
                    <select
                      value={formPaymentMode}
                      onChange={e => setFormPaymentMode(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white focus:outline-hidden focus:border-amber-500"
                    >
                      <option value="Cash">{tPaymentMode('Cash')}</option>
                      <option value="UPI">{tPaymentMode('UPI')}</option>
                      <option value="Bank Transfer/NEFT">{tPaymentMode('Bank Transfer/NEFT')}</option>
                      <option value="Cheque">{tPaymentMode('Cheque')}</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Pre-decided Stock Items Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    {t('khata.stockItemsSection')}
                  </label>
                  <button
                    type="button"
                    onClick={handleAddStockRow}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('khata.addStockItem')}</span>
                  </button>
                </div>

                {formStocks.length === 0 ? (
                  <div className="p-4 text-center bg-slate-950/60 border border-dashed border-slate-800 rounded-xl text-xs text-slate-400">
                    {t('khata.noStockRowsHint')}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {formStocks.map((row, idx) => {
                      const prod = products.find(p => p.id === row.productId);
                      const variants = prod?.variants || [];
                      const currentVar = variants.find(v => v.id === row.variant_id);
                      const hasUsed = (row.used_quantity || 0) > 0;

                      return (
                        <div
                          key={idx}
                          className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                        >
                          <div className="sm:col-span-4">
                            <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-1">
                              {t('bill.selectProduct')}
                            </label>
                            <select
                              value={row.productId}
                              disabled={hasUsed}
                              onChange={e => handleStockProductChange(idx, e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white disabled:opacity-60"
                            >
                              {products.map(p => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-1">
                              {t('bill.selectVariant')}
                            </label>
                            <select
                              value={row.variant_id}
                              disabled={hasUsed}
                              onChange={e => handleStockVariantChange(idx, e.target.value)}
                              className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white disabled:opacity-60"
                            >
                              {variants.map(v => (
                                <option key={v.id} value={v.id}>
                                  {v.variant_name} ({v.unit})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-1">
                              {t('khata.qtyOptLabel', { unit: currentVar?.unit || '' })}
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={row.allocated_quantity}
                              onChange={e => {
                                const val = e.target.value;
                                setFormStocks(prev => {
                                  const next = [...prev];
                                  next[idx] = { ...next[idx], allocated_quantity: val };
                                  return next;
                                });
                              }}
                              placeholder={t('khata.optionalPlaceholder')}
                              className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-bold text-white placeholder-slate-500"
                            />
                            {hasUsed && (
                              <span className="text-[10px] text-amber-400 block mt-0.5">
                                {t('khata.usedInline')} {row.used_quantity}
                              </span>
                            )}
                          </div>

                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-1">
                              {t('common.rate')} (₹)
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={row.rate}
                              onChange={e => {
                                const val = e.target.value;
                                setFormStocks(prev => {
                                  const next = [...prev];
                                  next[idx] = { ...next[idx], rate: val };
                                  return next;
                                });
                              }}
                              className="w-full px-2.5 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs font-bold text-white"
                            />
                          </div>

                          <div className="sm:col-span-1 flex justify-end sm:pt-4">
                            <button
                              type="button"
                              disabled={hasUsed}
                              onClick={() => setFormStocks(prev => prev.filter((_, i) => i !== idx))}
                              className="p-2 text-slate-500 hover:text-rose-400 rounded-lg disabled:opacity-30"
                              title={hasUsed ? t('khata.alreadyUsedNote') : t('bill.removeItem')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  {t('common.notes')} ({t('common.optional')})
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={e => setFormNotes(e.target.value)}
                  placeholder={t('khata.agreementNotePlaceholder')}
                  className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsKhataFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingKhataForm}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingKhataForm
                    ? t('common.saving')
                    : khataFormMode === 'create'
                      ? t('khata.createKhataBtn')
                      : t('khata.saveChangesBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add Advance Deposit */}
      {isAdvanceModalOpen && activeKhata && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-emerald-400" />
                {t('khata.addAdvanceSub', { khataNo: activeKhata.khata_number })}
              </h3>
              <button
                onClick={() => setIsAdvanceModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddAdvanceSubmit} className="p-6 space-y-4">
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex justify-between text-xs">
                <span className="text-slate-400">{t('bill.currentBalance')}</span>
                <span className={`font-bold ${getBalanceTone(activeKhata.remaining_amount)}`}>
                  {activeKhata.remaining_amount < 0 ? '-' : ''}₹
                  {Math.abs(activeKhata.remaining_amount).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  {t('khata.advDepositLabel')} *
                </label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  required
                  value={advAmount}
                  onChange={e => setAdvAmount(e.target.value)}
                  placeholder={t('khata.enterAmountPlaceholder')}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-bold text-emerald-400 focus:outline-hidden focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    {t('common.date')}
                  </label>
                  <input
                    type="date"
                    value={advDate}
                    onChange={e => setAdvDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    {t('common.mode')}
                  </label>
                  <select
                    value={advMode}
                    onChange={e => setAdvMode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  >
                    <option value="Cash">{tPaymentMode('Cash')}</option>
                    <option value="UPI">{tPaymentMode('UPI')}</option>
                    <option value="Bank Transfer/NEFT">{tPaymentMode('Bank Transfer/NEFT')}</option>
                    <option value="Cheque">{tPaymentMode('Cheque')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                  {t('common.notes')} ({t('common.optional')})
                </label>
                <input
                  type="text"
                  value={advNotes}
                  onChange={e => setAdvNotes(e.target.value)}
                  placeholder={t('khata.defaultAdvanceNote')}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAdvanceModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingAdvance}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingAdvance ? t('common.saving') : t('khata.addAdvanceBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Write Off / Close / Start New Khata from New Date */}
      {isCloseModalOpen && activeKhata && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-6">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/40">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-rose-400" />
                  {t('khata.modalCloseTitle')}
                </h3>
                <p className="text-xs text-slate-400">
                  {t('khata.closeSubtitle', { khataNo: activeKhata.khata_number })}
                </p>
              </div>
              <button
                onClick={() => setIsCloseModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCloseKhataSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Current Remaining Snapshot */}
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase font-bold text-slate-400 block">
                    {t('khata.remainingBalance')}
                  </span>
                  <span className="text-xs text-slate-400">
                    {t('khata.usedOfTotal', {
                      used: activeKhata.used_amount.toLocaleString('en-IN'),
                      total: activeKhata.total_advance.toLocaleString('en-IN'),
                    })}
                  </span>
                </div>
                <span className={`text-xl font-black ${getBalanceTone(activeKhata.remaining_amount)}`}>
                  {activeKhata.remaining_amount < 0 ? '-' : ''}₹
                  {Math.abs(activeKhata.remaining_amount).toLocaleString('en-IN')}
                </span>
              </div>

              {/* Action Choice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCloseActionType('close_and_restart');
                    setBalanceDisposition(activeKhata.remaining_amount !== 0 ? 'carried_forward' : 'settled_zero');
                  }}
                  className={`p-3 rounded-xl border text-left transition-all ${closeActionType === 'close_and_restart'
                      ? 'bg-amber-600/20 border-amber-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                >
                  <div className="text-xs font-bold">{t('khata.actionCloseRestart')}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    {t('khata.closeRestartDesc')}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCloseActionType('close_only');
                    setBalanceDisposition('written_off');
                  }}
                  className={`p-3 rounded-xl border text-left transition-all ${closeActionType === 'close_only'
                      ? 'bg-rose-600/20 border-rose-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                >
                  <div className="text-xs font-bold">{t('khata.actionCloseOnly')}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    {t('khata.closeOnlyDesc')}
                  </div>
                </button>
              </div>

              {/* Remaining Money Handling */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
                  {t('khata.balanceHandling')} (₹{Math.abs(activeKhata.remaining_amount).toLocaleString('en-IN')})
                </label>

                {closeActionType === 'close_and_restart' && (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      name="disposition"
                      checked={balanceDisposition === 'carried_forward'}
                      onChange={() => setBalanceDisposition('carried_forward')}
                      className="mt-0.5 text-amber-500"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-emerald-300">
                        {t('khata.carryForwardOption')}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {t('khata.carryFwdDesc', {
                          amt: `${activeKhata.remaining_amount >= 0 ? '+' : '-'}₹${Math.abs(activeKhata.remaining_amount).toLocaleString('en-IN')}`,
                          date: newStartDate,
                        })}
                      </div>
                    </div>
                  </label>
                )}

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="disposition"
                    checked={balanceDisposition === 'written_off'}
                    onChange={() => setBalanceDisposition('written_off')}
                    className="mt-0.5 text-amber-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-amber-300">
                      {t('khata.writeOffOption')}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {t('khata.writeOffDesc', {
                        amt: Math.abs(activeKhata.remaining_amount).toLocaleString('en-IN'),
                        date: closeDate,
                      })}
                      {closeActionType === 'close_and_restart' ? ` ${t('khata.newStartsZero')}` : ''}
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="disposition"
                    checked={balanceDisposition === 'settled_zero'}
                    onChange={() => setBalanceDisposition('settled_zero')}
                    className="mt-0.5 text-amber-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-200">{t('khata.settledZeroOption')}</div>
                    <div className="text-[11px] text-slate-400">
                      {t('khata.settledZeroDesc')}
                    </div>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    {t('khata.closeDate')}
                  </label>
                  <input
                    type="date"
                    value={closeDate}
                    onChange={e => setCloseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                    {t('khata.settlementNote')}
                  </label>
                  <input
                    type="text"
                    value={closeNotes}
                    onChange={e => setCloseNotes(e.target.value)}
                    placeholder={t('khata.settlementPlaceholder')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              {closeActionType === 'close_and_restart' && (
                <div className="p-4 bg-slate-950/80 border border-amber-500/30 rounded-xl space-y-3">
                  <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                    {t('khata.newKhataDetails')}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        {t('khata.newStartDate')} *
                      </label>
                      <input
                        type="date"
                        value={newStartDate}
                        onChange={e => setNewStartDate(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        {t('khata.newKhataTitle')}
                      </label>
                      <input
                        type="text"
                        value={newTitle}
                        onChange={e => setNewTitle(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        {t('khata.newAdvanceToday')}
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={newAdvance}
                        onChange={e => setNewAdvance(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        {t('bill.paymentModeLabel')}
                      </label>
                      <select
                        value={newPaymentMode}
                        onChange={e => setNewPaymentMode(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-xs text-white"
                      >
                        <option value="Cash">{tPaymentMode('Cash')}</option>
                        <option value="UPI">{tPaymentMode('UPI')}</option>
                        <option value="Bank Transfer/NEFT">{tPaymentMode('Bank Transfer/NEFT')}</option>
                        <option value="Cheque">{tPaymentMode('Cheque')}</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={carryForwardStocks}
                      onChange={e => setCarryForwardStocks(e.target.checked)}
                      className="rounded border-slate-700 text-amber-500"
                    />
                    <span>{t('khata.carryForwardStocks')}</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCloseModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingClose}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingClose
                    ? t('common.processing')
                    : closeActionType === 'close_and_restart'
                      ? t('khata.closeRestartBtn')
                      : t('khata.closeOnlyBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
