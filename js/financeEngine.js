/**
 * Pure, deterministic financial calculation engine supporting 2-level Funds:
 * - Quỹ lớn (Parent Fund, parentId = null): holds initial pool + direct transactions.
 * - Quỹ nhỏ (Sub-fund, parentId = parent.id): allocated from parent's pool (sub.initialBalance),
 *   tracks its own income/expense/transfers/adjustments independently.
 *
 * Zero double-counting guarantee:
 * - Parent's unallocatedBalance = directPool(parent) - sum(sub.initialBalance)
 * - Sub-fund's currentBalance   = sub.initialBalance + netTx(sub)
 * - Parent's groupBalance       = unallocatedBalance + sum(sub.currentBalance)
 *                               = directPool(parent) + sum(netTx(sub))
 * - Global totalBalance         = sum(parent.groupBalance)
 *                               = sum(root.initialBalance) + sum(getTxEffectOnTotal(tx))
 */

import {
  getDaysInMonth,
  pad2,
  getMonthRange,
  getQuarterRange,
  getYearRange,
  getWeekRange,
  toDateStr,
  toMonthStr
} from './utils.js';

export function isParentFund(fund) {
  return Boolean(fund && !fund.parentId);
}

export function getParentFunds(funds) {
  return (funds || []).filter((f) => !f.parentId);
}

export function getSubFunds(funds, parentId) {
  return (funds || []).filter((f) => f.parentId === parentId);
}

export function getFundDisplayName(fund, fundMap) {
  if (!fund) return 'Quỹ';
  if (fund.parentId) {
    const parent = fundMap instanceof Map ? fundMap.get(fund.parentId) : null;
    return parent ? `${parent.name} › ${fund.name}` : fund.name;
  }
  return fund.name;
}

/**
 * Returns Set of fundIds covered by `fundId`:
 * - 'all' or null -> null (global scope)
 * - Parent fund   -> Set([parent.id, ...children.map(c => c.id)])
 * - Sub-fund      -> Set([sub.id])
 */
export function getFundScopeIds(funds, fundId) {
  if (!fundId || fundId === 'all') return null;
  const target = (funds || []).find((f) => f.id === fundId);
  if (!target) return new Set([fundId]);
  if (!target.parentId) {
    const ids = [target.id];
    for (const f of funds) {
      if (f.parentId === target.id) ids.push(f.id);
    }
    return new Set(ids);
  }
  return new Set([target.id]);
}

export function sortTransactionsChrono(transactions) {
  return [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ta = a.time || '00:00';
    const tb = b.time || '00:00';
    if (ta !== tb) return ta < tb ? -1 : 1;
    const ca = a.createdAt || '';
    const cb = b.createdAt || '';
    return ca < cb ? -1 : ca > cb ? 1 : 0;
  });
}

export function sortTransactionsNewest(transactions) {
  return [...transactions].sort((a, b) => {
    if (a.date !== b.date) return a.date > b.date ? -1 : 1;
    const ta = a.time || '23:59';
    const tb = b.time || '23:59';
    if (ta !== tb) return ta > tb ? -1 : 1;
    const ca = a.createdAt || '';
    const cb = b.createdAt || '';
    return ca > cb ? -1 : ca < cb ? 1 : 0;
  });
}

export function getTxEffectOnFund(tx, fundId) {
  const amt = Math.round(Number(tx.amount) || 0);
  if (tx.type === 'income') return tx.fundId === fundId ? amt : 0;
  if (tx.type === 'expense') return tx.fundId === fundId ? -amt : 0;
  if (tx.type === 'transfer') {
    let delta = 0;
    if (tx.fromFundId === fundId) delta -= amt;
    if (tx.toFundId === fundId) delta += amt;
    return delta;
  }
  if (tx.type === 'adjustment') return tx.fundId === fundId ? amt : 0;
  return 0;
}

