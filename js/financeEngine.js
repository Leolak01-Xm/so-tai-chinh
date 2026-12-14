/**
 * Pure, deterministic financial calculation engine.
 *
 * Guarantees:
 * - All monetary math uses exact integer VND (no floating-point drift).
 * - Distinct handling of 4 record types:
 *   1. 'income'     : adds to fundId, counts toward personal income
 *   2. 'expense'    : subtracts from fundId, counts toward personal expense
 *   3. 'transfer'   : subtracts from fromFundId, adds to toFundId;
 *                     NEVER counts as personal income/expense; NEVER changes total wealth
 *   4. 'adjustment' : adds signed delta (`amount`, can be positive or negative) to fundId;
 *                     NEVER counts as personal income/expense; adjusts fund & total balance
 * - Running balances are always derived chronologically from initialBalance + history.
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

/**
 * Exact signed effect of a transaction on a specific fundId.
 */
export function getTxEffectOnFund(tx, fundId) {
  const amt = Math.round(Number(tx.amount) || 0);
  if (tx.type === 'income') {
    return tx.fundId === fundId ? amt : 0;
  }
  if (tx.type === 'expense') {
    return tx.fundId === fundId ? -amt : 0;
  }
  if (tx.type === 'transfer') {
    let delta = 0;
    if (tx.fromFundId === fundId) delta -= amt;
    if (tx.toFundId === fundId) delta += amt;
    return delta;
  }
  if (tx.type === 'adjustment') {
    return tx.fundId === fundId ? amt : 0;
  }
  return 0;
}

/**
 * Exact signed effect of a transaction on total net worth across ALL funds.
 * Note: transfer effect is ALWAYS 0!
 */
export function getTxEffectOnTotal(tx) {
  const amt = Math.round(Number(tx.amount) || 0);
  if (tx.type === 'income') return amt;
  if (tx.type === 'expense') return -amt;
  if (tx.type === 'transfer') return 0;
  if (tx.type === 'adjustment') return amt;
  return 0;
}

/**
 * Compute current balance & lifetime stats for every fund.
 * Optional `upToDate` (YYYY-MM-DD inclusive) computes historical balance on that date.
 */
export function computeFundBalances(funds, transactions, upToDate = null) {
  const map = new Map();
  for (const f of funds) {
    const initial = Math.round(Number(f.initialBalance) || 0);
    // If checking historical balance BEFORE the fund's startDate, only count if no upToDate or startDate <= upToDate
    const includedAtDate = !upToDate || !f.startDate || f.startDate <= upToDate;
    map.set(f.id, {
      fund: f,
      initialBalance: includedAtDate ? initial : 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      adjustment: 0,
      currentBalance: includedAtDate ? initial : 0,
      txCount: 0
    });
  }

  for (const tx of transactions) {
    if (upToDate && tx.date > upToDate) continue;
    const amt = Math.round(Number(tx.amount) || 0);

    if (tx.type === 'income') {
      const s = map.get(tx.fundId);
      if (s) {
        s.income += amt;
        s.currentBalance += amt;
        s.txCount += 1;
      }
    } else if (tx.type === 'expense') {
      const s = map.get(tx.fundId);
      if (s) {
        s.expense += amt;
        s.currentBalance -= amt;
        s.txCount += 1;
      }
    } else if (tx.type === 'transfer') {
      const fromS = map.get(tx.fromFundId);
      const toS = map.get(tx.toFundId);
      if (fromS) {
        fromS.transferOut += amt;
        fromS.currentBalance -= amt;
        fromS.txCount += 1;
      }
      if (toS) {
        toS.transferIn += amt;
        toS.currentBalance += amt;
        toS.txCount += 1;
      }
    } else if (tx.type === 'adjustment') {
      const s = map.get(tx.fundId);
      if (s) {
        s.adjustment += amt;
        s.currentBalance += amt;
        s.txCount += 1;
      }
    }
  }

  let totalBalance = 0;
  let largestFund = null;
  for (const entry of map.values()) {
    totalBalance += entry.currentBalance;
    if (!largestFund || entry.currentBalance > largestFund.currentBalance) {
      largestFund = entry;
    }
  }

  return {
    byFundId: map,
    list: Array.from(map.values()),
    totalBalance,
    largestFund
  };
}

/**
 * Filter transactions touching a given fund (or all funds if fundId is null/all).
 */
export function filterTransactionsByFund(transactions, fundId) {
  if (!fundId || fundId === 'all') return transactions;
  return transactions.filter(
    (tx) => tx.fundId === fundId || tx.fromFundId === fundId || tx.toFundId === fundId
  );
}

/**
 * Compute daily summary and exact end-of-day balance for a specific date (YYYY-MM-DD),
 * either for one fundId or across all funds (fundId = null | 'all').
 */
