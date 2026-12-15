import { Router, Response } from 'express';
import { getDatabase, saveDatabase, Khata, KhataStockItem, KhataTransaction } from './db.js';
import { AuthRequest } from './auth.js';

export const khatasRouter = Router();

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function generateKhataNumber(customerAccount?: string): string {
  const db = getDatabase();
  const accPart = (customerAccount || 'CUST').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'CUST';
  const existingCount = db.khatas.filter(
    k => (k.customer_account_number || '').toUpperCase() === accPart || k.khata_number.startsWith(`KH-${accPart}-`)
  ).length;
  let seq = existingCount + 1;
  let candidate = `KH-${accPart}-${String(seq).padStart(2, '0')}`;
  while (db.khatas.some(k => k.khata_number === candidate)) {
    seq++;
    candidate = `KH-${accPart}-${String(seq).padStart(2, '0')}`;
  }
  return candidate;
}

function buildStockItems(rawItems: any, existingItems: KhataStockItem[] = []): { items: KhataStockItem[]; error?: string } {
  if (!Array.isArray(rawItems)) {
    return { items: [] };
  }

  const db = getDatabase();
  const existingByVariant = new Map<string, KhataStockItem>();
  for (const ex of existingItems) {
    existingByVariant.set(ex.variant_id, ex);
  }

  const result: KhataStockItem[] = [];
  const seenVariants = new Set<string>();

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const variantId = String(raw.variant_id || '').trim();
    if (!variantId) continue;

    if (seenVariants.has(variantId)) {
      return { items: [], error: 'Duplicate product variant found in Khata stock list. Please combine quantities into one row.' };
    }
    seenVariants.add(variantId);

    const variant = db.variants.find(v => v.id === variantId && !v.deleted_at);
    const existing = existingByVariant.get(variantId);

    if (!variant && !existing) {
      return { items: [], error: `Selected product variant for item #${i + 1} was not found.` };
    }

    let allocatedQty: number | null = null;
    if (
      raw.allocated_quantity !== undefined &&
      raw.allocated_quantity !== null &&
      String(raw.allocated_quantity).trim() !== ''
    ) {
      const parsedQty = round2(parseFloat(raw.allocated_quantity));
      if (isNaN(parsedQty) || parsedQty < 0) {
        return { items: [], error: `Pre-decided stock quantity for item #${i + 1} cannot be negative.` };
      }
      allocatedQty = parsedQty;
    }

    const rateVal =
      raw.rate !== undefined && raw.rate !== null && String(raw.rate).trim() !== ''
        ? round2(parseFloat(raw.rate))
        : variant?.price ?? existing?.rate ?? 0;
    if (isNaN(rateVal) || rateVal < 0) {
      return { items: [], error: `Rate for item #${i + 1} cannot be negative.` };
    }

    const prod = variant ? db.products.find(p => p.id === variant.product_id) : null;
    const usedQty = existing ? existing.used_quantity : 0;

    result.push({
      id: existing?.id || `kstk_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 5)}`,
      product_id: variant ? variant.product_id : existing!.product_id,
      variant_id: variantId,
      product_name: prod ? prod.name : (existing?.product_name || 'Material'),
      variant_name: variant ? variant.variant_name : existing!.variant_name,
      unit: variant ? variant.unit : existing!.unit,
      allocated_quantity: allocatedQty,
      used_quantity: usedQty,
      rate: rateVal,
    });
  }

  // Ensure previously used stock items aren't silently dropped
  for (const ex of existingItems) {
    if (ex.used_quantity > 0 && !seenVariants.has(ex.variant_id)) {
      return {
        items: [],
        error: `Cannot remove "${ex.product_name} (${ex.variant_name})" because ${ex.used_quantity} ${ex.unit} has already been billed under this Khata. You may edit its pre-decided quantity instead.`,
      };
    }
  }

  return { items: result };
}

