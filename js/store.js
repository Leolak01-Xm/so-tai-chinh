/**
 * Reactive central application store backed by IndexedDB.
 */

import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES
} from './constants.js';
import {
  getAll,
  putOne,
  putMany,
  deleteOne,
  getSetting,
  setSetting,
  replaceAllData,
  createSafetySnapshot,
  requestPersistentStorage
} from './db.js';
import {
  generateId,
  parseVND,
  isValidDateStr,
  toDateStr,
  toMonthStr
} from './utils.js';

const listeners = new Set();

export const state = {
  ready: false,
  funds: [],
  categories: [],
  transactions: [],
  budgets: [],
  settings: {
    theme: 'light',
    pinLock: null,
    lastBackupAt: null
  },
  // UI navigation & view states
  ui: {
    currentRoute: 'dashboard',
    selectedFundId: null,
    calendarMonth: toMonthStr(),
    calendarFundId: 'all',
    budgetMonth: toMonthStr(),
    dashboardPeriod: 'month', // day | week | month | quarter | year | custom
    dashboardCustomStart: toDateStr().slice(0, 7) + '-01',
    dashboardCustomEnd: toDateStr(),
    reportYear: new Date().getFullYear(),
    reportMonth: toMonthStr(),
    reportFundId: 'all',
    txSearch: '',
    txType: 'all',
    txFundId: 'all',
    txCategoryId: 'all',
    txDateStart: '',
    txDateEnd: '',
    txSort: 'date_desc'
  }
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(reason = 'update') {
  for (const fn of listeners) {
    try {
      fn(state, reason);
    } catch (err) {
      console.error('Store listener error:', err);
    }
  }
}

export async function initStore() {
  await requestPersistentStorage();

  let [funds, categories, transactions, budgets, initialized, theme, pinLock, lastBackupAt] =
    await Promise.all([
      getAll('funds'),
      getAll('categories'),
      getAll('transactions'),
      getAll('budgets'),
      getSetting('initialized', false),
      getSetting('theme', null),
      getSetting('pinLock', null),
      getSetting('lastBackupAt', null)
    ]);

  // First-time seed: ONLY default categories + 1 clean empty Cash fund (0 đ) — ZERO mock transactions!
  if (!initialized) {
    if (categories.length === 0) {
      categories = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];
      await putMany('categories', categories);
    }
    if (funds.length === 0) {
      const defaultFund = {
        id: 'fund_cash_default',
        name: 'Quỹ tiền mặt',
        fundType: 'cash',
        initialBalance: 0,
        purpose: 'Chi tiêu trực tiếp hằng ngày',
        note: 'Bạn có thể chỉnh sửa tên, đặt số dư ban đầu hoặc tạo thêm các quỹ khác.',
        startDate: toDateStr(),
        color: '#0d9488',
        icon: 'wallet',
        createdAt: new Date().toISOString()
      };
      funds = [defaultFund];
      await putOne('funds', defaultFund);
    }
    await setSetting('initialized', true);
  } else if (categories.length === 0) {
    categories = [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];
    await putMany('categories', categories);
  }

  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  state.funds = funds.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  state.categories = categories.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
  state.transactions = transactions;
  state.budgets = budgets;
  state.settings = {
    theme: theme || (prefersDark ? 'dark' : 'light'),
    pinLock: pinLock || null,
    lastBackupAt: lastBackupAt || null
  };
  state.ready = true;
  notify('init');
  return state;
}

// --- Settings ---

export async function setTheme(theme) {
  state.settings.theme = theme === 'dark' ? 'dark' : 'light';
  await setSetting('theme', state.settings.theme);
  notify('theme');
}

export async function savePinLock(pinRecord) {
  state.settings.pinLock = pinRecord;
  await setSetting('pinLock', pinRecord);
  notify('security');
}

export async function markBackupCompleted() {
  state.settings.lastBackupAt = new Date().toISOString();
  await setSetting('lastBackupAt', state.settings.lastBackupAt);
  notify('settings');
}

// --- Funds CRUD ---

