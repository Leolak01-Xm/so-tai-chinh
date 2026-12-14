/**
 * Reactive central application store backed by IndexedDB.
 * Supports 2-level user-named funds:
 * - Quỹ lớn (parentId: null): holds an initial pool of money (e.g., Tiền lương, Tiền chạy Grab).
 * - Quỹ nhỏ (parentId: parent.id): sub-funds allocated from a Quỹ lớn (e.g., Tiêu vặt, Gửi gia đình, Tiết kiệm).
 */

import { COLOR_PALETTE } from './constants.js';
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
  transactions: [],
  settings: {
    theme: 'light',
    pinLock: null,
    lastBackupAt: null
  },
  ui: {
    currentRoute: 'dashboard',
    selectedFundId: null,
    calendarMonth: toMonthStr(),
    calendarFundId: 'all',
    dashboardPeriod: 'month', // day | week | month | year | custom
    dashboardCustomStart: toDateStr().slice(0, 7) + '-01',
    dashboardCustomEnd: toDateStr(),
    reportMonth: toMonthStr(),
    reportFundId: 'all',
    txSearch: '',
    txType: 'all',
    txFundId: 'all',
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

  const [funds, transactions, initialized, theme, pinLock, lastBackupAt] =
    await Promise.all([
      getAll('funds'),
      getAll('transactions'),
      getSetting('initialized', false),
      getSetting('theme', null),
      getSetting('pinLock', null),
      getSetting('lastBackupAt', null)
    ]);

  if (!initialized) {
    await setSetting('initialized', true);
  }

  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  state.funds = funds
    .map((f) => ({ ...f, parentId: f.parentId || null }))
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  state.transactions = transactions;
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

// --- Funds CRUD (Quỹ lớn & Quỹ nhỏ) ---

export function pickNextFundColor(offset = 0) {
  return COLOR_PALETTE[(state.funds.length + offset) % COLOR_PALETTE.length];
}

export async function saveFund(payload) {
  const name = String(payload.name ?? '').trim();
  if (!name) throw new Error('Vui lòng nhập tên quỹ.');

  const existing = payload.id ? state.funds.find((f) => f.id === payload.id) : null;
  const parentId = existing
    ? (existing.parentId || null)
    : (payload.parentId || null);

  if (parentId) {
    const parent = state.funds.find((f) => f.id === parentId);
    if (!parent) throw new Error('Không tìm thấy quỹ lớn tương ứng.');
    if (parent.parentId) throw new Error('Chỉ hỗ trợ phân bổ quỹ nhỏ trực tiếp trong quỹ lớn.');
  }

  // Prevent duplicate names within the same scope (same parentId)
  const duplicateName = state.funds.find(
    (f) =>
      f.id !== existing?.id &&
      (f.parentId || null) === parentId &&
      f.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicateName) {
    throw new Error(
      parentId
        ? `Quỹ nhỏ "${name}" đã tồn tại trong quỹ lớn này.`
        : `Quỹ lớn "${name}" đã tồn tại. Vui lòng chọn tên khác.`
    );
  }

  const initialBalance = parseVND(payload.initialBalance ?? 0, true);
  if (parentId && initialBalance < 0) {
    throw new Error('Số tiền phân bổ cho quỹ nhỏ không được nhỏ hơn 0.');
  }

  const monthlyLimit = Math.max(0, parseVND(payload.monthlyLimit ?? existing?.monthlyLimit ?? 0, false));
  const parentFund = parentId ? state.funds.find((f) => f.id === parentId) : null;
  const startDate = isValidDateStr(payload.startDate)
    ? payload.startDate
    : existing?.startDate || parentFund?.startDate || toDateStr();

  const record = {
    id: existing ? existing.id : generateId(parentId ? 'subfund' : 'fund'),
    parentId,
    name,
    initialBalance,
    monthlyLimit,
    note: String(payload.note ?? existing?.note ?? '').trim(),
    startDate,
    color: payload.color || existing?.color || pickNextFundColor(),
    icon: payload.icon || existing?.icon || 'wallet',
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
  const target = state.funds.find((f) => f.id === fundId);
  if (!target) return;

  // If deleting a Parent Fund, include all its sub-funds
  const childIds = state.funds.filter((f) => f.parentId === fundId).map((f) => f.id);
  const removeIds = new Set([fundId, ...childIds]);

  const related = state.transactions.filter(
    (t) => removeIds.has(t.fundId) || removeIds.has(t.fromFundId) || removeIds.has(t.toFundId)
  );
  if ((related.length > 0 || childIds.length > 0) && !deleteTransactions) {
    throw new Error(`Quỹ này đang có ${childIds.length} quỹ nhỏ và ${related.length} giao dịch liên quan.`);
  }

  for (const tx of related) {
    await deleteOne('transactions', tx.id);
  }
  for (const id of removeIds) {
    await deleteOne('funds', id);
  }

  state.transactions = state.transactions.filter(
    (t) => !removeIds.has(t.fundId) && !removeIds.has(t.fromFundId) && !removeIds.has(t.toFundId)
  );
  state.funds = state.funds.filter((f) => !removeIds.has(f.id));

  if (removeIds.has(state.ui.selectedFundId)) {
    state.ui.selectedFundId = target.parentId || null;
  }
  if (removeIds.has(state.ui.calendarFundId)) state.ui.calendarFundId = 'all';
  if (removeIds.has(state.ui.txFundId)) state.ui.txFundId = 'all';
  if (removeIds.has(state.ui.reportFundId)) state.ui.reportFundId = 'all';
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
    const sameTitle =
      String(tx.title || '').trim().toLowerCase() ===
      String(candidate.title || '').trim().toLowerCase();
    return sameTitle;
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
      title: String(payload.title ?? '').trim() || `Chuyển ${fromFund.name} → ${toFund.name}`,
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
      amount,
      fundId: payload.fundId,
      fromFundId: null,
      toFundId: null,
      categoryId: null,
      title: String(payload.title ?? '').trim() || `Điều chỉnh số dư ${fund.name}`,
      note: String(payload.note ?? '').trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  } else {
    if (!payload.fundId) throw new Error('Vui lòng chọn quỹ cho giao dịch.');
    const fund = state.funds.find((f) => f.id === payload.fundId);
    if (!fund) throw new Error('Không tìm thấy quỹ đã chọn.');

    const title = String(payload.title ?? '').trim() || fund.name;

    record = {
      id: existing ? existing.id : generateId('tx'),
      type,
      date,
      time,
      amount,
      fundId: payload.fundId,
      fromFundId: null,
      toFundId: null,
      categoryId: null,
      title,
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

// --- Full Restore & Merge ---

export async function restoreFromBackup(payload, mode = 'replace') {
  if (!payload || !payload.data) {
    throw new Error('Tệp sao lưu không đúng định dạng.');
  }
  const { funds = [], transactions = [] } = payload.data;
  const normalizedFunds = funds.map((f) => ({ ...f, parentId: f.parentId || null }));

  await createSafetySnapshot(`before_${mode}_restore`);

  if (mode === 'replace') {
    await replaceAllData({ funds: normalizedFunds, categories: [], transactions, budgets: [] });
    state.funds = normalizedFunds;
    state.transactions = transactions;
  } else {
    const existingFundIds = new Set(state.funds.map((f) => f.id));
    const existingTxIds = new Set(state.transactions.map((t) => t.id));

    const newFunds = normalizedFunds.filter((f) => !existingFundIds.has(f.id));
    const newTxs = transactions.filter((t) => !existingTxIds.has(t.id));

    if (newFunds.length) await putMany('funds', newFunds);
    if (newTxs.length) await putMany('transactions', newTxs);

    state.funds = [...state.funds, ...newFunds];
    state.transactions = [...state.transactions, ...newTxs];
  }

  await setSetting('initialized', true);
  notify('restore');
}
