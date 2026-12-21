import React, { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  Search,
  CreditCard,
  Eye,
  User,
  Calendar,
  AlertTriangle,
  RefreshCw,
  Phone,
  Bell,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  RotateCcw,
} from 'lucide-react';
import { Bill, DueReminder } from '../types';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { ConfirmationModal } from '../components/ConfirmationModal';

interface PendingPaymentsProps {
  onNavigate: (view: string, id?: string) => void;
}

function isReminderDueNow(reminderDate: string | null | undefined, reminderTime?: string | null): boolean {
  if (!reminderDate) return false;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (reminderDate < todayStr) return true;
  if (reminderDate > todayStr) return false;
  if (!reminderTime) return true;
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return reminderTime <= nowTime;
}

export const PendingPayments: React.FC<PendingPaymentsProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const { t, tPaymentStatus, tServerMessage } = useLanguage();

  // Tab & Filter State
  const [activeTab, setActiveTab] = useState<'all' | 'bills' | 'custom'>('all');
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [customStatusFilter, setCustomStatusFilter] = useState<'All' | 'pending' | 'settled'>('pending');
  const [reminderDueOnly, setReminderDueOnly] = useState<boolean>(false);

  // Data State
  const [bills, setBills] = useState<Bill[]>([]);
  const [totalPendingBillsAmount, setTotalPendingBillsAmount] = useState<number>(0);
  const [customDues, setCustomDues] = useState<DueReminder[]>([]);
  const [totalCustomPendingAmount, setTotalCustomPendingAmount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  // Record Payment Modal
  const [selectedBillForPayment, setSelectedBillForPayment] = useState<Bill | null>(null);

  // Bill Reminder Date & Time Modal
  const [billForReminder, setBillForReminder] = useState<Bill | null>(null);
  const [billReminderDate, setBillReminderDate] = useState<string>('');
  const [billReminderTime, setBillReminderTime] = useState<string>('');
  const [billReminderNote, setBillReminderNote] = useState<string>('');
  const [savingBillReminder, setSavingBillReminder] = useState<boolean>(false);

  // Custom Due Item Modal (Create / Edit)
  const [isCustomDueModalOpen, setIsCustomDueModalOpen] = useState<boolean>(false);
  const [editingCustomDue, setEditingCustomDue] = useState<DueReminder | null>(null);
  const [duePartyName, setDuePartyName] = useState<string>('');
  const [duePartyAccount, setDuePartyAccount] = useState<string>('');
  const [duePartyPhone, setDuePartyPhone] = useState<string>('');
  const [dueTitle, setDueTitle] = useState<string>('');
  const [dueAmount, setDueAmount] = useState<string>('');
  const [dueReminderDate, setDueReminderDate] = useState<string>('');
  const [dueReminderTime, setDueReminderTime] = useState<string>('');
  const [dueNotes, setDueNotes] = useState<string>('');
  const [savingCustomDue, setSavingCustomDue] = useState<boolean>(false);

  // Delete Custom Due Confirmation
  const [customDueToDelete, setCustomDueToDelete] = useState<DueReminder | null>(null);
  const [deletingCustomDue, setDeletingCustomDue] = useState<boolean>(false);

  const fetchAllDues = useCallback(async () => {
    try {
      setLoading(true);
      const [billsRes, customRes] = await Promise.all([
        api.payments.pending({
          search: search.trim(),
          status_filter: statusFilter !== 'All' ? statusFilter : undefined,
          reminder_due: reminderDueOnly,
        }),
        api.payments.customDues.list({
          search: search.trim(),
          status: customStatusFilter,
          reminder_due: reminderDueOnly,
        }),
      ]);

      if (billsRes.success) {
        setBills(billsRes.bills);
        setTotalPendingBillsAmount(billsRes.total_pending_amount);
      }
      if (customRes.success) {
        setCustomDues(customRes.dues);
        setTotalCustomPendingAmount(customRes.total_pending_amount);
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('pend.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, customStatusFilter, reminderDueOnly, showToast, t, tServerMessage]);

  useEffect(() => {
    fetchAllDues();
  }, [fetchAllDues]);

  // Open Bill Reminder Modal
  const openBillReminderModal = (bill: Bill) => {
    setBillForReminder(bill);
    setBillReminderDate(bill.reminder_date || '');
    setBillReminderTime(bill.reminder_time || '');
    setBillReminderNote(bill.reminder_note || '');
  };

  const handleSaveBillReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billForReminder) return;

    try {
      setSavingBillReminder(true);
      const res = await api.bills.updateReminder(billForReminder.id, {
        reminder_date: billReminderDate.trim() ? billReminderDate.trim() : null,
        reminder_time: billReminderDate.trim() && billReminderTime.trim() ? billReminderTime.trim() : null,
        reminder_note: billReminderNote.trim(),
      });
      if (res.success) {
        showToast(tServerMessage(res.message) || t('pend.manualReminderUpdated'), 'success');
        setBillForReminder(null);
        fetchAllDues();
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('common.noData'), 'error');
    } finally {
      setSavingBillReminder(false);
    }
  };

  const handleClearBillReminder = async () => {
    if (!billForReminder) return;
    try {
      setSavingBillReminder(true);
      const res = await api.bills.updateReminder(billForReminder.id, {
        reminder_date: null,
        reminder_time: null,
        reminder_note: '',
      });
      if (res.success) {
        showToast(t('pend.manualReminderUpdated'), 'success');
        setBillForReminder(null);
        fetchAllDues();
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('common.noData'), 'error');
    } finally {
      setSavingBillReminder(false);
    }
  };

  // Custom Due Item Handlers
  const openCreateCustomDueModal = () => {
    setEditingCustomDue(null);
    setDuePartyName('');
    setDuePartyAccount('');
    setDuePartyPhone('');
    setDueTitle('');
    setDueAmount('');
    setDueReminderDate('');
    setDueReminderTime('');
    setDueNotes('');
    setIsCustomDueModalOpen(true);
  };

  const openEditCustomDueModal = (due: DueReminder) => {
    setEditingCustomDue(due);
    setDuePartyName(due.party_name);
    setDuePartyAccount(due.party_account_number || '');
    setDuePartyPhone(due.party_phone || '');
    setDueTitle(due.title || '');
    setDueAmount(String(due.due_amount));
    setDueReminderDate(due.reminder_date || '');
    setDueReminderTime(due.reminder_time || '');
    setDueNotes(due.notes || '');
    setIsCustomDueModalOpen(true);
  };

  const handleSaveCustomDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!duePartyName.trim()) {
      showToast(t('pend.partyRequiredErr'), 'error');
      return;
    }
    const parsedAmt = parseFloat(dueAmount);
    if (isNaN(parsedAmt) || parsedAmt <= 0) {
      showToast(t('pend.validAmountErr'), 'error');
      return;
    }

    try {
      setSavingCustomDue(true);
      const payload = {
        party_name: duePartyName.trim(),
        party_account_number: duePartyAccount.trim(),
        party_phone: duePartyPhone.trim(),
        title: dueTitle.trim() || t('pend.defaultManualTitle'),
        due_amount: parsedAmt,
        reminder_date: dueReminderDate.trim() ? dueReminderDate.trim() : null,
        reminder_time: dueReminderDate.trim() && dueReminderTime.trim() ? dueReminderTime.trim() : null,
        notes: dueNotes.trim(),
      };

      if (editingCustomDue) {
        const res = await api.payments.customDues.update(editingCustomDue.id, payload);
        if (res.success) {
          showToast(t('pend.manualReminderUpdated'), 'success');
          setIsCustomDueModalOpen(false);
          fetchAllDues();
        }
      } else {
        const res = await api.payments.customDues.create(payload);
        if (res.success) {
          showToast(t('pend.manualReminderAdded'), 'success');
          setIsCustomDueModalOpen(false);
          fetchAllDues();
        }
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('common.noData'), 'error');
    } finally {
      setSavingCustomDue(false);
    }
  };

  const handleToggleCustomDueStatus = async (due: DueReminder) => {
    try {
      const nextStatus = due.status === 'pending' ? 'settled' : 'pending';
      const res = await api.payments.customDues.update(due.id, { status: nextStatus });
      if (res.success) {
        showToast(
          nextStatus === 'settled' ? t('pend.markedSettled') : t('pend.reopenedPending'),
          'success'
        );
        fetchAllDues();
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('common.noData'), 'error');
    }
  };

  const handleDeleteCustomDueConfirm = async () => {
    if (!customDueToDelete) return;
    try {
      setDeletingCustomDue(true);
      const res = await api.payments.customDues.delete(customDueToDelete.id);
      if (res.success) {
        showToast(t('pend.manualReminderDeleted'), 'success');
        setCustomDueToDelete(null);
        fetchAllDues();
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('common.noData'), 'error');
    } finally {
      setDeletingCustomDue(false);
    }
  };

  const combinedPendingTotal = Math.round((totalPendingBillsAmount + totalCustomPendingAmount) * 100) / 100;
  const triggeredBillsCount = bills.filter((b) => isReminderDueNow(b.reminder_date, b.reminder_time)).length;
  const triggeredCustomCount = customDues.filter(
    (d) => d.status === 'pending' && isReminderDueNow(d.reminder_date, d.reminder_time)
  ).length;
  const totalTriggeredCount = triggeredBillsCount + triggeredCustomCount;

  const showBillsSection = activeTab === 'all' || activeTab === 'bills';
  const showCustomSection = activeTab === 'all' || activeTab === 'custom';

  return (
    <div className="space-y-6 pb-12">
      {/* Top Prominent Outstanding Balance & Reminders Banner */}
      <div className="p-6 bg-gradient-to-r from-amber-950/60 via-slate-900 to-slate-900 border border-amber-600/30 rounded-2xl shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
              <Bell className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">{t('pend.title')}</h2>
              <p className="text-xs text-slate-400">
                {t('pend.subtitle')}
              </p>
            </div>
          </div>

          {totalTriggeredCount > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] font-bold mt-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {t('pend.overdueAlert', { count: totalTriggeredCount })}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="p-4 bg-slate-950/80 rounded-xl border border-amber-500/30 text-left sm:text-right">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
              {t('pend.totalOutstanding')}
            </span>
            <div className="text-2xl font-black text-amber-300">
              ₹{combinedPendingTotal.toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-slate-400">
              {t('pend.billsAndManual', {
                bills: totalPendingBillsAmount.toLocaleString('en-IN'),
                manual: totalCustomPendingAmount.toLocaleString('en-IN'),
              })}
            </span>
          </div>

          <button
            onClick={openCreateCustomDueModal}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-lg shadow-amber-950/50 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>{t('pend.addCustomDue')}</span>
          </button>
        </div>
      </div>

      {/* Tabs + Search + Filter Bar */}
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl space-y-3">
        {/* Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${activeTab === 'all'
                  ? 'bg-amber-600 text-white border-amber-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
            >
              {t('pend.allPendingDues')} ({bills.length + customDues.length})
            </button>
            <button
              onClick={() => setActiveTab('bills')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${activeTab === 'bills'
                  ? 'bg-amber-600 text-white border-amber-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
            >
              {t('pend.tabBills')} ({bills.length})
            </button>
            <button
              onClick={() => setActiveTab('custom')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${activeTab === 'custom'
                  ? 'bg-amber-600 text-white border-amber-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
            >
              {t('pend.tabCustom')} ({customDues.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setReminderDueOnly(!reminderDueOnly)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${reminderDueOnly
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>{t('pend.remindersDueNow')} ({totalTriggeredCount})</span>
            </button>

            <button
              onClick={fetchAllDues}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
              title={t('common.refresh')}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Search */}
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('pend.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 bg-slate-950/80 border border-slate-700/80 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
            />
          </div>

          {/* Bill Status Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-hidden focus:border-amber-500"
              aria-label={t('pend.filterBillsAll')}
            >
              <option value="All">{t('pend.filterBillsAll')}</option>
              <option value="Partial Paid">{t('pend.filterBillsPartial')}</option>
              <option value="Pending">{t('pend.filterBillsPending')}</option>
            </select>
          </div>

          {/* Custom Due Status Filter */}
          <div>
            <select
              value={customStatusFilter}
              onChange={(e) => setCustomStatusFilter(e.target.value as 'All' | 'pending' | 'settled')}
              className="w-full px-3 py-2 bg-slate-950/80 border border-slate-700/80 rounded-xl text-xs text-white focus:outline-hidden focus:border-amber-500"
              aria-label={t('pend.filterManualPending')}
            >
              <option value="pending">{t('pend.filterManualPending')}</option>
              <option value="settled">{t('pend.filterManualSettled')}</option>
              <option value="All">{t('pend.filterManualAll')}</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="w-8 h-8 border-3 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
          <p className="mt-3 text-xs text-slate-400">{t('pend.loadingDues')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* SECTION 1: Pending Bills */}
          {showBillsSection && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400" />
                  {t('pend.billReceivables')} ({bills.length})
                </h3>
                <span className="text-xs font-semibold text-amber-300">
                  ₹{totalPendingBillsAmount.toLocaleString('en-IN')} {t('pend.pendingSuffix')}
                </span>
              </div>

              {bills.length === 0 ? (
                <div className="p-10 text-center bg-slate-900 border border-slate-800 rounded-2xl">
                  <Clock className="w-10 h-10 text-emerald-500/60 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-white mb-1">{t('pend.noPendingBills')}</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {search || statusFilter !== 'All' || reminderDueOnly
                      ? t('pend.noMatchFilter')
                      : t('pend.allCleared')}
                  </p>
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          <th className="py-3 px-4 sm:px-6">{t('common.billNo')}</th>
                          <th className="py-3 px-4">{t('common.date')}</th>
                          <th className="py-3 px-4">{t('common.party')}</th>
                          <th className="py-3 px-4 text-right">{t('common.total')}</th>
                          <th className="py-3 px-4 text-right">{t('status.Full Paid')}</th>
                          <th className="py-3 px-4 text-right">{t('common.pending')}</th>
                          <th className="py-3 px-4">{t('pend.manualReminderCol')}</th>
                          <th className="py-3 px-4 text-center">{t('common.status')}</th>
                          <th className="py-3 px-4 sm:px-6 text-right">{t('common.actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {bills.map((b) => {
                          const dueNow = isReminderDueNow(b.reminder_date, b.reminder_time);

                          return (
                            <tr key={b.id} className="hover:bg-slate-800/30 transition-colors">
                              <td className="py-3 px-4 sm:px-6 font-mono font-bold text-white whitespace-nowrap">
                                <button
                                  onClick={() => onNavigate('bill-detail', b.id)}
                                  className="hover:text-amber-400 transition-colors text-left"
                                >
                                  {b.bill_number}
                                </button>
                              </td>

                              <td className="py-3 px-4 text-slate-300 whitespace-nowrap">{b.bill_date}</td>

                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-white truncate max-w-xs">
                                    {b.customer_name}
                                  </span>
                                  {b.customer_account_number && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-bold">
                                      A/C #{b.customer_account_number}
                                    </span>
                                  )}
                                </div>
                                {b.customer_phone && (
                                  <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                                    <Phone className="w-3 h-3" />
                                    <span>{b.customer_phone}</span>
                                  </div>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right font-medium text-slate-300 whitespace-nowrap">
                                ₹{b.total_amount.toLocaleString('en-IN')}
                              </td>

                              <td className="py-3 px-4 text-right font-medium text-emerald-400 whitespace-nowrap">
                                ₹{b.paid_amount.toLocaleString('en-IN')}
                              </td>

                              <td className="py-3 px-4 text-right font-bold text-amber-400 text-sm whitespace-nowrap">
                                ₹{b.pending_amount.toLocaleString('en-IN')}
                              </td>

                              <td className="py-3 px-4 whitespace-nowrap">
                                {b.reminder_date ? (
                                  <div className="space-y-0.5">
                                    <div
                                      className={`flex items-center gap-1.5 font-semibold text-[11px] ${dueNow ? 'text-rose-400 font-bold' : 'text-slate-200'
                                        }`}
                                    >
                                      <Calendar className="w-3 h-3 shrink-0" />
                                      <span>
                                        {b.reminder_date}
                                        {b.reminder_time ? ` • ${b.reminder_time}` : ''}
                                      </span>
                                      {dueNow ? (
                                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                                          {t('pend.dueNow')}
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                                          {t('pend.scheduled')}
                                        </span>
                                      )}
                                    </div>
                                    {b.reminder_note && (
                                      <div className="text-[10px] text-slate-400 truncate max-w-[180px]" title={b.reminder_note}>
                                        {b.reminder_note}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => openBillReminderModal(b)}
                                    className="text-[11px] text-amber-400 hover:text-amber-300 underline font-medium"
                                  >
                                    {t('pend.setDateTime')}
                                  </button>
                                )}
                              </td>

                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${b.payment_status === 'Partial Paid'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                    }`}
                                >
                                  {tPaymentStatus(b.payment_status)}
                                </span>
                              </td>

                              <td className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => setSelectedBillForPayment(b)}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] shadow-sm transition-colors"
                                  >
                                    <CreditCard className="w-3 h-3" />
                                    <span>{t('pend.payBtn')}</span>
                                  </button>
                                  <button
                                    onClick={() => openBillReminderModal(b)}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-[11px] border border-slate-700 transition-colors"
                                    title={t('pend.setBillReminderTitle')}
                                  >
                                    <Bell className="w-3 h-3" />
                                    <span>{t('pend.reminder')}</span>
                                  </button>
                                  <button
                                    onClick={() => onNavigate('bill-detail', b.id)}
                                    className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                                    title={t('pend.viewInvoice')}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => onNavigate('customers', b.customer_id)}
                                    className="p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800 transition-colors"
                                    title={t('pend.viewCustomerProfile')}
                                  >
                                    <User className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: Custom Manual Due Items & Reminders */}
          {showCustomSection && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" />
                  {t('pend.manualDueItems')} ({customDues.length})
                </h3>
                <button
                  onClick={openCreateCustomDueModal}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('pend.newDueItem')}</span>
                </button>
              </div>

              {customDues.length === 0 ? (
                <div className="p-10 text-center bg-slate-900 border border-slate-800 rounded-2xl">
                  <Bell className="w-10 h-10 text-amber-500/50 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-white mb-1">{t('pend.noCustomDues')}</h4>
                  <p className="text-xs text-slate-400 max-w-md mx-auto mb-3">
                    {t('pend.noManualHint')}
                  </p>
                  <button
                    onClick={openCreateCustomDueModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('pend.addCustomDue')}</span>
                  </button>
                </div>
              ) : (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          <th className="py-3 px-4 sm:px-6">{t('common.party')}</th>
                          <th className="py-3 px-4">{t('pend.dueTitle')}</th>
                          <th className="py-3 px-4 text-right">{t('pend.dueAmount')}</th>
                          <th className="py-3 px-4">{t('pend.reminderDateTimeCol')}</th>
                          <th className="py-3 px-4 text-center">{t('common.status')}</th>
                          <th className="py-3 px-4 sm:px-6 text-right">{t('common.actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {customDues.map((due) => {
                          const dueNow =
                            due.status === 'pending' && isReminderDueNow(due.reminder_date, due.reminder_time);

                          return (
                            <tr key={due.id} className="hover:bg-slate-800/30 transition-colors">
                              <td className="py-3 px-4 sm:px-6">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-white">{due.party_name}</span>
                                  {due.party_account_number && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[10px] font-bold">
                                      A/C #{due.party_account_number}
                                    </span>
                                  )}
                                </div>
                                {due.party_phone && (
                                  <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                                    <Phone className="w-3 h-3" />
                                    <span>{due.party_phone}</span>
                                  </div>
                                )}
                              </td>

                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-200">{due.title}</div>
                                {due.notes && (
                                  <div className="text-[11px] text-slate-400 mt-0.5 max-w-md">{due.notes}</div>
                                )}
                              </td>

                              <td className="py-3 px-4 text-right font-bold text-amber-400 text-sm whitespace-nowrap">
                                ₹{due.due_amount.toLocaleString('en-IN')}
                              </td>

                              <td className="py-3 px-4 whitespace-nowrap">
                                {due.reminder_date ? (
                                  <div
                                    className={`flex items-center gap-1.5 font-semibold text-[11px] ${dueNow ? 'text-rose-400 font-bold' : 'text-slate-200'
                                      }`}
                                  >
                                    <Calendar className="w-3 h-3 shrink-0" />
                                    <span>
                                      {due.reminder_date}
                                      {due.reminder_time ? ` • ${due.reminder_time}` : ''}
                                    </span>
                                    {dueNow && (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                                        {t('pend.dueNow')}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-500 text-[11px]">{t('pend.noDateSet')}</span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${due.status === 'settled'
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                    }`}
                                >
                                  {due.status === 'settled' ? t('common.settled') : t('common.pending')}
                                </span>
                              </td>

                              <td className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => handleToggleCustomDueStatus(due)}
                                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${due.status === 'pending'
                                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                                      }`}
                                    title={due.status === 'pending' ? t('pend.markSettled') : t('pend.reopen')}
                                  >
                                    {due.status === 'pending' ? (
                                      <>
                                        <CheckCircle2 className="w-3 h-3" />
                                        <span>{t('pend.settleBtn')}</span>
                                      </>
                                    ) : (
                                      <>
                                        <RotateCcw className="w-3 h-3" />
                                        <span>{t('pend.reopen')}</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    onClick={() => openEditCustomDueModal(due)}
                                    className="p-1.5 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-800 transition-colors"
                                    title={t('pend.editReminder')}
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setCustomDueToDelete(due)}
                                    className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors"
                                    title={t('pend.deleteConfirmTitle')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      {selectedBillForPayment && (
        <RecordPaymentModal
          isOpen={!!selectedBillForPayment}
          bill={selectedBillForPayment}
          onClose={() => setSelectedBillForPayment(null)}
          onSuccess={() => {
            setSelectedBillForPayment(null);
            fetchAllDues();
          }}
        />
      )}

      {/* Bill Manual Date & Time Reminder Modal */}
      {billForReminder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400" />
                <h3 className="text-base font-bold text-white">{t('pend.setBillReminderTitle')}</h3>
              </div>
              <button
                onClick={() => setBillForReminder(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBillReminder} className="p-6 space-y-4">
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-mono font-bold text-white">{billForReminder.bill_number}</span>
                  <span className="font-bold text-amber-400">
                    {t('common.pending')}: ₹{billForReminder.pending_amount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="text-slate-400">
                  {billForReminder.customer_name}
                  {billForReminder.customer_account_number && ` (A/C #${billForReminder.customer_account_number})`}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('bill.reminderDate')}
                  </label>
                  <input
                    type="date"
                    value={billReminderDate}
                    onChange={(e) => setBillReminderDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('bill.reminderTime')}
                  </label>
                  <input
                    type="time"
                    value={billReminderTime}
                    onChange={(e) => setBillReminderTime(e.target.value)}
                    disabled={!billReminderDate}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-amber-500 disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {t('pend.reminderNoteOptional')}
                </label>
                <input
                  type="text"
                  value={billReminderNote}
                  onChange={(e) => setBillReminderNote(e.target.value)}
                  placeholder={t('pend.reminderNotePlaceholder')}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleClearBillReminder}
                  disabled={savingBillReminder}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-rose-500/40 text-rose-400 text-xs font-semibold transition-colors"
                >
                  {t('bill.clearReminder')}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBillForReminder(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingBillReminder}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    {savingBillReminder ? t('common.saving') : t('pend.saveReminderBtn')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Due Item Create / Edit Modal */}
      {isCustomDueModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400" />
                <h3 className="text-base font-bold text-white">
                  {editingCustomDue ? t('pend.customModalEdit') : t('pend.customModalAdd')}
                </h3>
              </div>
              <button
                onClick={() => setIsCustomDueModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomDue} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('pend.partyName')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={duePartyName}
                    onChange={(e) => setDuePartyName(e.target.value)}
                    placeholder={t('pend.partyNamePlaceholder')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('pend.partyAccountOptional')}
                  </label>
                  <input
                    type="text"
                    value={duePartyAccount}
                    onChange={(e) => setDuePartyAccount(e.target.value)}
                    placeholder="101"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('pend.dueTitle')}
                  </label>
                  <input
                    type="text"
                    value={dueTitle}
                    onChange={(e) => setDueTitle(e.target.value)}
                    placeholder={t('pend.dueTitlePlaceholder')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('pend.phoneOptional')}
                  </label>
                  <input
                    type="text"
                    value={duePartyPhone}
                    onChange={(e) => setDuePartyPhone(e.target.value)}
                    placeholder={t('common.phone')}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {t('pend.dueAmount')} (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={dueAmount}
                  onChange={(e) => setDueAmount(e.target.value)}
                  placeholder={t('pend.dueAmountPlaceholder')}
                  className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-bold text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('bill.reminderDate')}
                  </label>
                  <input
                    type="date"
                    value={dueReminderDate}
                    onChange={(e) => setDueReminderDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {t('bill.reminderTime')}
                  </label>
                  <input
                    type="time"
                    value={dueReminderTime}
                    onChange={(e) => setDueReminderTime(e.target.value)}
                    disabled={!dueReminderDate}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:outline-hidden focus:border-amber-500 disabled:opacity-40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {t('common.notes')} ({t('common.optional')})
                </label>
                <textarea
                  rows={2}
                  value={dueNotes}
                  onChange={(e) => setDueNotes(e.target.value)}
                  placeholder={t('pend.dueNotesPlaceholder')}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCustomDueModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingCustomDue}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-lg transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{savingCustomDue ? t('common.saving') : editingCustomDue ? t('pend.updateDueReminder') : t('pend.saveDueReminder')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!customDueToDelete}
        onClose={() => setCustomDueToDelete(null)}
        onConfirm={handleDeleteCustomDueConfirm}
        title={t('pend.deleteConfirmTitle')}
        message={
          customDueToDelete
            ? t('pend.deleteDueMsg', {
              name: customDueToDelete.party_name,
              amount: customDueToDelete.due_amount.toLocaleString('en-IN'),
            })
            : ''
        }
        confirmText={t('common.delete')}
        isDestructive
        isLoading={deletingCustomDue}
      />
    </div>
  );
};
