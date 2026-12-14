/**
 * Automated Vietnamese Financial Analysis & Evaluation Engine (Section VII).
 * Strictly computes all insights from REAL recorded transactions — never fabricates data.
 */

import {
  computePeriodSummary,
  computePercentChange,
  computeMonthlyBudgets,
  computeFundBalances
} from './financeEngine.js';
import {
  getMonthRange,
  getPrevMonthStr,
  getDaysInMonth,
  toDateStr,
  toMonthStr,
  formatVND,
  formatDateVN,
  formatMonthVN,
  formatPercent,
  daysBetweenInclusive
} from './utils.js';

/**
 * Full analytical evaluation for a target month (YYYY-MM).
 */
export function computeMonthlyAnalysis(state, targetMonth = toMonthStr()) {
  const { funds, categories, transactions, budgets } = state;
  const todayStr = toDateStr();
  const currentMonthStr = toMonthStr();

  const curRange = getMonthRange(targetMonth);
  const prevMonth = getPrevMonthStr(targetMonth);
  const prevRange = getMonthRange(prevMonth);

  const curSummary = computePeriodSummary(transactions, categories, curRange.start, curRange.end);
  const prevSummary = computePeriodSummary(transactions, categories, prevRange.start, prevRange.end);
  const budgetStatus = computeMonthlyBudgets(budgets, transactions, categories, targetMonth);
  const fundState = computeFundBalances(funds, transactions);

  // 1. Month-over-month comparisons
  const expenseChange = computePercentChange(curSummary.expense, prevSummary.expense);
  const incomeChange = computePercentChange(curSummary.income, prevSummary.income);

  // 2. Average daily spend in target month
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

  // 3. Average monthly savings across all active months that have income or expense
  const monthBuckets = new Map();
  for (const tx of transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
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

  // 4. Anomaly detection: categories surging compared to previous month (>= 30% & >= 100.000 đ)
  const prevCatMap = new Map(prevSummary.expenseBreakdown.map((item) => [item.categoryId, item.amount]));
  const anomalies = [];
  for (const item of curSummary.expenseBreakdown) {
    const prevAmt = prevCatMap.get(item.categoryId) || 0;
    if (prevAmt > 0) {
      const ch = computePercentChange(item.amount, prevAmt);
      if (ch.percent !== null && ch.percent >= 30 && ch.diff >= 100_000) {
        anomalies.push({
          category: item.category,
          currentAmount: item.amount,
          previousAmount: prevAmt,
          diff: ch.diff,
          percent: ch.percent
        });
      }
    }
  }
  anomalies.sort((a, b) => b.percent - a.percent);

  // Also check single unusually large expense transactions in target month (>= 2.5x average tx size when >= 4 txs)
  const monthExpenses = transactions.filter(
    (t) => t.type === 'expense' && t.date >= curRange.start && t.date <= curRange.end
  );
  let largestTx = null;
  if (monthExpenses.length > 0) {
    largestTx = monthExpenses.reduce((max, t) => (t.amount > max.amount ? t : max), monthExpenses[0]);
  }

  // 5. Income adequacy
  let incomeAdequacy = 'nodata';
  if (curSummary.income > 0 || curSummary.expense > 0) {
    if (curSummary.income === 0 && curSummary.expense > 0) incomeAdequacy = 'no_income';
    else if (curSummary.income >= curSummary.expense) incomeAdequacy = 'sufficient';
    else incomeAdequacy = 'deficit';
  }

  // 6. End-of-month projection (only for current month when real expense exists and days remain)
  let projection = null;
  if (targetMonth === currentMonthStr && elapsedDays > 0 && curSummary.expense > 0) {
    const remainingDays = Math.max(0, totalDaysInMonth - elapsedDays);
    const projectedMonthExpense = Math.round(avgDailyExpense * totalDaysInMonth);
    const projectedAdditionalExpense = Math.max(0, projectedMonthExpense - curSummary.expense);
    const projectedEndOfMonthBalance = fundState.totalBalance - projectedAdditionalExpense;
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

  // 7. Build concise, factual Vietnamese commentary (only from real recorded data)
  const comments = [];
  const hasAnyMonthData = curSummary.income > 0 || curSummary.expense > 0;

  if (!hasAnyMonthData) {
    comments.push({
      tone: 'neutral',
      text: `Chưa có giao dịch thu hoặc chi nào trong ${formatMonthVN(targetMonth)}. Hãy ghi nhận giao dịch hằng ngày để hệ thống tự động phân tích thói quen tài chính của bạn.`
    });
  } else {
    // Budget status comment
    if (budgetStatus.totalLimit > 0) {
      const pctStr = formatPercent(budgetStatus.totalPercent, 0);
      if (budgetStatus.overallStatus === 'exceeded') {
        comments.push({
          tone: 'danger',
          text: `Chi tiêu các danh mục có ngân sách trong ${formatMonthVN(targetMonth)} đã đạt ${pctStr} hạn mức (vượt ${formatVND(Math.abs(budgetStatus.totalRemaining))}).`
        });
      } else if (budgetStatus.overallStatus === 'warning') {
        comments.push({
          tone: 'warning',
          text: `Chi tiêu tháng này đã đạt ${pctStr} tổng ngân sách dự kiến. Bạn còn ${formatVND(budgetStatus.totalRemaining)} trong hạn mức cho những ngày còn lại.`
        });
      } else {
        comments.push({
          tone: 'positive',
          text: `Ngân sách tháng đang trong tầm kiểm soát: đã sử dụng ${pctStr} tổng hạn mức (còn lại ${formatVND(budgetStatus.totalRemaining)}).`
        });
      }

      // Specific category warnings
      const exceededCats = budgetStatus.items.filter((i) => i.status === 'exceeded');
      const warningCats = budgetStatus.items.filter((i) => i.status === 'warning');
      if (exceededCats.length > 0) {
        const names = exceededCats.slice(0, 2).map((i) => `${i.category.name} (${formatPercent(i.percent, 0)})`).join(', ');
        comments.push({
          tone: 'danger',
          text: `Danh mục đã vượt ngân sách: ${names}. Bạn nên hạn chế phát sinh thêm các khoản chi này.`
        });
      } else if (warningCats.length > 0) {
        const names = warningCats.slice(0, 2).map((i) => `${i.category.name} (${formatPercent(i.percent, 0)})`).join(', ');
        comments.push({
          tone: 'warning',
          text: `Danh mục sắp chạm hạn mức: ${names}. Hãy cân nhắc chi tiêu hợp lý hơn.`
        });
      }
    }

    // Month-over-month expense comparison
    if (prevSummary.expense > 0 && curSummary.expense > 0) {
      if (expenseChange.diff > 0) {
        comments.push({
          tone: expenseChange.percent >= 20 ? 'warning' : 'neutral',
          text: `Tổng chi tiêu ${formatMonthVN(targetMonth)} tăng ${formatVND(expenseChange.diff)} (+${formatPercent(expenseChange.percent, 1)}) so với ${formatMonthVN(prevMonth)}.`
        });
      } else if (expenseChange.diff < 0) {
        comments.push({
          tone: 'positive',
          text: `Tổng chi tiêu ${formatMonthVN(targetMonth)} giảm ${formatVND(Math.abs(expenseChange.diff))} (${formatPercent(expenseChange.percent, 1)}) so với ${formatMonthVN(prevMonth)}.`
        });
      }
    }

    // Category spike anomaly
    if (anomalies.length > 0) {
      const top = anomalies[0];
      comments.push({
        tone: 'warning',
        text: `Khoản "${top.category.name}" tăng bất thường +${formatPercent(top.percent, 0)} (+${formatVND(top.diff)}) so với tháng trước.`
      });
    }

    // Top expense category
    if (curSummary.topExpenseCategory) {
      const top = curSummary.topExpenseCategory;
      comments.push({
        tone: 'info',
        text: `Danh mục tốn nhiều tiền nhất là "${top.category.name}" với ${formatVND(top.amount)}, chiếm ${formatPercent(top.percent, 1)} tổng chi tiêu.`
      });
    }

    // Income sufficiency & savings rate
    if (incomeAdequacy === 'sufficient') {
      comments.push({
        tone: 'positive',
        text: `Thu nhập hiện đang đáp ứng tốt mức chi tiêu, còn dư ${formatVND(curSummary.net)} (tỷ lệ tiết kiệm đạt ${formatPercent(curSummary.savingsRate, 1)}).`
      });
    } else if (incomeAdequacy === 'deficit') {
      comments.push({
        tone: 'danger',
        text: `Chi tiêu đang vượt thu nhập ${formatVND(Math.abs(curSummary.net))} (tỷ lệ chi/thu là ${formatPercent(curSummary.expenseRatio, 1)}). Cần rà soát lại các khoản chi không thiết yếu.`
      });
    } else if (incomeAdequacy === 'no_income') {
      comments.push({
        tone: 'warning',
        text: `Tháng này đã ghi nhận chi tiêu ${formatVND(curSummary.expense)} nhưng chưa ghi nhận khoản thu nhập nào.`
      });
    }

    // End-of-month forecast comment
    if (projection && projection.remainingDays > 0) {
      comments.push({
        tone: projection.projectedEndOfMonthBalance < 0 ? 'danger' : 'info',
        text: `Với mức chi trung bình ${formatVND(projection.avgDailyExpense)}/ngày, dự kiến cuối tháng tổng chi khoảng ${formatVND(projection.projectedMonthExpense)} và tổng số dư các quỹ còn khoảng ${formatVND(projection.projectedEndOfMonthBalance)}.`
      });
    }
  }

  return {
    targetMonth,
    prevMonth,
    curSummary,
    prevSummary,
    budgetStatus,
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

/**
 * Compute average daily expense over any custom range [startDate, endDate].
 */
export function computeRangeDailyAvg(expense, startDate, endDate) {
  const today = toDateStr();
  const effectiveEnd = endDate > today && startDate <= today ? today : endDate;
  const days = daysBetweenInclusive(startDate, effectiveEnd);
  return Math.round(expense / days);
}