export function computeDaySummary(funds, transactions, dateStr, fundId = null) {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
  const scoped = filterTransactionsByFund(transactions, isSingleFund ? fundId : null);

  let openingBalance = 0;
  if (isSingleFund) {
    const f = funds.find((x) => x.id === fundId);
    if (f && (!f.startDate || f.startDate <= dateStr)) {
      openingBalance = Math.round(Number(f.initialBalance) || 0);
    }
  } else {
    for (const f of funds) {
      if (!f.startDate || f.startDate <= dateStr) {
        openingBalance += Math.round(Number(f.initialBalance) || 0);
      }
    }
  }

  const dayTxs = [];
  let income = 0;
  let expense = 0;
  let transferIn = 0;
  let transferOut = 0;
  let adjustment = 0;
  let netBalanceChangeDay = 0;

  for (const tx of scoped) {
    if (tx.date < dateStr) {
      openingBalance += isSingleFund ? getTxEffectOnFund(tx, fundId) : getTxEffectOnTotal(tx);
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
        if (isSingleFund) {
          if (tx.toFundId === fundId) {
            transferIn += amt;
            netBalanceChangeDay += amt;
          }
          if (tx.fromFundId === fundId) {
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
    fundId: isSingleFund ? fundId : 'all',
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
 * Efficiently compute calendar day cells for an entire month (YYYY-MM),
 * including exact chronological end-of-day balance for EVERY day in the month!
 */
export function computeMonthCalendarData(funds, transactions, year, month1Based, fundId = null) {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
  const daysInMonth = getDaysInMonth(year, month1Based);
  const monthPrefix = `${year}-${pad2(month1Based)}`;
  const firstDate = `${monthPrefix}-01`;
  const lastDate = `${monthPrefix}-${pad2(daysInMonth)}`;

  const scoped = filterTransactionsByFund(transactions, isSingleFund ? fundId : null);

  // Compute running balance right BEFORE day 1 of this month
  let runningBalance = 0;
  const relevantFunds = isSingleFund ? funds.filter((f) => f.id === fundId) : funds;
  for (const f of relevantFunds) {
    if (!f.startDate || f.startDate < firstDate) {
      runningBalance += Math.round(Number(f.initialBalance) || 0);
    }
  }

  // Group funds starting WITHIN this month by their startDate
  const fundStartByDate = new Map();
  for (const f of relevantFunds) {
    if (f.startDate && f.startDate >= firstDate && f.startDate <= lastDate) {
      fundStartByDate.set(f.startDate, (fundStartByDate.get(f.startDate) || 0) + Math.round(Number(f.initialBalance) || 0));
    }
  }

  // Accumulate prior transactions (< firstDate) and bucket current-month transactions by date
  const txsByDate = new Map();
  for (const tx of scoped) {
    if (tx.date < firstDate) {
      runningBalance += isSingleFund ? getTxEffectOnFund(tx, fundId) : getTxEffectOnTotal(tx);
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
        if (isSingleFund) {
          if (tx.toFundId === fundId) {
            transferIn += amt;
            runningBalance += amt;
          }
          if (tx.fromFundId === fundId) {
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
 * Excludes transfers and adjustments from income/expense totals!
 */
export function computePeriodSummary(transactions, categories, startDate, endDate, fundId = null) {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
  const catMap = new Map(categories.map((c) => [c.id, c]));

  let income = 0;
  let expense = 0;
  let txCount = 0;
  const expenseByCategory = new Map();
  const incomeByCategory = new Map();
  const expenseByDay = new Map();
  const incomeByDay = new Map();

  for (const tx of transactions) {
    if (tx.date < startDate || tx.date > endDate) continue;
    if (isSingleFund && tx.fundId !== fundId) continue;

    const amt = Math.round(Number(tx.amount) || 0);
    if (tx.type === 'income') {
      income += amt;
      txCount += 1;
      const cid = tx.categoryId || 'cat_inc_other';
      incomeByCategory.set(cid, (incomeByCategory.get(cid) || 0) + amt);
      incomeByDay.set(tx.date, (incomeByDay.get(tx.date) || 0) + amt);
    } else if (tx.type === 'expense') {
      expense += amt;
      txCount += 1;
      const cid = tx.categoryId || 'cat_exp_other';
      expenseByCategory.set(cid, (expenseByCategory.get(cid) || 0) + amt);
      expenseByDay.set(tx.date, (expenseByDay.get(tx.date) || 0) + amt);
    }
  }

  const net = income - expense;
  const expenseRatio = income > 0 ? (expense / income) * 100 : null;
  const savingsRate = income > 0 ? (net / income) * 100 : null;

  const expenseBreakdown = Array.from(expenseByCategory.entries())
    .map(([categoryId, amount]) => {
      const cat = catMap.get(categoryId) || { id: categoryId, name: 'Các khoản chi khác', color: '#64748b', icon: 'tag' };
      return {
        categoryId,
        category: cat,
        amount,
        percent: expense > 0 ? (amount / expense) * 100 : 0
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const incomeBreakdown = Array.from(incomeByCategory.entries())
    .map(([categoryId, amount]) => {
      const cat = catMap.get(categoryId) || { id: categoryId, name: 'Thu nhập khác', color: '#16a34a', icon: 'coins' };
      return {
        categoryId,
        category: cat,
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
    topExpenseCategory: expenseBreakdown[0] || null,
    highestSpendDay,
    expenseByDay,
    incomeByDay
  };
}

/**
 * Compute standard quick summaries (Today, Current Week, Current Month, Current Year).
 */
export function computeStandardSummaries(transactions, categories, refDateStr = toDateStr()) {
  const week = getWeekRange(refDateStr);
  const month = getMonthRange(refDateStr.slice(0, 7));
  const year = getYearRange(Number(refDateStr.slice(0, 4)));

  return {
    day: computePeriodSummary(transactions, categories, refDateStr, refDateStr),
    week: computePeriodSummary(transactions, categories, week.start, week.end),
    month: computePeriodSummary(transactions, categories, month.start, month.end),
    year: computePeriodSummary(transactions, categories, year.start, year.end)
  };
}

/**
 * Safe percentage change between current and previous values.
 */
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

/**
 * Compute monthly income vs expense series for a given year (12 months).
 */
export function computeMonthlySeries(transactions, year, fundId = null) {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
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
    if (isSingleFund && tx.fundId !== fundId) continue;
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

/**
 * Compute quarterly series (Q1..Q4) for a given year.
 */
export function computeQuarterlySeries(transactions, year, fundId = null) {
  const monthly = computeMonthlySeries(transactions, year, fundId);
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

/**
 * Compute yearly comparison across all years present in transactions (plus current year).
 */
export function computeYearlySeries(transactions, fundId = null) {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
  const currentYear = new Date().getFullYear();
  const byYear = new Map([[currentYear, { year: currentYear, income: 0, expense: 0, net: 0 }]]);

  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    if (isSingleFund && tx.fundId !== fundId) continue;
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

/**
 * Compute balance evolution curve over [startDate, endDate] for a fund or all funds.
 * Returns array of { date, balance }.
 */
export function computeBalanceTrend(funds, transactions, startDate, endDate, fundId = null) {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
  const relevantFunds = isSingleFund ? funds.filter((f) => f.id === fundId) : funds;
  const scoped = filterTransactionsByFund(transactions, isSingleFund ? fundId : null);

  let running = 0;
  for (const f of relevantFunds) {
    if (!f.startDate || f.startDate < startDate) {
      running += Math.round(Number(f.initialBalance) || 0);
    }
  }

  const deltaByDate = new Map();
  for (const f of relevantFunds) {
    if (f.startDate && f.startDate >= startDate && f.startDate <= endDate) {
      deltaByDate.set(f.startDate, (deltaByDate.get(f.startDate) || 0) + Math.round(Number(f.initialBalance) || 0));
    }
  }

  for (const tx of scoped) {
    const delta = isSingleFund ? getTxEffectOnFund(tx, fundId) : getTxEffectOnTotal(tx);
    if (tx.date < startDate) {
      running += delta;
    } else if (tx.date <= endDate) {
      deltaByDate.set(tx.date, (deltaByDate.get(tx.date) || 0) + delta);
    }
  }

  // Generate evenly spaced date points (every day if <= 62 days, otherwise weekly/monthly sampling)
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
 * Compute budget status for a given month (YYYY-MM).
 */
export function computeMonthlyBudgets(budgets, transactions, categories, monthStr = toMonthStr()) {
  const { start, end } = getMonthRange(monthStr);
  const monthBudgets = budgets.filter((b) => b.month === monthStr && Math.round(Number(b.limit) || 0) > 0);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const spentByCat = new Map();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (tx.date < start || tx.date > end) continue;
    const cid = tx.categoryId || 'cat_exp_other';
    spentByCat.set(cid, (spentByCat.get(cid) || 0) + Math.round(Number(tx.amount) || 0));
  }

  let totalLimit = 0;
  let totalSpentInBudgeted = 0;
  const items = monthBudgets.map((b) => {
    const limit = Math.round(Number(b.limit) || 0);
    const spent = spentByCat.get(b.categoryId) || 0;
    const remaining = limit - spent;
    const percent = limit > 0 ? (spent / limit) * 100 : 0;
    let status = 'ok';
    if (percent >= 100) status = 'exceeded';
    else if (percent >= 80) status = 'warning';

    totalLimit += limit;
    totalSpentInBudgeted += spent;

    return {
      budget: b,
      category: catMap.get(b.categoryId) || { id: b.categoryId, name: 'Danh mục đã xóa', color: '#64748b', icon: 'tag' },
      limit,
      spent,
      remaining,
      percent,
      status
    };
  }).sort((a, b) => b.percent - a.percent);

  const totalPercent = totalLimit > 0 ? (totalSpentInBudgeted / totalLimit) * 100 : 0;
  const alerts = items.filter((i) => i.status === 'warning' || i.status === 'exceeded');

  return {
    month: monthStr,
    items,
    alerts,
    totalLimit,
    totalSpent: totalSpentInBudgeted,
    totalRemaining: totalLimit - totalSpentInBudgeted,
    totalPercent,
    overallStatus: totalPercent >= 100 ? 'exceeded' : totalPercent >= 80 ? 'warning' : 'ok'
  };
}