export function getTxEffectOnFundSet(tx, idSet) {
  const amt = Math.round(Number(tx.amount) || 0);
  if (tx.type === 'income') return idSet.has(tx.fundId) ? amt : 0;
  if (tx.type === 'expense') return idSet.has(tx.fundId) ? -amt : 0;
  if (tx.type === 'transfer') {
    let delta = 0;
    if (idSet.has(tx.fromFundId)) delta -= amt;
    if (idSet.has(tx.toFundId)) delta += amt;
    return delta;
  }
  if (tx.type === 'adjustment') return idSet.has(tx.fundId) ? amt : 0;
  return 0;
}

export function getTxEffectOnTotal(tx) {
  const amt = Math.round(Number(tx.amount) || 0);
  if (tx.type === 'income') return amt;
  if (tx.type === 'expense') return -amt;
  if (tx.type === 'transfer') return 0;
  if (tx.type === 'adjustment') return amt;
  return 0;
}

/**
 * Filter transactions touching a single fund OR a parent fund (including all its sub-funds).
 */
export function filterTransactionsByFund(transactions, fundId, funds = null) {
  if (!fundId || fundId === 'all') return transactions;
  if (funds) {
    const scopeIds = getFundScopeIds(funds, fundId);
    return transactions.filter(
      (tx) => scopeIds.has(tx.fundId) || scopeIds.has(tx.fromFundId) || scopeIds.has(tx.toFundId)
    );
  }
  return transactions.filter(
    (tx) => tx.fundId === fundId || tx.fromFundId === fundId || tx.toFundId === fundId
  );
}

/**
 * Compute hierarchical fund balances (Quỹ lớn & Quỹ nhỏ) with ZERO double-counting.
 */
export function computeFundBalances(funds, transactions, upToDate = null) {
  const map = new Map();

  for (const f of funds) {
    const initial = Math.round(Number(f.initialBalance) || 0);
    const includedAtDate = !upToDate || !f.startDate || f.startDate <= upToDate;
    map.set(f.id, {
      fund: f,
      isParent: !f.parentId,
      initialBalance: includedAtDate ? initial : 0,
      allocated: f.parentId ? (includedAtDate ? initial : 0) : 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      adjustment: 0,
      directBalance: includedAtDate ? initial : 0,
      currentBalance: includedAtDate ? initial : 0,
      txCount: 0,
      // Parent-only aggregated fields (populated below)
      children: [],
      directPool: includedAtDate ? initial : 0,
      allocatedTotal: 0,
      unallocatedBalance: includedAtDate ? initial : 0,
      groupBalance: includedAtDate ? initial : 0,
      groupIncome: 0,
      groupExpense: 0,
      groupTxCount: 0
    });
  }

  for (const tx of transactions) {
    if (upToDate && tx.date > upToDate) continue;
    const amt = Math.round(Number(tx.amount) || 0);

    if (tx.type === 'income') {
      const s = map.get(tx.fundId);
      if (s) {
        s.income += amt;
        s.directBalance += amt;
        s.txCount += 1;
      }
    } else if (tx.type === 'expense') {
      const s = map.get(tx.fundId);
      if (s) {
        s.expense += amt;
        s.directBalance -= amt;
        s.txCount += 1;
      }
    } else if (tx.type === 'transfer') {
      const fromS = map.get(tx.fromFundId);
      const toS = map.get(tx.toFundId);
      if (fromS) {
        fromS.transferOut += amt;
        fromS.directBalance -= amt;
        fromS.txCount += 1;
      }
      if (toS) {
        toS.transferIn += amt;
        toS.directBalance += amt;
        toS.txCount += 1;
      }
    } else if (tx.type === 'adjustment') {
      const s = map.get(tx.fundId);
      if (s) {
        s.adjustment += amt;
        s.directBalance += amt;
        s.txCount += 1;
      }
    }
  }

  // Attach children to parents
  const parentList = [];
  for (const entry of map.values()) {
    if (!entry.fund.parentId) {
      parentList.push(entry);
    } else {
      entry.currentBalance = entry.directBalance;
      const parentEntry = map.get(entry.fund.parentId);
      if (parentEntry) {
        parentEntry.children.push(entry);
      }
    }
  }

  // Roll up parent totals without double-counting sub-fund allocations
  let totalBalance = 0;
  let largestFund = null;

  for (const p of parentList) {
    const directPool = p.directBalance; // parent.initialBalance + parent's direct txs
    let allocatedTotal = 0;
    let childrenCurrentSum = 0;
    let childrenIncome = 0;
    let childrenExpense = 0;
    let childrenTxCount = 0;

    for (const c of p.children) {
      allocatedTotal += c.initialBalance;
      childrenCurrentSum += c.currentBalance;
      childrenIncome += c.income;
      childrenExpense += c.expense;
      childrenTxCount += c.txCount;
    }

    const unallocatedBalance = directPool - allocatedTotal;
    const groupBalance = unallocatedBalance + childrenCurrentSum;

    p.directPool = directPool;
    p.allocatedTotal = allocatedTotal;
    p.unallocatedBalance = unallocatedBalance;
    p.currentBalance = unallocatedBalance; // direct unallocated balance in parent
    p.groupBalance = groupBalance;
    p.groupIncome = p.income + childrenIncome;
    p.groupExpense = p.expense + childrenExpense;
    p.groupTxCount = p.txCount + childrenTxCount;

    totalBalance += groupBalance;
    if (!largestFund || groupBalance > largestFund.groupBalance) {
      largestFund = p;
    }
  }

  return {
    byFundId: map,
    list: Array.from(map.values()),
    parentList,
    totalBalance,
    largestFund
  };
}