function enrichKhata(khata: Khata) {
  const db = getDatabase();
  const bills = db.bills
    .filter(b => !b.deleted_at && b.khata_id === khata.id)
    .sort((a, b) => {
      if (a.bill_date !== b.bill_date) return b.bill_date.localeCompare(a.bill_date);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    })
    .map(b => ({
      ...b,
      items: db.bill_items.filter(it => it.bill_id === b.id),
    }));

  const transactions = db.khata_transactions
    .filter(t => t.khata_id === khata.id)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const customer = db.customers.find(c => c.id === khata.customer_id);

  return {
    ...khata,
    bills,
    bills_count: bills.length,
    transactions,
    customer,
    settings: db.settings,
  };
}

// List Khatas (optional filter by customer_id or status)
khatasRouter.get('/', (req: AuthRequest, res: Response) => {
  const { customer_id, status } = req.query;
  const db = getDatabase();
  let list = [...(db.khatas || [])];

  if (customer_id && typeof customer_id === 'string') {
    list = list.filter(k => k.customer_id === customer_id);
  }
  if (status && typeof status === 'string' && (status === 'active' || status === 'closed')) {
    list = list.filter(k => k.status === status);
  }

  list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return res.json({
    success: true,
    khatas: list.map(k => ({
      ...k,
      bills_count: db.bills.filter(b => !b.deleted_at && b.khata_id === k.id).length,
    })),
  });
});

// Get active + past Khatas for a single customer
khatasRouter.get('/customer/:customerId', (req: AuthRequest, res: Response) => {
  const { customerId } = req.params;
  const db = getDatabase();

  const customer = db.customers.find(c => c.id === customerId && !c.deleted_at);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found.' });
  }

  const customerKhatas = (db.khatas || []).filter(k => k.customer_id === customerId);
  const activeKhataRaw = customerKhatas.find(k => k.status === 'active') || null;
  const pastKhatasRaw = customerKhatas
    .filter(k => k.status === 'closed')
    .sort((a, b) => {
      const da = a.end_date || a.closed_at || a.start_date;
      const dbDate = b.end_date || b.closed_at || b.start_date;
      if (da !== dbDate) return dbDate.localeCompare(da);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  return res.json({
    success: true,
    customer,
    active_khata: activeKhataRaw ? enrichKhata(activeKhataRaw) : null,
    past_khatas: pastKhatasRaw.map(k => enrichKhata(k)),
  });
});

// Get single Khata detail with all bills, items, transactions & settings
khatasRouter.get('/:id', (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const db = getDatabase();
  const khata = (db.khatas || []).find(k => k.id === id);

  if (!khata) {
    return res.status(404).json({ success: false, message: 'Khata record not found.' });
  }

  return res.json({
    success: true,
    khata: enrichKhata(khata),
  });
});

// Create a new active Khata for a customer (max 1 active Khata per customer)
khatasRouter.post('/', (req: AuthRequest, res: Response) => {
  const { customer_id, title, start_date, initial_advance, payment_mode, stock_items, notes } = req.body;

  if (!customer_id) {
    return res.status(400).json({ success: false, message: 'Customer ID is required.' });
  }

  const db = getDatabase();
  const customer = db.customers.find(c => c.id === customer_id && !c.deleted_at);
  if (!customer) {
    return res.status(404).json({ success: false, message: 'Customer not found.' });
  }

  const existingActive = (db.khatas || []).find(k => k.customer_id === customer_id && k.status === 'active');
  if (existingActive) {
    return res.status(400).json({
      success: false,
      message: `${customer.name} already has an active Khata (${existingActive.khata_number}). Please close or write off the current Khata before starting a new one.`,
    });
  }

  const advanceNum = round2(parseFloat(initial_advance || 0));
  if (isNaN(advanceNum) || advanceNum < 0) {
    return res.status(400).json({ success: false, message: 'Initial advance amount cannot be negative.' });
  }

  const stockResult = buildStockItems(stock_items || []);
  if (stockResult.error) {
    return res.status(400).json({ success: false, message: stockResult.error });
  }

  const now = new Date().toISOString();
  const startDateClean = (start_date && String(start_date).trim()) || now.split('T')[0];
  const khataId = `kh_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const khataNumber = generateKhataNumber(customer.account_number);

  const newKhata: Khata = {
    id: khataId,
    customer_id: customer.id,
    customer_name: customer.name,
    customer_account_number: customer.account_number,
    khata_number: khataNumber,
    title: (title && String(title).trim()) || 'Material Khata',
    start_date: startDateClean,
    end_date: null,
    status: 'active',
    carried_forward_amount: 0,
    initial_advance: advanceNum,
    additional_advance: 0,
    total_advance: advanceNum,
    used_amount: 0,
    remaining_amount: advanceNum,
    closing_balance: null,
    written_off_amount: null,
    close_action: null,
    previous_khata_id: null,
    next_khata_id: null,
    stock_items: stockResult.items,
    notes: notes ? String(notes).trim() : '',
    created_by: req.user?.email || 'admin',
    created_at: now,
    updated_at: now,
    closed_at: null,
  };

  db.khatas.unshift(newKhata);

  if (advanceNum > 0) {
    const tx: KhataTransaction = {
      id: `khtx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      khata_id: khataId,
      customer_id: customer.id,
      date: startDateClean,
      type: 'opening_advance',
      amount: advanceNum,
      balance_after: advanceNum,
      payment_mode: payment_mode || 'Cash',
      notes: 'Initial advance deposit at Khata creation',
      created_by: req.user?.email || 'admin',
      created_at: now,
    };
    db.khata_transactions.unshift(tx);
  }

  saveDatabase();

  return res.status(201).json({
    success: true,
    message: `Khata ${khataNumber} created for ${customer.name}.`,
    khata: enrichKhata(newKhata),
  });
});

