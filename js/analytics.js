/**
 * Automated Vietnamese Financial Analysis & Evaluation Engine.
 * Strictly computes insights from REAL recorded transactions across 2-level Funds (Quỹ lớn & Quỹ nhỏ).
 */

import {
  computePeriodSummary,
  computePercentChange,
  computeFundLimitsStatus,
  computeFundBalances,
  getFundScopeIds
} from './financeEngine.js';
import {
  getMonthRange,
  getPrevMonthStr,
  getDaysInMonth,
  toDateStr,
  toMonthStr,
  formatVND,
  formatMonthVN,
  formatPercent,
  daysBetweenInclusive
} from './utils.js';

export function computeMonthlyAnalysis(state, targetMonth = toMonthStr(), fundId = 'all') {
  const { funds, transactions } = state;
  const todayStr = toDateStr();
  const currentMonthStr = toMonthStr();
  const scopeIds = getFundScopeIds(funds, fundId);

  const curRange = getMonthRange(targetMonth);
  const prevMonth = getPrevMonthStr(targetMonth);
  const prevRange = getMonthRange(prevMonth);

  const curSummary = computePeriodSummary(transactions, funds, curRange.start, curRange.end, fundId);
  const prevSummary = computePeriodSummary(transactions, funds, prevRange.start, prevRange.end, fundId);
  const limitStatus = computeFundLimitsStatus(funds, transactions, targetMonth, fundId);
  const fundState = computeFundBalances(funds, transactions);

  const expenseChange = computePercentChange(curSummary.expense, prevSummary.expense);
  const incomeChange = computePercentChange(curSummary.income, prevSummary.income);

  const [ty, tm] = targetMonth.split('-').map(Number);
  const totalDaysInMonth = getDaysInMonth(ty, tm);
  let elapsedDays = totalDaysInMonth;
  if (targetMonth === currentMonthStr) {
    elapsedDays = Math.max(1, Number(todayStr.slice(8, 10)));
  } else if (targetMonth > currentMonthStr) {
    elapsedDays = 0;
  }

  const avgDailyExpense = elapsedDays > 0 && curSummary.expense > 0
    ? Math.round(curSummary.expense / elapsedDays)
    : 0;

  const monthBuckets = new Map();
  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    if (scopeIds && !scopeIds.has(tx.fundId)) continue;
    const m = tx.date.slice(0, 7);
    if (!monthBuckets.has(m)) monthBuckets.set(m, { income: 0, expense: 0 });
    const b = monthBuckets.get(m);
    const amt = Math.round(Number(tx.amount) || 0);
    if (tx.type === 'income') b.income += amt;
    else b.expense += amt;
  }
  const activeMonthCount = monthBuckets.size;
  let totalAllNet = 0;
  for (const b of monthBuckets.values()) {
    totalAllNet += (b.income - b.expense);
  }
  const avgMonthlySavings = activeMonthCount > 0 ? Math.round(totalAllNet / activeMonthCount) : null;

  // Anomaly detection: funds surging compared to previous month (>= 30% & >= 100.000 đ)
  const prevFundMap = new Map(prevSummary.expenseBreakdown.map((item) => [item.fundId, item.amount]));
  const anomalies = [];
  for (const item of curSummary.expenseBreakdown) {
    const prevAmt = prevFundMap.get(item.fundId) || 0;
    if (prevAmt > 0) {
      const ch = computePercentChange(item.amount, prevAmt);
      if (ch.percent !== null && ch.percent >= 30 && ch.diff >= 100_000) {
        anomalies.push({
          fund: item.fund,
          currentAmount: item.amount,
          previousAmount: prevAmt,
          diff: ch.diff,
          percent: ch.percent
        });
      }
    }
  }
  anomalies.sort((a, b) => b.percent - a.percent);

  const monthExpenses = transactions.filter(
    (t) =>
      t.type === 'expense' &&
      t.date >= curRange.start &&
      t.date <= curRange.end &&
      (!scopeIds || scopeIds.has(t.fundId))
  );
  let largestTx = null;
  if (monthExpenses.length > 0) {
    largestTx = monthExpenses.reduce((max, t) => (t.amount > max.amount ? t : max), monthExpenses[0]);
  }

  let incomeAdequacy = 'nodata';
  if (curSummary.income > 0 || curSummary.expense > 0) {
    if (curSummary.income === 0 && curSummary.expense > 0) incomeAdequacy = 'no_income';
    else if (curSummary.income >= curSummary.expense) incomeAdequacy = 'sufficient';
    else incomeAdequacy = 'deficit';
  }

  let scopedBalance = fundState.totalBalance;
  if (fundId && fundId !== 'all') {
    const info = fundState.byFundId.get(fundId);
    if (info) {
      scopedBalance = info.isParent ? info.groupBalance : info.currentBalance;
    }
  }

  let projection = null;
  if (targetMonth === currentMonthStr && elapsedDays > 0 && curSummary.expense > 0) {
    const remainingDays = Math.max(0, totalDaysInMonth - elapsedDays);
    const projectedMonthExpense = Math.round(avgDailyExpense * totalDaysInMonth);
    const projectedAdditionalExpense = Math.max(0, projectedMonthExpense - curSummary.expense);
    const projectedEndOfMonthBalance = scopedBalance - projectedAdditionalExpense;
    const projectedMonthNet = curSummary.income - projectedMonthExpense;
    projection = {
      elapsedDays,
      remainingDays,
      totalDaysInMonth,
      avgDailyExpense,
      projectedMonthExpense,
      projectedAdditionalExpense,
      projectedEndOfMonthBalance,
      projectedMonthNet
    };
  }

  const comments = [];
  const hasAnyMonthData = curSummary.income > 0 || curSummary.expense > 0;

  if (!hasAnyMonthData) {
    comments.push({
      tone: 'neutral',
      text: `Chưa có giao dịch thu hoặc chi nào trong ${formatMonthVN(targetMonth)}.`
    });
  } else {
    if (limitStatus.alerts.length > 0) {
      const exceededFunds = limitStatus.items.filter((i) => i.status === 'exceeded');
      const warningFunds = limitStatus.items.filter((i) => i.status === 'warning');
      if (exceededFunds.length > 0) {
        const names = exceededFunds.slice(0, 2).map((i) => `${i.fund.displayName || i.fund.name} (${formatPercent(i.percent, 0)})`).join(', ');
        comments.push({
          tone: 'danger',
          text: `Quỹ đã vượt hạn mức tháng: ${names}.`
        });
      }
      if (warningFunds.length > 0) {
        const names = warningFunds.slice(0, 2).map((i) => `${i.fund.displayName || i.fund.name} (${formatPercent(i.percent, 0)})`).join(', ');
        comments.push({
          tone: 'warning',
          text: `Quỹ sắp chạm hạn mức tháng: ${names}.`
        });
      }
    }

    if (prevSummary.expense > 0 && curSummary.expense > 0) {
      if (expenseChange.diff > 0) {
        comments.push({
          tone: expenseChange.percent >= 20 ? 'warning' : 'neutral',
          text: `Chi tiêu ${formatMonthVN(targetMonth)} tăng ${formatVND(expenseChange.diff)} (+${formatPercent(expenseChange.percent, 1)}) so với ${formatMonthVN(prevMonth)}.`
        });
      } else if (expenseChange.diff < 0) {
        comments.push({
          tone: 'positive',
          text: `Chi tiêu ${formatMonthVN(targetMonth)} giảm ${formatVND(Math.abs(expenseChange.diff))} (${formatPercent(expenseChange.percent, 1)}) so với ${formatMonthVN(prevMonth)}.`
        });
      }
    }

    if (anomalies.length > 0) {
      const top = anomalies[0];
      comments.push({
        tone: 'warning',
        text: `Quỹ "${top.fund.displayName || top.fund.name}" chi tăng +${formatPercent(top.percent, 0)} (+${formatVND(top.diff)}) so với tháng trước.`
      });
    }

    if (curSummary.topExpenseFund) {
      const top = curSummary.topExpenseFund;
      comments.push({
        tone: 'info',
        text: `Quỹ chi nhiều nhất là "${top.fund.displayName || top.fund.name}" với ${formatVND(top.amount)} (${formatPercent(top.percent, 1)} tổng chi).`
      });
    }

    if (incomeAdequacy === 'sufficient') {
      comments.push({
        tone: 'positive',
        text: `Thu nhập đáp ứng tốt chi tiêu, còn dư ${formatVND(curSummary.net)} (tiết kiệm ${formatPercent(curSummary.savingsRate, 1)}).`
      });
    } else if (incomeAdequacy === 'deficit') {
      comments.push({
        tone: 'danger',
        text: `Chi tiêu đang vượt thu nhập ${formatVND(Math.abs(curSummary.net))}.`
      });
    }
  }

  return {
    targetMonth,
    prevMonth,
    curSummary,
    prevSummary,
    limitStatus,
    expenseChange,
    incomeChange,
    elapsedDays,
    totalDaysInMonth,
    avgDailyExpense,
    avgMonthlySavings,
    activeMonthCount,
    anomalies,
    largestTx,
    incomeAdequacy,
    projection,
    comments
  };
}

export function computeRangeDailyAvg(expense, startDate, endDate) {
  const today = toDateStr();
  const effectiveEnd = endDate > today && startDate <= today ? today : endDate;
  const days = daysBetweenInclusive(startDate, effectiveEnd);
  return Math.round(expense / days);
}