/**
 * Helper: determine which funds contribute their initialBalance for a given scope.
 * - Global ('all'): ONLY root parent funds (sub-funds are allocated from parents, so never add again).
 * - Parent fund P : ONLY P itself (its sub-funds are allocated from P).
 * - Sub-fund S    : ONLY S itself (its allocated amount from P).
 */
function getInitialBalanceFundsForScope(funds, fundId) {
  if (!fundId || fundId === 'all') {
    return (funds || []).filter((f) => !f.parentId);
  }
  const target = (funds || []).find((f) => f.id === fundId);
  return target ? [target] : [];
}

/**
 * Compute daily summary and exact end-of-day balance for a date (YYYY-MM-DD).
 * Works for global ('all'), a Parent Fund (aggregated with its sub-funds), or a single Sub-fund.
 */
export function computeDaySummary(funds, transactions, dateStr, fundId = null) {
  const scopeIds = getFundScopeIds(funds, fundId);
  const isScoped = Boolean(scopeIds);
  const scopedTxs = isScoped ? filterTransactionsByFund(transactions, fundId, funds) : transactions;
  const initFunds = getInitialBalanceFundsForScope(funds, fundId);

  let openingBalance = 0;
  for (const f of initFunds) {
    if (!f.startDate || f.startDate <= dateStr) {
      openingBalance += Math.round(Number(f.initialBalance) || 0);
    }
  }

  const dayTxs = [];
  let income = 0;
  let expense = 0;
  let transferIn = 0;
  let transferOut = 0;
  let adjustment = 0;
  let netBalanceChangeDay = 0;

  for (const tx of scopedTxs) {
    if (tx.date < dateStr) {
      openingBalance += isScoped ? getTxEffectOnFundSet(tx, scopeIds) : getTxEffectOnTotal(tx);
    } else if (tx.date === dateStr) {
      dayTxs.push(tx);
      const amt = Math.round(Number(tx.amount) || 0);
      if (tx.type === 'income') {
        income += amt;
        netBalanceChangeDay += amt;
      } else if (tx.type === 'expense') {
        expense += amt;
        netBalanceChangeDay -= amt;
      } else if (tx.type === 'transfer') {
        if (isScoped) {
          const fromIn = scopeIds.has(tx.fromFundId);
          const toIn = scopeIds.has(tx.toFundId);
          if (toIn && !fromIn) {
            transferIn += amt;
            netBalanceChangeDay += amt;
          } else if (fromIn && !toIn) {
            transferOut += amt;
            netBalanceChangeDay -= amt;
          }
        }
      } else if (tx.type === 'adjustment') {
        adjustment += amt;
        netBalanceChangeDay += amt;
      }
    }
  }

  const endingBalance = openingBalance + netBalanceChangeDay;

  return {
    date: dateStr,
    fundId: isScoped ? fundId : 'all',
    transactions: sortTransactionsNewest(dayTxs),
    income,
    expense,
    netIncomeExpense: income - expense,
    transferIn,
    transferOut,
    adjustment,
    openingBalance,
    endingBalance
  };
}

