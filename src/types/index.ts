export type ContentLanguage = 'gu' | 'en';
export type PaperSize = 'a4' | 'a5';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'staff';
}

export interface ProductVariant {
  id: string;
  product_id: string;
  variant_name: string;
  sku?: string;
  unit: string;
  stock_quantity: number;
  low_stock_threshold: number;
  price: number;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Product {
  id: string;
  name: string;
  category: 'Steel Sariya' | 'Cement' | 'Other Equipment' | 'Other Materials';
  status: 'active' | 'inactive';
  description?: string;
  variants: ProductVariant[];
  variant_count?: number;
  has_low_stock?: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  stock_history?: StockTransaction[];
}

export interface Customer {
  id: string;
  account_number?: string;
  name: string;
  phone: string;
  village: string;
  gst_number?: string;
  total_bills?: number;
  total_billed?: number;
  total_paid?: number;
  total_pending?: number;
  pending_bills_count?: number;
  active_khata?: Khata | null;
  past_khatas_count?: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface KhataStockItem {
  id: string;
  product_id: string;
  variant_id: string;
  product_name: string;
  variant_name: string;
  unit: string;
  allocated_quantity: number | null;
  used_quantity: number;
  rate: number;
}

export interface KhataTransaction {
  id: string;
  khata_id: string;
  customer_id: string;
  date: string;
  type:
    | 'opening_advance'
    | 'carry_forward'
    | 'additional_advance'
    | 'bill_usage'
    | 'bill_reversal'
    | 'write_off'
    | 'adjustment';
  amount: number;
  balance_after: number;
  bill_id?: string | null;
  bill_number?: string | null;
  payment_mode?: string;
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface Khata {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_account_number?: string;
  khata_number: string;
  title: string;
  start_date: string;
  end_date?: string | null;
  status: 'active' | 'closed';
  carried_forward_amount: number;
  initial_advance: number;
  additional_advance: number;
  total_advance: number;
  used_amount: number;
  remaining_amount: number;
  closing_balance?: number | null;
  written_off_amount?: number | null;
  close_action?: 'written_off' | 'settled_zero' | 'carried_forward' | null;
  close_notes?: string;
  previous_khata_id?: string | null;
  next_khata_id?: string | null;
  stock_items: KhataStockItem[];
  notes?: string;
  bills?: Bill[];
  bills_count?: number;
  transactions?: KhataTransaction[];
  customer?: Customer;
  settings?: BusinessSettings;
  created_by: string;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
}

export interface BillItem {
  id: string;
  bill_id: string;
  product_id: string;
  variant_id: string;
  product_name_snapshot: string;
  variant_name_snapshot: string;
  unit: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface LaborChargeItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface Bill {
  id: string;
  bill_number: string;
  customer_id: string;
  customer_account_number?: string;
  customer_name: string;
  customer_phone: string;
  customer_village: string;
  bill_date: string;
  subtotal: number;
  labor_items?: LaborChargeItem[];
  labor_charges?: number;
  discount_amount?: number;
  total_amount: number;
  paid_amount: number;
  pending_amount: number;
  payment_status: 'Pending' | 'Partial Paid' | 'Full Paid';
  reminder_type: string;
  reminder_date: string | null;
  reminder_time?: string | null;
  reminder_note?: string;
  notes?: string;
  status: 'confirmed' | 'draft' | 'cancelled';
  payment_source?: 'direct' | 'khata';
  khata_id?: string | null;
  khata_number?: string;
  khata_balance_before?: number;
  khata_balance_after?: number;
  items?: BillItem[];
  item_count?: number;
  items_summary?: string;
  payments?: Payment[];
  settings?: BusinessSettings;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Payment {
  id: string;
  bill_id: string;
  bill_number: string;
  customer_id: string;
  customer_name: string;
  payment_date: string;
  amount: number;
  previous_paid_amount: number;
  new_paid_amount: number;
  remaining_amount: number;
  payment_status: 'Pending' | 'Partial Paid' | 'Full Paid';
  payment_mode: 'Cash' | 'Bank Transfer/NEFT' | 'Cheque' | 'UPI' | 'Khata';
  reference_number?: string;
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface StockTransaction {
  id: string;
  variant_id: string;
  product_name: string;
  variant_name: string;
  bill_id: string | null;
  bill_number: string | null;
  transaction_type: 'bill_deduction' | 'bill_reversal' | 'manual_adjustment' | 'restock';
  quantity: number;
  previous_stock: number;
  new_stock: number;
  notes?: string;
  created_by: string;
  created_at: string;
}

export interface BusinessSettings {
  company_name: string;
  tagline: string;
  gstin: string;
  show_gstin_on_bills?: boolean;
  bill_header_title?: string;
  show_bank_details_on_bills?: boolean;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  bank_name: string;
  account_number: string;
  ifsc_code: string;
  branch: string;
  terms_conditions: string;
  default_language?: ContentLanguage;
  default_print_paper_size?: PaperSize;
  default_share_paper_size?: PaperSize;
}

export interface DashboardKhataItem {
  id: string;
  khata_number: string;
  title: string;
  customer_id: string;
  customer_name: string;
  customer_account_number?: string;
  customer_phone?: string;
  customer_village?: string;
  start_date: string;
  total_advance: number;
  used_amount: number;
  remaining_amount: number;
  bills_count: number;
  last_bill_date?: string | null;
}

export interface DashboardStats {
  stats: {
    total_revenue: number;
    total_billed: number;
    current_month_revenue: number;
    total_pending: number;
    total_bills: number;
    paid_bills: number;
    partial_paid_bills: number;
    pending_bills: number;
  };
  monthly_data: { month: string; billed: number; received: number }[];
  payment_distribution: { name: string; count: number; amount: number }[];
  recent_bills: Bill[];
  recent_payments: Payment[];
  top_pending_bills: Bill[];
  low_stock_variants: (ProductVariant & { product_name: string; category: string })[];
  khata_overview?: {
    total_active_khatas: number;
    negative_khatas_count: number;
    total_khata_due: number;
    positive_khatas_count: number;
    total_khata_credit: number;
    active_khatas: DashboardKhataItem[];
  };
}

export interface RozmelEntry {
  id: string;
  entry_date: string;
  entry_time?: string;
  type: 'in' | 'out';
  amount: number;
  particulars: string;
  category?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RozmelSummary {
  filtered_in: number;
  filtered_out: number;
  filtered_net: number;
  today_in: number;
  today_out: number;
  today_net: number;
  overall_in: number;
  overall_out: number;
  overall_balance: number;
  total_entries: number;
}

export interface RozmelDailyBreakdown {
  date: string;
  cash_in: number;
  cash_out: number;
  net: number;
  count: number;
}

export interface DueReminder {
  id: string;
  party_name: string;
  party_account_number?: string;
  party_phone?: string;
  title: string;
  due_amount: number;
  reminder_date: string | null;
  reminder_time: string | null;
  notes?: string;
  status: 'pending' | 'settled';
  created_by: string;
  created_at: string;
  updated_at: string;
}