export async function saveFund(payload) {
  const name = String(payload.name ?? '').trim();
  if (!name) throw new Error('Vui lòng nhập tên quỹ.');

  const initialBalance = parseVND(payload.initialBalance ?? 0, true);
  const startDate = isValidDateStr(payload.startDate) ? payload.startDate : toDateStr();

  const existing = payload.id ? state.funds.find((f) => f.id === payload.id) : null;
  const record = {
    id: existing ? existing.id : generateId('fund'),
    name,
    fundType: payload.fundType || 'other',
    initialBalance,
    purpose: String(payload.purpose ?? '').trim(),
    note: String(payload.note ?? '').trim(),
    startDate,
    color: payload.color || '#0d9488',
    icon: payload.icon || 'wallet',
    createdAt: existing ? existing.createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await putOne('funds', record);
  if (existing) {
    state.funds = state.funds.map((f) => (f.id === record.id ? record : f));
  } else {
    state.funds = [...state.funds, record];
  }
  notify('funds');
  return record;
}

export async function deleteFund(fundId, { deleteTransactions = false } = {}) {
  const related = state.transactions.filter(
    (t) => t.fundId === fundId || t.fromFundId === fundId || t.toFundId === fundId
  );
  if (related.length > 0 && !deleteTransactions) {
    throw new Error(`Quỹ này đang có ${related.length} giao dịch liên quan.`);
  }

  for (const tx of related) {
    await deleteOne('transactions', tx.id);
  }
  await deleteOne('funds', fundId);

  state.transactions = state.transactions.filter(
    (t) => t.fundId !== fundId && t.fromFundId !== fundId && t.toFundId !== fundId
  );
  state.funds = state.funds.filter((f) => f.id !== fundId);
  if (state.ui.selectedFundId === fundId) state.ui.selectedFundId = null;
  if (state.ui.calendarFundId === fundId) state.ui.calendarFundId = 'all';
  notify('funds');
}

// --- Transactions CRUD (Income, Expense, Transfer, Adjustment) ---

export function findPotentialDuplicates(candidate, excludeId = null) {
  const amt = parseVND(candidate.amount, candidate.type === 'adjustment');
  return state.transactions.filter((tx) => {
    if (excludeId && tx.id === excludeId) return false;
    if (tx.type !== candidate.type) return false;
    if (tx.date !== candidate.date) return false;
    if (tx.amount !== amt) return false;
    if (candidate.type === 'transfer') {
      return tx.fromFundId === candidate.fromFundId && tx.toFundId === candidate.toFundId;
    }
    if (tx.fundId !== candidate.fundId) return false;
    const sameCat = !candidate.categoryId || tx.categoryId === candidate.categoryId;
    const sameTitle =
      String(tx.title || '').trim().toLowerCase() ===
      String(candidate.title || '').trim().toLowerCase();
    return sameCat && sameTitle;
  });
}

export async function saveTransaction(payload) {
  const type = payload.type;
  if (!['income', 'expense', 'transfer', 'adjustment'].includes(type)) {
    throw new Error('Loại giao dịch không hợp lệ.');
  }

  const date = payload.date;
  if (!isValidDateStr(date)) {
    throw new Error('Ngày giao dịch không hợp lệ.');
  }

  const time = payload.time && /^\d{2}:\d{2}$/.test(payload.time) ? payload.time : '';
  const allowNeg = type === 'adjustment';
  const amount = parseVND(payload.amount, allowNeg);

  if (type === 'adjustment') {
    if (amount === 0) throw new Error('Số tiền điều chỉnh phải khác 0.');
  } else {
    if (amount <= 0) throw new Error('Số tiền phải lớn hơn 0.');
  }

  const existing = payload.id ? state.transactions.find((t) => t.id === payload.id) : null;
  let record;

  if (type === 'transfer') {
    if (!payload.fromFundId || !payload.toFundId) {
      throw new Error('Vui lòng chọn cả quỹ nguồn và quỹ nhận.');
    }
    if (payload.fromFundId === payload.toFundId) {
      throw new Error('Quỹ nguồn và quỹ nhận phải khác nhau.');
    }
    const fromFund = state.funds.find((f) => f.id === payload.fromFundId);
    const toFund = state.funds.find((f) => f.id === payload.toFundId);
    if (!fromFund || !toFund) throw new Error('Không tìm thấy quỹ đã chọn.');

    record = {
      id: existing ? existing.id : generateId('tx'),
      type: 'transfer',
      date,
      time,
      amount,
      fromFundId: payload.fromFundId,
      toFundId: payload.toFundId,
      fundId: null,
      categoryId: null,
      title: String(payload.title ?? '').trim() || `Chuyển từ ${fromFund.name} sang ${toFund.name}`,
      reason: String(payload.reason ?? '').trim(),
      note: String(payload.note ?? '').trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  } else if (type === 'adjustment') {
    if (!payload.fundId) throw new Error('Vui lòng chọn quỹ cần điều chỉnh.');
    const fund = state.funds.find((f) => f.id === payload.fundId);
    if (!fund) throw new Error('Không tìm thấy quỹ.');

    record = {
      id: existing ? existing.id : generateId('tx'),
      type: 'adjustment',
      date,
      time,
      amount, // signed integer delta
      fundId: payload.fundId,
      fromFundId: null,
      toFundId: null,
      categoryId: null,
      title: String(payload.title ?? '').trim() || `Điều chỉnh số dư ${fund.name}`,
      reason: String(payload.reason ?? '').trim() || 'Đối soát số dư thực tế',
      note: String(payload.note ?? '').trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  } else {
    // income or expense
    if (!payload.fundId) throw new Error('Vui lòng chọn quỹ liên quan.');
    const fund = state.funds.find((f) => f.id === payload.fundId);
    if (!fund) throw new Error('Không tìm thấy quỹ đã chọn.');

    const fallbackCatId = type === 'income' ? 'cat_inc_other' : 'cat_exp_other';
    const categoryId = payload.categoryId || fallbackCatId;
    const cat = state.categories.find((c) => c.id === categoryId);
    const title = String(payload.title ?? '').trim() || (cat ? cat.name : (type === 'income' ? 'Khoản thu' : 'Khoản chi'));

    record = {
      id: existing ? existing.id : generateId('tx'),
      type,
      date,
      time,
      amount,
      fundId: payload.fundId,
      fromFundId: null,
      toFundId: null,
      categoryId,
      title,
      reason: String(payload.reason ?? '').trim(),
      note: String(payload.note ?? '').trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  await putOne('transactions', record);
  if (existing) {
    state.transactions = state.transactions.map((t) => (t.id === record.id ? record : t));
  } else {
    state.transactions = [...state.transactions, record];
  }
  notify('transactions');
  return record;
}

export async function deleteTransaction(txId) {
  await deleteOne('transactions', txId);
  state.transactions = state.transactions.filter((t) => t.id !== txId);
  notify('transactions');
}

// --- Categories CRUD ---

export async function saveCategory(payload) {
  const name = String(payload.name ?? '').trim();
  if (!name) throw new Error('Vui lòng nhập tên danh mục.');
  const type = payload.type === 'income' ? 'income' : 'expense';
  const existing = payload.id ? state.categories.find((c) => c.id === payload.id) : null;

  const record = {
    id: existing ? existing.id : generateId(type === 'income' ? 'cat_inc' : 'cat_exp'),
    name,
    type,
    icon: payload.icon || 'tag',
    color: payload.color || '#0d9488',
    isDefault: existing ? Boolean(existing.isDefault) : false,
    sortOrder: existing ? existing.sortOrder : state.categories.length + 1
  };

  await putOne('categories', record);
  if (existing) {
    state.categories = state.categories.map((c) => (c.id === record.id ? record : c));
  } else {
    state.categories = [...state.categories, record];
  }
  notify('categories');
  return record;
}

export async function deleteCategory(catId) {
  const target = state.categories.find((c) => c.id === catId);
  if (!target) return;
  const fallbackId = target.type === 'income' ? 'cat_inc_other' : 'cat_exp_other';
  if (catId === fallbackId) {
    throw new Error('Không thể xóa danh mục mặc định dự phòng.');
  }

  // Reassign transactions using this category to fallback category so nothing is orphaned
  const affectedTxs = state.transactions.filter((t) => t.categoryId === catId);
  if (affectedTxs.length > 0) {
    const updated = affectedTxs.map((t) => ({ ...t, categoryId: fallbackId }));
    await putMany('transactions', updated);
    state.transactions = state.transactions.map((t) =>
      t.categoryId === catId ? { ...t, categoryId: fallbackId } : t
    );
  }

  // Delete budgets associated with this category
  const affectedBudgets = state.budgets.filter((b) => b.categoryId === catId);
  for (const b of affectedBudgets) {
    await deleteOne('budgets', b.id);
  }
  state.budgets = state.budgets.filter((b) => b.categoryId !== catId);

  await deleteOne('categories', catId);
  state.categories = state.categories.filter((c) => c.id !== catId);
  notify('categories');
}

// --- Budgets CRUD ---

export async function saveBudget({ month, categoryId, limit }) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Tháng ngân sách không hợp lệ.');
  if (!categoryId) throw new Error('Vui lòng chọn danh mục chi tiêu.');
  const amount = parseVND(limit, false);
  const id = `budget_${month}_${categoryId}`;

  if (amount <= 0) {
    await deleteOne('budgets', id);
    state.budgets = state.budgets.filter((b) => b.id !== id);
    notify('budgets');
    return null;
  }

  const record = {
    id,
    month,
    categoryId,
    limit: amount,
    updatedAt: new Date().toISOString()
  };

  await putOne('budgets', record);
  const exists = state.budgets.some((b) => b.id === id);
  state.budgets = exists
    ? state.budgets.map((b) => (b.id === id ? record : b))
    : [...state.budgets, record];
  notify('budgets');
  return record;
}

export async function deleteBudget(budgetId) {
  await deleteOne('budgets', budgetId);
  state.budgets = state.budgets.filter((b) => b.id !== budgetId);
  notify('budgets');
}

export async function copyBudgetsFromMonth(sourceMonth, targetMonth) {
  const sourceList = state.budgets.filter((b) => b.month === sourceMonth && b.limit > 0);
  if (sourceList.length === 0) {
    throw new Error('Tháng nguồn chưa có hạn mức ngân sách nào.');
  }
  const copied = sourceList.map((b) => ({
    id: `budget_${targetMonth}_${b.categoryId}`,
    month: targetMonth,
    categoryId: b.categoryId,
    limit: b.limit,
    updatedAt: new Date().toISOString()
  }));
  await putMany('budgets', copied);
  const copiedIds = new Set(copied.map((c) => c.id));
  state.budgets = [...state.budgets.filter((b) => !copiedIds.has(b.id)), ...copied];
  notify('budgets');
  return copied.length;
}

// --- Full Restore & Merge ---

export async function restoreFromBackup(payload, mode = 'replace') {
  if (!payload || !payload.data) {
    throw new Error('Tệp sao lưu không đúng định dạng.');
  }
  const { funds = [], categories = [], transactions = [], budgets = [] } = payload.data;

  // Always take a safety snapshot first!
  await createSafetySnapshot(`before_${mode}_restore`);

  if (mode === 'replace') {
    const finalCats = categories.length > 0
      ? categories
      : [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES];
    await replaceAllData({ funds, categories: finalCats, transactions, budgets });
    state.funds = funds;
    state.categories = finalCats;
    state.transactions = transactions;
    state.budgets = budgets;
  } else {
    // Merge by ID (skip existing IDs)
    const existingFundIds = new Set(state.funds.map((f) => f.id));
    const existingCatIds = new Set(state.categories.map((c) => c.id));
    const existingTxIds = new Set(state.transactions.map((t) => t.id));
    const existingBudgetIds = new Set(state.budgets.map((b) => b.id));

    const newFunds = funds.filter((f) => !existingFundIds.has(f.id));
    const newCats = categories.filter((c) => !existingCatIds.has(c.id));
    const newTxs = transactions.filter((t) => !existingTxIds.has(t.id));
    const newBudgets = budgets.filter((b) => !existingBudgetIds.has(b.id));

    if (newFunds.length) await putMany('funds', newFunds);
    if (newCats.length) await putMany('categories', newCats);
    if (newTxs.length) await putMany('transactions', newTxs);
    if (newBudgets.length) await putMany('budgets', newBudgets);

    state.funds = [...state.funds, ...newFunds];
    state.categories = [...state.categories, ...newCats];
    state.transactions = [...state.transactions, ...newTxs];
    state.budgets = [...state.budgets, ...newBudgets];
  }

  await setSetting('initialized', true);
  notify('restore');
}