/**
 * Compute calendar day cells for an entire month (YYYY-MM) with exact end-of-day balances.
 */
export function computeMonthCalendarData(funds, transactions, year, month1Based, fundId = null) {
  const scopeIds = getFundScopeIds(funds, fundId);
  const isScoped = Boolean(scopeIds);
  const daysInMonth = getDaysInMonth(year, month1Based);
  const monthPrefix = `${year}-${pad2(month1Based)}`;
  const firstDate = `${monthPrefix}-01`;
  const lastDate = `${monthPrefix}-${pad2(daysInMonth)}`;

  const scopedTxs = isScoped ? filterTransactionsByFund(transactions, fundId, funds) : transactions;
  const initFunds = getInitialBalanceFundsForScope(funds, fundId);

  let runningBalance = 0;
  for (const f of initFunds) {
    if (!f.startDate || f.startDate < firstDate) {
      runningBalance += Math.round(Number(f.initialBalance) || 0);
    }
  }

  const fundStartByDate = new Map();
  for (const f of initFunds) {
    if (f.startDate && f.startDate >= firstDate && f.startDate <= lastDate) {
      fundStartByDate.set(
        f.startDate,
        (fundStartByDate.get(f.startDate) || 0) + Math.round(Number(f.initialBalance) || 0)
      );
    }
  }

  const txsByDate = new Map();
  for (const tx of scopedTxs) {
    if (tx.date < firstDate) {
      runningBalance += isScoped ? getTxEffectOnFundSet(tx, scopeIds) : getTxEffectOnTotal(tx);
    } else if (tx.date <= lastDate) {
      if (!txsByDate.has(tx.date)) txsByDate.set(tx.date, []);
      txsByDate.get(tx.date).push(tx);
    }
  }

  const days = [];
  let monthIncome = 0;
  let monthExpense = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${monthPrefix}-${pad2(d)}`;
    if (fundStartByDate.has(dateStr)) {
      runningBalance += fundStartByDate.get(dateStr);
    }
    const openingBalance = runningBalance;
    const list = txsByDate.get(dateStr) || [];

    let income = 0;
    let expense = 0;
    let transferIn = 0;
    let transferOut = 0;
    let adjustment = 0;

    for (const tx of list) {
      const amt = Math.round(Number(tx.amount) || 0);
      if (tx.type === 'income') {
        income += amt;
        runningBalance += amt;
      } else if (tx.type === 'expense') {
        expense += amt;
        runningBalance -= amt;
      } else if (tx.type === 'transfer') {
        if (isScoped) {
          const fromIn = scopeIds.has(tx.fromFundId);
          const toIn = scopeIds.has(tx.toFundId);
          if (toIn && !fromIn) {
            transferIn += amt;
            runningBalance += amt;
          } else if (fromIn && !toIn) {
            transferOut += amt;
            runningBalance -= amt;
          }
        }
      } else if (tx.type === 'adjustment') {
        adjustment += amt;
        runningBalance += amt;
      }
    }

    monthIncome += income;
    monthExpense += expense;

    days.push({
      day: d,
      date: dateStr,
      income,
      expense,
      net: income - expense,
      transferIn,
      transferOut,
      adjustment,
      count: list.length,
      openingBalance,
      endingBalance: runningBalance
    });
  }

  return {
    year,
    month: month1Based,
    monthStr: monthPrefix,
    days,
    monthIncome,
    monthExpense,
    monthNet: monthIncome - monthExpense,
    endingBalance: runningBalance
  };
}

/**
 * Compute aggregate metrics for any inclusive date range [startDate, endDate].
 * If `fundId` is a Parent Fund, aggregates across that parent AND all its sub-funds,
 * breaking down spending by each individual fund (e.g., Tiêu vặt, Gửi gia đình, Tiết kiệm).
 */
export function computePeriodSummary(transactions, funds, startDate, endDate, fundId = null) {
  const scopeIds = getFundScopeIds(funds, fundId);
  const fundMap = new Map((funds || []).map((f) => [f.id, f]));

  let income = 0;
  let expense = 0;
  let txCount = 0;
  const expenseByFund = new Map();
  const incomeByFund = new Map();
  const expenseByDay = new Map();
  const incomeByDay = new Map();

  for (const tx of transactions) {
    if (tx.date < startDate || tx.date > endDate) continue;
    if (scopeIds && !scopeIds.has(tx.fundId)) continue;

    const amt = Math.round(Number(tx.amount) || 0);
    if (tx.type === 'income') {
      income += amt;
      txCount += 1;
      const fid = tx.fundId || 'unknown_fund';
      incomeByFund.set(fid, (incomeByFund.get(fid) || 0) + amt);
      incomeByDay.set(tx.date, (incomeByDay.get(tx.date) || 0) + amt);
    } else if (tx.type === 'expense') {
      expense += amt;
      txCount += 1;
      const fid = tx.fundId || 'unknown_fund';
      expenseByFund.set(fid, (expenseByFund.get(fid) || 0) + amt);
      expenseByDay.set(tx.date, (expenseByDay.get(tx.date) || 0) + amt);
    }
  }

  const net = income - expense;
  const expenseRatio = income > 0 ? (expense / income) * 100 : null;
  const savingsRate = income > 0 ? (net / income) * 100 : null;

  const isGlobalScope = !scopeIds;
  const formatLabel = (f) => {
    if (isGlobalScope && f.parentId) {
      const parent = fundMap.get(f.parentId);
      return parent ? `${f.name} (${parent.name})` : f.name;
    }
    return f.name;
  };

  const expenseBreakdown = Array.from(expenseByFund.entries())
    .map(([fid, amount]) => {
      const rawFund = fundMap.get(fid) || { id: fid, name: 'Quỹ khác', color: '#64748b', icon: 'wallet', parentId: null };
      const fund = { ...rawFund, displayName: formatLabel(rawFund) };
      return {
        fundId: fid,
        fund,
        amount,
        percent: expense > 0 ? (amount / expense) * 100 : 0
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const incomeBreakdown = Array.from(incomeByFund.entries())
    .map(([fid, amount]) => {
      const rawFund = fundMap.get(fid) || { id: fid, name: 'Quỹ khác', color: '#059669', icon: 'wallet', parentId: null };
      const fund = { ...rawFund, displayName: formatLabel(rawFund) };
      return {
        fundId: fid,
        fund,
        amount,
        percent: income > 0 ? (amount / income) * 100 : 0
      };
    })
    .sort((a, b) => b.amount - a.amount);

  let highestSpendDay = null;
  for (const [date, amount] of expenseByDay.entries()) {
    if (!highestSpendDay || amount > highestSpendDay.amount) {
      highestSpendDay = { date, amount };
    }
  }

  return {
    startDate,
    endDate,
    income,
    expense,
    net,
    txCount,
    expenseRatio,
    savingsRate,
    expenseBreakdown,
    incomeBreakdown,
    topExpenseFund: expenseBreakdown[0] || null,
    highestSpendDay,
    expenseByDay,
    incomeByDay
  };
}

export function computeStandardSummaries(transactions, funds, refDateStr = toDateStr()) {
  const week = getWeekRange(refDateStr);
  const month = getMonthRange(refDateStr.slice(0, 7));
  const year = getYearRange(Number(refDateStr.slice(0, 4)));

  return {
    day: computePeriodSummary(transactions, funds, refDateStr, refDateStr),
    week: computePeriodSummary(transactions, funds, week.start, week.end),
    month: computePeriodSummary(transactions, funds, month.start, month.end),
    year: computePeriodSummary(transactions, funds, year.start, year.end)
  };
}

export function computePercentChange(current, previous) {
  const diff = Math.round(current) - Math.round(previous);
  if (previous === 0) {
    return {
      diff,
      percent: current === 0 ? 0 : null,
      direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
    };
  }
  const pct = (diff / Math.abs(previous)) * 100;
  return {
    diff,
    percent: pct,
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'
  };
}

export function computeMonthlySeries(transactions, year, fundId = null, funds = null) {
  const scopeIds = funds ? getFundScopeIds(funds, fundId) : (fundId && fundId !== 'all' ? new Set([fundId]) : null);
  const months = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    monthStr: `${year}-${pad2(idx + 1)}`,
    label: `T${idx + 1}`,
    income: 0,
    expense: 0,
    net: 0
  }));

  const yearPrefix = `${year}-`;
  for (const tx of transactions) {
    if (!tx.date.startsWith(yearPrefix)) continue;
    if (scopeIds && !scopeIds.has(tx.fundId)) continue;
    const mIdx = Number(tx.date.slice(5, 7)) - 1;
    if (mIdx < 0 || mIdx > 11) continue;
    const amt = Math.round(Number(tx.amount) || 0);
    if (tx.type === 'income') months[mIdx].income += amt;
    else if (tx.type === 'expense') months[mIdx].expense += amt;
  }

  for (const m of months) {
    m.net = m.income - m.expense;
  }
  return months;
}

export function computeQuarterlySeries(transactions, year, fundId = null, funds = null) {
  const monthly = computeMonthlySeries(transactions, year, fundId, funds);
  return [1, 2, 3, 4].map((q) => {
    const slice = monthly.slice((q - 1) * 3, q * 3);
    const income = slice.reduce((s, m) => s + m.income, 0);
    const expense = slice.reduce((s, m) => s + m.expense, 0);
    return {
      quarter: q,
      label: `Quý ${q}/${year}`,
      shortLabel: `Q${q}`,
      income,
      expense,
      net: income - expense,
      range: getQuarterRange(year, q)
    };
  });
}

export function computeYearlySeries(transactions, fundId = null, funds = null) {
  const scopeIds = funds ? getFundScopeIds(funds, fundId) : (fundId && fundId !== 'all' ? new Set([fundId]) : null);
  const currentYear = new Date().getFullYear();
  const byYear = new Map([[currentYear, { year: currentYear, income: 0, expense: 0, net: 0 }]]);

  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    if (scopeIds && !scopeIds.has(tx.fundId)) continue;
    const y = Number(tx.date.slice(0, 4));
    if (!y) continue;
    if (!byYear.has(y)) byYear.set(y, { year: y, income: 0, expense: 0, net: 0 });
    const rec = byYear.get(y);
    const amt = Math.round(Number(tx.amount) || 0);
    if (tx.type === 'income') rec.income += amt;
    else rec.expense += amt;
  }

  const list = Array.from(byYear.values()).sort((a, b) => a.year - b.year);
  for (const item of list) {
    item.net = item.income - item.expense;
  }
  return list;
}

export function computeBalanceTrend(funds, transactions, startDate, endDate, fundId = null) {
  const scopeIds = getFundScopeIds(funds, fundId);
  const isScoped = Boolean(scopeIds);
  const initFunds = getInitialBalanceFundsForScope(funds, fundId);
  const scopedTxs = isScoped ? filterTransactionsByFund(transactions, fundId, funds) : transactions;

  let running = 0;
  for (const f of initFunds) {
    if (!f.startDate || f.startDate < startDate) {
      running += Math.round(Number(f.initialBalance) || 0);
    }
  }

  const deltaByDate = new Map();
  for (const f of initFunds) {
    if (f.startDate && f.startDate >= startDate && f.startDate <= endDate) {
      deltaByDate.set(f.startDate, (deltaByDate.get(f.startDate) || 0) + Math.round(Number(f.initialBalance) || 0));
    }
  }

  for (const tx of scopedTxs) {
    const delta = isScoped ? getTxEffectOnFundSet(tx, scopeIds) : getTxEffectOnTotal(tx);
    if (tx.date < startDate) {
      running += delta;
    } else if (tx.date <= endDate) {
      deltaByDate.set(tx.date, (deltaByDate.get(tx.date) || 0) + delta);
    }
  }

  const points = [];
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');
  const totalDays = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const step = totalDays <= 45 ? 1 : totalDays <= 180 ? 3 : 7;

  const cursor = new Date(start);
  let idx = 0;
  while (cursor <= end) {
    const dStr = toDateStr(cursor);
    if (deltaByDate.has(dStr)) {
      running += deltaByDate.get(dStr);
    }
    if (idx % step === 0 || dStr === endDate) {
      points.push({ date: dStr, balance: running });
    }
    cursor.setDate(cursor.getDate() + 1);
    idx++;
  }
  return points;
}

/**
 * Compute monthly spending limit status for funds that have monthlyLimit > 0.
 * Supports optional `scopeFundId` (e.g., check limits within one Parent Fund or globally).
 */
export function computeFundLimitsStatus(funds, transactions, monthStr = toMonthStr(), scopeFundId = null) {
  const { start, end } = getMonthRange(monthStr);
  const scopeIds = getFundScopeIds(funds, scopeFundId);
  const fundMap = new Map((funds || []).map((f) => [f.id, f]));

  const limitedFunds = (funds || []).filter((f) => {
    if (Math.round(Number(f.monthlyLimit) || 0) <= 0) return false;
    if (scopeIds && !scopeIds.has(f.id)) return false;
    return true;
  });

  const spentByFund = new Map();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (tx.date < start || tx.date > end) continue;
    if (!tx.fundId) continue;
    spentByFund.set(tx.fundId, (spentByFund.get(tx.fundId) || 0) + Math.round(Number(tx.amount) || 0));
  }

  let totalLimit = 0;
  let totalSpent = 0;
  const items = limitedFunds.map((rawFund) => {
    const limit = Math.round(Number(rawFund.monthlyLimit) || 0);
    // If a parent fund has a limit, count spending across its whole group; if sub-fund, count its own spending
    let spent = spentByFund.get(rawFund.id) || 0;
    if (!rawFund.parentId) {
      for (const child of funds) {
        if (child.parentId === rawFund.id) {
          spent += spentByFund.get(child.id) || 0;
        }
      }
    }
    const remaining = limit - spent;
    const percent = limit > 0 ? (spent / limit) * 100 : 0;
    let status = 'ok';
    if (percent >= 100) status = 'exceeded';
    else if (percent >= 80) status = 'warning';

    totalLimit += limit;
    totalSpent += spent;

    const parent = rawFund.parentId ? fundMap.get(rawFund.parentId) : null;
    const fund = {
      ...rawFund,
      displayName: parent ? `${rawFund.name} (${parent.name})` : rawFund.name
    };

    return {
      fund,
      limit,
      spent,
      remaining,
      percent,
      status
    };
  }).sort((a, b) => b.percent - a.percent);

  const totalPercent = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
  const alerts = items.filter((i) => i.status === 'warning' || i.status === 'exceeded');

  return {
    month: monthStr,
    items,
    alerts,
    totalLimit,
    totalSpent,
    totalRemaining: totalLimit - totalSpent,
    totalPercent,
    overallStatus: totalPercent >= 100 ? 'exceeded' : totalPercent >= 80 ? 'warning' : 'ok'
  };
}
