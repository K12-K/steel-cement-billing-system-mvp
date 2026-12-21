import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  IndianRupee,
  Clock,
  FileText,
  CheckCircle2,
  AlertCircle,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CreditCard,
  Calendar,
  AlertTriangle,
  RefreshCw,
  Plus,
  Receipt,
  BookOpenCheck,
  Search
} from 'lucide-react';
import { DashboardStats, Bill, ProductVariant } from '../types';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { RecordPaymentModal } from '../components/RecordPaymentModal';
import { StockAdjustModal } from '../components/StockAdjustModal';
import { useLanguage } from '../context/LanguageContext';

interface DashboardProps {
  onNavigate: (view: string, id?: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const { t, tPaymentStatus, tPaymentMode, tServerMessage } = useLanguage();
  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedBillForPayment, setSelectedBillForPayment] = useState<Bill | null>(null);
  const [selectedVariantForStock, setSelectedVariantForStock] = useState<{ variant: ProductVariant; productName: string } | null>(null);
  const [khataTab, setKhataTab] = useState<'negative' | 'all'>('negative');
  const [khataSearch, setKhataSearch] = useState<string>('');

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.dashboard.stats();
      if (res.success) {
        setData(res);
      }
    } catch (err: any) {
      showToast(tServerMessage(err.message) || t('dash.loadError'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, t, tServerMessage]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-3 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
        <p className="mt-4 text-xs font-medium text-slate-400">{t('dash.loadingDashboard')}</p>
      </div>
    );
  }

  const stats = data?.stats;
  const recentBills = data?.recent_bills || [];
  const recentPayments = data?.recent_payments || [];
  const topPendingBills = data?.top_pending_bills || [];
  const lowStockVariants = data?.low_stock_variants || [];
  const monthlyData = data?.monthly_data || [];
  const paymentDist = data?.payment_distribution || [];
  const khataOverview = data?.khata_overview;
  const activeKhatas = khataOverview?.active_khatas || [];
  const negativeKhatas = activeKhatas.filter(k => k.remaining_amount < 0);
  const displayedKhatas = (khataTab === 'negative' ? negativeKhatas : activeKhatas).filter(k => {
    const q = khataSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      k.customer_name.toLowerCase().includes(q) ||
      k.khata_number.toLowerCase().includes(q) ||
      (k.customer_account_number || '').toLowerCase().includes(q) ||
      (k.customer_village || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Welcome Banner & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/40 rounded-2xl border border-slate-800 shadow-xl">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">{t('dash.welcome')}</h2>
          <p className="text-xs text-slate-400 mt-1">
            {t('dash.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchStats()}
            className="p-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title={t('common.refresh')}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => onNavigate('create-bill')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold shadow-lg shadow-amber-950/50 transition-all hover:scale-[1.02] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('dash.createBill')}</span>
          </button>
        </div>
      </div>

      {/* Low Stock Warning Banner if any */}
      {lowStockVariants.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-amber-200">
                {t('dash.lowStockAlerts')} ({lowStockVariants.length})
              </h3>
              <p className="text-xs text-amber-300/80 mt-0.5">
                {lowStockVariants.map(v => `${v.product_name} (${v.variant_name}: ${v.stock_quantity} ${v.unit})`).slice(0, 3).join(', ')}
                {lowStockVariants.length > 3 && ` +${lowStockVariants.length - 3}`}
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('products')}
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold border border-amber-500/30 whitespace-nowrap self-start md:self-auto cursor-pointer"
          >
            {t('dash.viewInventory')} &rarr;
          </button>
        </div>
      )}

      {/* Top 4 Primary KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Revenue */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('dash.totalRevenue')}</span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white tracking-tight">
              ₹{(stats?.total_revenue || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {t('dash.totalBilled')}: ₹{(stats?.total_billed || 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        {/* Current Month Revenue */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('dash.thisMonth')}</span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white tracking-tight">
              ₹{(stats?.current_month_revenue || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {t('dash.received')}
            </p>
          </div>
        </div>

        {/* Total Pending Payment */}
        <div className="p-5 bg-slate-900 border border-amber-900/40 rounded-2xl shadow-lg relative overflow-hidden group hover:border-amber-700/60 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">{t('dash.totalPending')}</span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-amber-400 tracking-tight">
              ₹{(stats?.total_pending || 0).toLocaleString('en-IN')}
            </div>
            <div className="flex items-center justify-between mt-1">
              <p className="text-[11px] text-slate-400">
                {t('dash.billsCount', { count: stats?.pending_bills || 0 })}
              </p>
              <button
                onClick={() => onNavigate('pending-payments')}
                className="text-[10px] text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
              >
                {t('dash.viewPending')}
              </button>
            </div>
          </div>
        </div>

        {/* Total Bills & Status Breakdown */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-lg relative overflow-hidden group hover:border-slate-700 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('dash.totalBills')}</span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <FileText className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white tracking-tight">
              {stats?.total_bills || 0}
            </div>
            <div className="flex items-center gap-2 mt-2 text-[10px] flex-wrap">
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                {stats?.paid_bills || 0} {t('dash.paidBills')}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                {stats?.partial_paid_bills || 0} {t('dash.partialBills')}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">
                {stats?.pending_bills || 0} {t('dash.pendingBills')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Charts & Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly Revenue Comparison (2 columns) */}
        <div className="lg:col-span-2 p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white">{t('dash.revenueTrend')}</h3>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600 inline-block" />
                {t('dash.billed')}
              </span>
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                {t('dash.received')}
              </span>
            </div>
          </div>

          <div className="space-y-4 my-2">
            {monthlyData.map((item, idx) => {
              const maxVal = Math.max(...monthlyData.map(m => Math.max(m.billed, m.received)), 1000);
              const billedPct = Math.min(100, Math.round((item.billed / maxVal) * 100));
              const receivedPct = Math.min(100, Math.round((item.received / maxVal) * 100));

              return (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-300 w-16">{item.month}</span>
                    <div className="flex gap-4 text-[11px]">
                      <span className="text-slate-400">{t('dash.billed')}: ₹{item.billed.toLocaleString('en-IN')}</span>
                      <span className="text-amber-400 font-semibold">{t('dash.received')}: ₹{item.received.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                  <div className="h-3.5 bg-slate-950 rounded-full overflow-hidden flex flex-col gap-0.5 p-0.5">
                    <div
                      className="h-1 bg-slate-600 rounded-full transition-all duration-500"
                      style={{ width: `${billedPct}%` }}
                    />
                    <div
                      className="h-1.5 bg-gradient-to-r from-amber-600 to-orange-500 rounded-full transition-all duration-500"
                      style={{ width: `${receivedPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] text-slate-500 flex justify-between">
            <span>Figures auto-synced from verified transaction audits</span>
            <span>Current Year 2026</span>
          </div>
        </div>

        {/* Payment Status Distribution (1 column) */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">{t('dash.paymentStatusMix')}</h3>
            <div className="space-y-4 mt-4">
              {paymentDist.map((dist, idx) => {
                const totalBillsCount = stats?.total_bills || 1;
                const percentage = Math.round((dist.count / totalBillsCount) * 100);

                let color = 'bg-emerald-500';
                let textColor = 'text-emerald-400';
                if (dist.name === 'Partial Paid') {
                  color = 'bg-amber-500';
                  textColor = 'text-amber-400';
                } else if (dist.name === 'Pending') {
                  color = 'bg-rose-500';
                  textColor = 'text-rose-400';
                }

                return (
                  <div key={idx} className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                    <div className="flex justify-between items-center text-xs mb-1.5">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${color}`} />
                        {tPaymentStatus(dist.name)}
                      </span>
                      <span className={`font-bold ${textColor}`}>
                        {t('dash.billsCount', { count: dist.count })} ({percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${color} rounded-full transition-all duration-500`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-slate-400 mt-2">
                      <span>{t('common.total')}:</span>
                      <span className="font-semibold text-slate-200">₹{dist.amount.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center">
            <span className="text-xs text-slate-400">{t('dash.totalBilled')}:</span>
            <span className="text-xs font-bold text-white">
              ₹{(stats?.total_billed || 0).toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Customer Khata Status & Minus (-) Balance Ledger */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpenCheck className="w-4 h-4 text-amber-400" />
              <span>{t('dash.activeKhatas')}</span>
            </h3>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setKhataTab('negative')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${khataTab === 'negative'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                {t('dash.dueBadge')} ({khataOverview?.negative_khatas_count ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setKhataTab('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${khataTab === 'all'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                {t('dash.activeCount')} ({khataOverview?.total_active_khatas ?? 0})
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="text-xs text-amber-400 hover:text-amber-300 font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('page.customers')} &rarr;
            </button>
          </div>
        </div>

        {/* Hairline Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 border-y border-slate-800 my-4 py-3.5 gap-y-3">
          <div className="sm:pr-4">
            <span className="text-xs text-slate-400 block">{t('dash.khataDue')}</span>
            <div className="text-lg font-bold text-rose-400 tabular-nums mt-0.5">
              {(khataOverview?.total_khata_due || 0) > 0
                ? `-₹${(khataOverview?.total_khata_due || 0).toLocaleString('en-IN')}`
                : '₹0'}
            </div>
            <span className="text-[11px] text-slate-400">
              {khataOverview?.negative_khatas_count || 0} {t('dash.dueBadge')}
            </span>
          </div>

          <div className="pt-3 sm:pt-0 sm:px-4">
            <span className="text-xs text-slate-400 block">{t('dash.khataCredit')}</span>
            <div className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
              ₹{(khataOverview?.total_khata_credit || 0).toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-slate-400">
              {khataOverview?.positive_khatas_count || 0} {t('dash.creditBadge')}
            </span>
          </div>

          <div className="pt-3 sm:pt-0 sm:pl-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">{t('dash.activeCount')}:</span>
              <span className="font-bold text-white tabular-nums">
                {khataOverview?.total_active_khatas || 0}
              </span>
            </div>
            {activeKhatas.length > 0 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={khataSearch}
                  onChange={e => setKhataSearch(e.target.value)}
                  placeholder={t('cust.searchPlaceholder')}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-amber-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* Khata Rows / Empty States */}
        {activeKhatas.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs space-y-2.5">
            <BookOpenCheck className="w-8 h-8 text-slate-600 mx-auto" />
            <p>{t('dash.noActiveKhatas')}</p>
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {t('page.customers')}
            </button>
          </div>
        ) : khataTab === 'negative' && negativeKhatas.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs space-y-2.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-70" />
            <p>{t('dash.noPendingBills')}</p>
            <button
              type="button"
              onClick={() => setKhataTab('all')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              {t('dash.activeCount')} ({activeKhatas.length})
            </button>
          </div>
        ) : displayedKhatas.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs space-y-2">
            <p>{t('common.noData')}</p>
            <button
              type="button"
              onClick={() => setKhataSearch('')}
              className="text-amber-400 hover:text-amber-300 underline font-semibold cursor-pointer"
            >
              {t('common.clearFilters')}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400">
                  <th className="py-2.5 pr-4">{t('common.party')}</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">{t('khata.totalAdvance')}</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">{t('dash.used')}</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">{t('dash.balance')}</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {displayedKhatas.map(k => {
                  const isNegative = k.remaining_amount < 0;
                  const isPositive = k.remaining_amount > 0;
                  return (
                    <tr key={k.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-2.5 pr-4">
                        <div className="font-semibold text-white">
                          {k.customer_name}
                          {k.customer_account_number && (
                            <span className="ml-2 font-mono text-[11px] text-amber-300">
                              A/C #{k.customer_account_number}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          <span className="font-mono text-slate-300">{k.khata_number}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{k.bills_count} bill{k.bills_count === 1 ? '' : 's'}</span>
                          {k.customer_village && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{k.customer_village}</span>
                            </>
                          )}
                          {k.customer_phone && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{k.customer_phone}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums whitespace-nowrap">
                        ₹{k.total_advance.toLocaleString('en-IN')}
                      </td>

                      <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums whitespace-nowrap">
                        ₹{k.used_amount.toLocaleString('en-IN')}
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                        <div
                          className={`font-bold ${isNegative
                              ? 'text-rose-400'
                              : isPositive
                                ? 'text-emerald-400'
                                : 'text-slate-300'
                            }`}
                        >
                          {isNegative ? '-' : ''}₹{Math.abs(k.remaining_amount).toLocaleString('en-IN')}
                        </div>
                        <div
                          className={`text-[10px] ${isNegative
                              ? 'text-rose-300'
                              : isPositive
                                ? 'text-emerald-300/80'
                                : 'text-slate-400'
                            }`}
                        >
                          {isNegative
                            ? t('dash.dueBadge')
                            : isPositive
                              ? t('dash.creditBadge')
                              : t('dash.settledBadge')}
                        </div>
                      </td>

                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigate('customer-khata', k.customer_id)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t('dash.openKhata')} &rarr;
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Grid: Top Pending Payments & Recent Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Pending Payments with Record Payment Action */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-400" />
                {t('dash.topPending')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('pending-payments')}
              className="text-xs text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
            >
              {t('dash.viewPending')} ({stats?.pending_bills || 0})
            </button>
          </div>

          {topPendingBills.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mb-2 opacity-60" />
              {t('dash.noPendingBills')}
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {topPendingBills.map(bill => (
                <div
                  key={bill.id}
                  className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center justify-between hover:border-slate-700 transition-colors gap-3"
                >
                  <div className="overflow-hidden">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">{bill.bill_number}</span>
                      {bill.customer_account_number && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {t('common.accountNo')} #{bill.customer_account_number}
                        </span>
                      )}
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${bill.payment_status === 'Partial Paid' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-300'
                        }`}>
                        {tPaymentStatus(bill.payment_status)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 font-medium truncate mt-0.5">
                      {bill.customer_name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t('common.date')}: {bill.bill_date}
                      {bill.reminder_date && ` • ${t('pend.reminder')}: ${bill.reminder_date}${bill.reminder_time ? ` ${bill.reminder_time}` : ''}`}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-amber-400">
                      ₹{bill.pending_amount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      / ₹{bill.total_amount.toLocaleString('en-IN')}
                    </div>
                    <button
                      onClick={() => setSelectedBillForPayment(bill)}
                      className="mt-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors shadow-sm cursor-pointer"
                    >
                      {t('bills.recordPayment')} &rarr;
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Bills */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-purple-400" />
                {t('dash.recentBills')}
              </h3>
            </div>
            <button
              onClick={() => onNavigate('bills')}
              className="text-xs text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
            >
              {t('dash.viewAllBills')}
            </button>
          </div>

          {recentBills.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs flex-1 flex flex-col items-center justify-center">
              {t('dash.noBillsYet')}
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {recentBills.map(bill => (
                <div
                  key={bill.id}
                  onClick={() => onNavigate('bill-detail', bill.id)}
                  className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center justify-between hover:border-slate-700 transition-colors cursor-pointer group"
                >
                  <div className="overflow-hidden">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white group-hover:text-amber-400 transition-colors">
                        {bill.bill_number}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {bill.bill_date}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 truncate mt-0.5">
                      {bill.customer_name}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-white">
                      ₹{bill.total_amount.toLocaleString('en-IN')}
                    </div>
                    <span className={`inline-block text-[10px] px-1.5 py-0.2 rounded font-semibold mt-0.5 ${bill.payment_status === 'Full Paid'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : bill.payment_status === 'Partial Paid'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}>
                      {bill.payment_source === 'khata' ? tPaymentStatus('Khata') : tPaymentStatus(bill.payment_status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Payments Received Audit Strip */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              {t('dash.recentPayments')}
            </h3>
          </div>
          <button
            onClick={() => onNavigate('payment-audit')}
            className="text-xs text-amber-400 hover:text-amber-300 font-semibold underline cursor-pointer"
          >
            {t('dash.viewAudit')} &rarr;
          </button>
        </div>

        {recentPayments.length === 0 ? (
          <div className="py-6 text-center text-slate-500 text-xs">
            {t('dash.noPaymentsYet')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="pb-2.5">{t('common.date')}</th>
                  <th className="pb-2.5">{t('common.billNo')}</th>
                  <th className="pb-2.5">{t('common.party')}</th>
                  <th className="pb-2.5">{t('common.mode')}</th>
                  <th className="pb-2.5">{t('common.amount')}</th>
                  <th className="pb-2.5">{t('common.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {recentPayments.map(p => (
                  <tr key={p.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 text-slate-300 whitespace-nowrap">{p.payment_date}</td>
                    <td className="py-2.5 font-bold text-white whitespace-nowrap">{p.bill_number}</td>
                    <td className="py-2.5 text-slate-300">{p.customer_name}</td>
                    <td className="py-2.5 text-slate-400">{tPaymentMode(p.payment_mode)}</td>
                    <td className="py-2.5 font-bold text-emerald-400 whitespace-nowrap">
                      +₹{p.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${p.payment_status === 'Full Paid'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                        }`}>
                        {tPaymentStatus(p.payment_status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Modal */}
      {selectedBillForPayment && (
        <RecordPaymentModal
          isOpen={!!selectedBillForPayment}
          bill={selectedBillForPayment}
          onClose={() => setSelectedBillForPayment(null)}
          onSuccess={() => {
            setSelectedBillForPayment(null);
            fetchStats();
          }}
        />
      )}

      {/* Stock Adjust Modal */}
      {selectedVariantForStock && (
        <StockAdjustModal
          isOpen={!!selectedVariantForStock}
          variant={selectedVariantForStock.variant}
          productName={selectedVariantForStock.productName}
          onClose={() => setSelectedVariantForStock(null)}
          onSuccess={() => {
            setSelectedVariantForStock(null);
            fetchStats();
          }}
        />
      )}
    </div>
  );
};