// Update active Khata (edit title, start_date, notes, and pre-decided stock items/quantities)
khatasRouter.put('/:id', (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { title, start_date, notes, stock_items } = req.body;

  const db = getDatabase();
  const khata = (db.khatas || []).find(k => k.id === id);
  if (!khata) {
    return res.status(404).json({ success: false, message: 'Khata not found.' });
  }
  if (khata.status !== 'active') {
    return res.status(400).json({ success: false, message: 'Closed Khatas cannot be modified.' });
  }

  if (stock_items !== undefined) {
    const stockResult = buildStockItems(stock_items, khata.stock_items || []);
    if (stockResult.error) {
      return res.status(400).json({ success: false, message: stockResult.error });
    }
    khata.stock_items = stockResult.items;
  }

  if (title !== undefined && String(title).trim()) {
    khata.title = String(title).trim();
  }
  if (start_date !== undefined && String(start_date).trim()) {
    khata.start_date = String(start_date).trim();
  }
  if (notes !== undefined) {
    khata.notes = String(notes).trim();
  }

  khata.updated_at = new Date().toISOString();
  saveDatabase();

  return res.json({
    success: true,
    message: `Khata ${khata.khata_number} updated successfully.`,
    khata: enrichKhata(khata),
  });
});

// Add additional advance deposit to active Khata
khatasRouter.post('/:id/advance', (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { amount, date, payment_mode, notes } = req.body;

  const addAmt = round2(parseFloat(amount));
  if (isNaN(addAmt) || addAmt <= 0) {
    return res.status(400).json({ success: false, message: 'Advance deposit amount must be greater than zero.' });
  }

  const db = getDatabase();
  const khata = (db.khatas || []).find(k => k.id === id);
  if (!khata) {
    return res.status(404).json({ success: false, message: 'Khata not found.' });
  }
  if (khata.status !== 'active') {
    return res.status(400).json({ success: false, message: 'Cannot add advance to a closed Khata.' });
  }

  const now = new Date().toISOString();
  const txDate = (date && String(date).trim()) || now.split('T')[0];

  khata.additional_advance = round2(khata.additional_advance + addAmt);
  khata.total_advance = round2(khata.carried_forward_amount + khata.initial_advance + khata.additional_advance);
  khata.remaining_amount = round2(khata.total_advance - khata.used_amount);
  khata.updated_at = now;

  const tx: KhataTransaction = {
    id: `khtx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    khata_id: khata.id,
    customer_id: khata.customer_id,
    date: txDate,
    type: 'additional_advance',
    amount: addAmt,
    balance_after: khata.remaining_amount,
    payment_mode: payment_mode || 'Cash',
    notes: notes ? String(notes).trim() : 'Additional advance deposit added to Khata',
    created_by: req.user?.email || 'admin',
    created_at: now,
  };

  db.khata_transactions.unshift(tx);
  saveDatabase();

  return res.status(201).json({
    success: true,
    message: `Added ₹${addAmt.toLocaleString('en-IN')} advance to Khata ${khata.khata_number}.`,
    khata: enrichKhata(khata),
  });
});

// Write off / Close / Over / Start New Khata from New Date
khatasRouter.post('/:id/close', (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const {
    action, // 'close_only' | 'close_and_restart'
    close_action, // 'written_off' | 'settled_zero' | 'carried_forward'
    close_date,
    close_notes,
    new_start_date,
    new_title,
    new_advance,
    new_payment_mode,
    carry_forward_stocks,
    new_stock_items,
    new_notes,
  } = req.body;

  const db = getDatabase();
  const khata = (db.khatas || []).find(k => k.id === id);
  if (!khata) {
    return res.status(404).json({ success: false, message: 'Khata not found.' });
  }
  if (khata.status !== 'active') {
    return res.status(400).json({ success: false, message: 'This Khata is already closed.' });
  }

  const now = new Date().toISOString();
  const closeDateClean = (close_date && String(close_date).trim()) || now.split('T')[0];
  const closingBalance = round2(khata.remaining_amount);

  const effectiveCloseAction: 'written_off' | 'settled_zero' | 'carried_forward' =
    action === 'close_and_restart' && close_action === 'carried_forward'
      ? 'carried_forward'
      : close_action === 'settled_zero'
      ? 'settled_zero'
      : 'written_off';

  let newKhata: Khata | null = null;

  if (action === 'close_and_restart') {
    const newAdvNum = round2(parseFloat(new_advance || 0));
    if (isNaN(newAdvNum) || newAdvNum < 0) {
      return res.status(400).json({ success: false, message: 'New advance amount cannot be negative.' });
    }

    const carriedForward = effectiveCloseAction === 'carried_forward' ? closingBalance : 0;
    const totalAdvance = round2(carriedForward + newAdvNum);
    const newStartClean = (new_start_date && String(new_start_date).trim()) || closeDateClean;

    let nextStocks: KhataStockItem[] = [];
    if (Array.isArray(new_stock_items) && new_stock_items.length > 0) {
      const parsed = buildStockItems(new_stock_items);
      if (parsed.error) {
        return res.status(400).json({ success: false, message: parsed.error });
      }
      nextStocks = parsed.items;
    } else if (carry_forward_stocks) {
      nextStocks = (khata.stock_items || [])
        .map((st, idx) => {
          if (st.allocated_quantity === null || st.allocated_quantity === undefined) {
            return {
              ...st,
              id: `kstk_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 5)}`,
              allocated_quantity: null,
              used_quantity: 0,
            };
          }
          const remQty = round2(Math.max(0, st.allocated_quantity - st.used_quantity));
          return {
            ...st,
            id: `kstk_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 5)}`,
            allocated_quantity: remQty,
            used_quantity: 0,
          };
        })
        .filter(st => st.allocated_quantity === null || st.allocated_quantity > 0);
    }

    const customer = db.customers.find(c => c.id === khata.customer_id);
    const newKhataId = `kh_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newKhataNum = generateKhataNumber(customer?.account_number || khata.customer_account_number);

    newKhata = {
      id: newKhataId,
      customer_id: khata.customer_id,
      customer_name: customer?.name || khata.customer_name,
      customer_account_number: customer?.account_number || khata.customer_account_number,
      khata_number: newKhataNum,
      title: (new_title && String(new_title).trim()) || khata.title || 'Material Khata',
      start_date: newStartClean,
      end_date: null,
      status: 'active',
      carried_forward_amount: carriedForward,
      initial_advance: newAdvNum,
      additional_advance: 0,
      total_advance: totalAdvance,
      used_amount: 0,
      remaining_amount: totalAdvance,
      closing_balance: null,
      written_off_amount: null,
      close_action: null,
      previous_khata_id: khata.id,
      next_khata_id: null,
      stock_items: nextStocks,
      notes: new_notes ? String(new_notes).trim() : '',
      created_by: req.user?.email || 'admin',
      created_at: now,
      updated_at: now,
      closed_at: null,
    };

    khata.next_khata_id = newKhataId;
    db.khatas.unshift(newKhata);

    if (carriedForward !== 0) {
      db.khata_transactions.unshift({
        id: `khtx_${Date.now()}_cf_${Math.random().toString(36).substring(2, 5)}`,
        khata_id: newKhataId,
        customer_id: khata.customer_id,
        date: newStartClean,
        type: 'carry_forward',
        amount: carriedForward,
        balance_after: carriedForward,
        notes: `Carried forward remaining balance from ${khata.khata_number} (${khata.start_date} to ${closeDateClean})`,
        created_by: req.user?.email || 'admin',
        created_at: now,
      });
    }

    if (newAdvNum > 0) {
      db.khata_transactions.unshift({
        id: `khtx_${Date.now()}_op_${Math.random().toString(36).substring(2, 5)}`,
        khata_id: newKhataId,
        customer_id: khata.customer_id,
        date: newStartClean,
        type: 'opening_advance',
        amount: newAdvNum,
        balance_after: totalAdvance,
        payment_mode: new_payment_mode || 'Cash',
        notes: 'New advance deposit at Khata restart',
        created_by: req.user?.email || 'admin',
        created_at: now,
      });
    }
  }

  // Close current Khata
  khata.status = 'closed';
  khata.end_date = closeDateClean;
  khata.closing_balance = closingBalance;
  khata.written_off_amount = effectiveCloseAction === 'carried_forward' ? 0 : closingBalance;
  khata.close_action = effectiveCloseAction;
  khata.close_notes = close_notes ? String(close_notes).trim() : '';
  khata.closed_at = now;
  khata.updated_at = now;

  if (closingBalance !== 0) {
    db.khata_transactions.unshift({
      id: `khtx_${Date.now()}_cl_${Math.random().toString(36).substring(2, 5)}`,
      khata_id: khata.id,
      customer_id: khata.customer_id,
      date: closeDateClean,
      type: effectiveCloseAction === 'carried_forward' ? 'adjustment' : 'write_off',
      amount: -closingBalance,
      balance_after: 0,
      notes:
        effectiveCloseAction === 'carried_forward'
          ? `Closed & carried forward ₹${closingBalance.toLocaleString('en-IN')} to ${newKhata?.khata_number || 'new Khata'}`
          : effectiveCloseAction === 'settled_zero'
          ? `Khata settled & closed (${close_notes ? String(close_notes).trim() : 'Cleared'})`
          : `Written off remaining balance ₹${closingBalance.toLocaleString('en-IN')}${close_notes ? ` (${String(close_notes).trim()})` : ''}`,
      created_by: req.user?.email || 'admin',
      created_at: now,
    });
  }

  saveDatabase();

  return res.json({
    success: true,
    message: newKhata
      ? `Closed ${khata.khata_number} and started new Khata ${newKhata.khata_number} from ${newKhata.start_date}.`
      : `Khata ${khata.khata_number} closed & written off successfully.`,
    closed_khata: enrichKhata(khata),
    new_khata: newKhata ? enrichKhata(newKhata) : null,
  });
});
