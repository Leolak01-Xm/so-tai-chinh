import { state } from '../store.js';
import {
  computeFundBalances,
  computePeriodSummary,
  computeStandardSummaries,
  computeMonthlySeries,
  computeBalanceTrend,
  computeMonthlyBudgets,
  sortTransactionsNewest
} from '../financeEngine.js';
import { computeMonthlyAnalysis } from '../analytics.js';
import {
  renderExpenseDoughnut,
  renderIncomeExpenseBar,
  renderBalanceLine
} from '../components/charts.js';
import { openQuickAddModal } from '../components/quickAddModal.js';
import { openFundModal } from '../components/fundModal.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatVND,
  formatDateVN,
  formatPercent,
  getWeekRange,
  getMonthRange,
  getQuarterRange,
  getYearRange,
  toDateStr,
  toMonthStr
} from '../utils.js';

function getSelectedPeriodRange(ui) {
  const today = toDateStr();
  const now = new Date();
  const y = now.getFullYear();
  const q = Math.floor(now.getMonth() / 3) + 1;

  switch (ui.dashboardPeriod) {
    case 'day':
      return { start: today, end: today, label: `Hôm nay (${formatDateVN(today)})` };
    case 'week': {
      const r = getWeekRange(today);
      return { ...r, label: `Tuần này (${formatDateVN(r.start)} – ${formatDateVN(r.end)})` };
    }
    case 'quarter': {
      const r = getQuarterRange(y, q);
      return { ...r, label: `Quý ${q}/${y}` };
    }
    case 'year': {
      const r = getYearRange(y);
      return { ...r, label: `Năm ${y}` };
    }
    case 'custom': {
      const s = ui.dashboardCustomStart || today;
      const e = ui.dashboardCustomEnd || today;
      const start = s <= e ? s : e;
      const end = s <= e ? e : s;
      return { start, end, label: `${formatDateVN(start)} – ${formatDateVN(end)}` };
    }
    case 'month':
    default: {
      const m = toMonthStr();
      const r = getMonthRange(m);
      return { ...r, label: `Tháng ${now.getMonth() + 1}/${y}` };
    }
  }
}

export function renderDashboardView(root, { navigate }) {
  const ui = state.ui;
  const today = toDateStr();
  const currentMonth = toMonthStr();
  const currentYear = new Date().getFullYear();

  const range = getSelectedPeriodRange(ui);
  const fundState = computeFundBalances(state.funds, state.transactions);
  const summary = computePeriodSummary(state.transactions, state.categories, range.start, range.end);
  const std = computeStandardSummaries(state.transactions, state.categories, today);
  const monthlySeries = computeMonthlySeries(state.transactions, currentYear);
  const trendPoints = computeBalanceTrend(state.funds, state.transactions, range.start, range.end);
  const budgetState = computeMonthlyBudgets(state.budgets, state.transactions, state.categories, currentMonth);
  const analysis = computeMonthlyAnalysis(state, currentMonth);

  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));
  const recentTxs = sortTransactionsNewest(state.transactions).slice(0, 6);

  const largestFundName = fundState.largestFund ? fundState.largestFund.fund.name : 'Chưa có quỹ';
  const largestFundBal = fundState.largestFund ? formatVND(fundState.largestFund.currentBalance) : '0 ₫';

  const topCatName = summary.topExpenseCategory ? summary.topExpenseCategory.category.name : 'Chưa phát sinh';
  const topCatAmt = summary.topExpenseCategory
    ? `${formatVND(summary.topExpenseCategory.amount)} (${formatPercent(summary.topExpenseCategory.percent, 0)})`
    : '0 ₫';

  const periodButtons = [
    { key: 'day', label: 'Ngày' },
    { key: 'week', label: 'Tuần' },
    { key: 'month', label: 'Tháng' },
    { key: 'quarter', label: 'Quý' },
    { key: 'year', label: 'Năm' },
    { key: 'custom', label: 'Tùy chọn' }
  ];

  const recentHTML =
    recentTxs.length > 0
      ? recentTxs
          .map((tx) => {
            let color = '#64748b';
            let ic = 'tag';
            let meta = formatDateVN(tx.date);
            let amtText = '';
            let cls = '';
            if (tx.type === 'income') {
              const c = catMap.get(tx.categoryId);
              const f = fundMap.get(tx.fundId);
              color = c?.color || '#10b981';
              ic = c?.icon || 'coins';
              meta += ` • ${c?.name || 'Thu'} • ${f?.name || ''}`;
              amtText = `+${formatVND(tx.amount)}`;
              cls = 'text-income';
            } else if (tx.type === 'expense') {
              const c = catMap.get(tx.categoryId);
              const f = fundMap.get(tx.fundId);
              color = c?.color || '#e11d48';
              ic = c?.icon || 'tag';
              meta += ` • ${c?.name || 'Chi'} • ${f?.name || ''}`;
              amtText = `-${formatVND(tx.amount)}`;
              cls = 'text-expense';
            } else if (tx.type === 'transfer') {
              color = '#2563eb';
              ic = 'transfer';
              meta += ` • ${fundMap.get(tx.fromFundId)?.name || '?'} → ${fundMap.get(tx.toFundId)?.name || '?'}`;
              amtText = formatVND(tx.amount);
              cls = 'text-transfer';
            } else {
              color = '#d97706';
              ic = 'sliders';
              meta += ` • Điều chỉnh • ${fundMap.get(tx.fundId)?.name || ''}`;
              amtText = formatVND(tx.amount, { signed: true });
              cls = 'text-warning';
            }
            return `
              <div class="tx-row" data-edit-recent="${tx.id}" style="cursor:pointer;">
                <div class="tx-left">
                  <div class="tx-icon" style="background:${color}">${icon(ic, 16)}</div>
                  <div class="tx-info">
                    <div class="tx-title">${escapeHTML(tx.title)}</div>
                    <div class="tx-meta">${escapeHTML(meta)}</div>
                  </div>
                </div>
                <div class="tx-amount tabular-nums ${cls}">${amtText}</div>
              </div>
            `;
          })
          .join('')
      : `
        <div class="empty-state" style="padding:24px 12px;">
          <div class="empty-state-icon">${icon('list', 22)}</div>
          <div>Chưa có giao dịch nào được ghi nhận.</div>
          <button type="button" class="btn btn-primary btn-sm" id="dash-empty-add">${icon('plus', 14)} Ghi giao dịch đầu tiên</button>
        </div>
      `;

  const fundStripHTML = fundState.list
    .slice(0, 6)
    .map(
      (item) => `
        <div class="fund-card" style="--fund-color:${item.fund.color};padding:13px 14px;gap:8px;" data-dash-fund="${item.fund.id}">
          <div class="row-wrap" style="gap:9px;flex-wrap:nowrap;">
            <div class="fund-icon-box" style="background:${item.fund.color};width:32px;height:32px;border-radius:8px;">${icon(item.fund.icon, 16)}</div>
            <div class="font-bold truncate" style="font-size:13.5px;">${escapeHTML(item.fund.name)}</div>
          </div>
          <div class="font-bold tabular-nums ${item.currentBalance < 0 ? 'text-expense' : ''}" style="font-size:17px;">${formatVND(item.currentBalance)}</div>
        </div>
      `
    )
    .join('');

  root.innerHTML = `
    <div class="section-stack">
      <!-- Period Filter Bar -->
      <div class="row-between">
        <div class="segmented" id="dash-period-tabs">
          ${periodButtons
            .map(
              (b) =>
                `<button type="button" class="seg-btn ${ui.dashboardPeriod === b.key ? 'active' : ''}" data-period="${b.key}">${b.label}</button>`
            )
            .join('')}
        </div>
        <div class="row-wrap ${ui.dashboardPeriod === 'custom' ? '' : 'hidden'}" id="dash-custom-range">
          <input type="date" id="dash-custom-start" class="input" style="width:auto;padding:6px 10px;" value="${escapeHTML(ui.dashboardCustomStart)}" />
          <span class="text-muted">đến</span>
          <input type="date" id="dash-custom-end" class="input" style="width:auto;padding:6px 10px;" value="${escapeHTML(ui.dashboardCustomEnd)}" />
        </div>
        <span class="badge badge-neutral">${escapeHTML(range.label)}</span>
      </div>

      <!-- Primary KPIs -->
      <div class="grid grid-4">
        <div class="kpi-card kpi-card-hero">
          <div class="kpi-top">
            <span class="kpi-label">Tổng tài sản tất cả quỹ</span>
            <span class="kpi-icon-badge" style="background:rgba(255,255,255,0.18);">${icon('wallet', 17)}</span>
          </div>
          <div class="kpi-value tabular-nums">${formatVND(fundState.totalBalance)}</div>
          <div class="kpi-meta">${fundState.list.length} quỹ đang quản lý</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tổng thu (${escapeHTML(range.label)})</span>
            <span class="kpi-icon-badge" style="background:var(--income-soft);color:var(--income);">${icon('arrowDownLeft', 17)}</span>
          </div>
          <div class="kpi-value tabular-nums text-income">+${formatVND(summary.income)}</div>
          <div class="kpi-meta">Hôm nay: +${formatVND(std.day.income)}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Tổng chi (${escapeHTML(range.label)})</span>
            <span class="kpi-icon-badge" style="background:var(--expense-soft);color:var(--expense);">${icon('arrowUpRight', 17)}</span>
          </div>
          <div class="kpi-value tabular-nums text-expense">-${formatVND(summary.expense)}</div>
          <div class="kpi-meta">Tỷ lệ chi / thu: <strong>${summary.expenseRatio !== null ? formatPercent(summary.expenseRatio, 1) : '—'}</strong></div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Còn lại sau thu – chi</span>
            <span class="kpi-icon-badge" style="background:var(--primary-soft);color:var(--primary-text);">${icon('piggy', 17)}</span>
          </div>
          <div class="kpi-value tabular-nums ${summary.net >= 0 ? 'text-income' : 'text-expense'}">${formatVND(summary.net, { signed: true })}</div>
          <div class="kpi-meta">Tỷ lệ tiết kiệm: <strong>${summary.savingsRate !== null ? formatPercent(summary.savingsRate, 1) : '—'}</strong></div>
        </div>
      </div>

      <!-- Secondary Highlights + 4-Period Quick Strip -->
      <div class="grid grid-3">
        <div class="kpi-card">
          <span class="kpi-label">Quỹ có số dư lớn nhất</span>
          <div class="font-bold truncate" style="font-size:16px;">${escapeHTML(largestFundName)}</div>
          <div class="font-bold tabular-nums text-primary">${largestFundBal}</div>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Danh mục chi tiêu nhiều nhất</span>
          <div class="font-bold truncate" style="font-size:16px;">${escapeHTML(topCatName)}</div>
          <div class="font-bold tabular-nums text-expense">${topCatAmt}</div>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Tổng hợp nhanh Thu / Chi</span>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;font-size:12px;" class="tabular-nums">
            <span class="text-muted">Tuần này:</span>
            <span class="text-right"><span class="text-income">+${formatVND(std.week.income, { showSymbol: false })}</span> / <span class="text-expense">-${formatVND(std.week.expense, { showSymbol: false })}</span></span>
            <span class="text-muted">Tháng này:</span>
            <span class="text-right"><span class="text-income">+${formatVND(std.month.income, { showSymbol: false })}</span> / <span class="text-expense">-${formatVND(std.month.expense, { showSymbol: false })}</span></span>
            <span class="text-muted">Năm nay:</span>
            <span class="text-right"><span class="text-income">+${formatVND(std.year.income, { showSymbol: false })}</span> / <span class="text-expense">-${formatVND(std.year.expense, { showSymbol: false })}</span></span>
          </div>
        </div>
      </div>

      <!-- Budget Alerts & Smart Insights -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icon('sparkles', 17)} Nhận xét tự động (dữ liệu thực tế)</h3>
              <p class="card-subtitle">Đánh giá tình hình tài chính tháng hiện tại</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-open-reports">Xem chi tiết</button>
          </div>
          <div class="insight-list">
            ${analysis.comments
              .slice(0, 4)
              .map((c) => `<div class="insight-item ${c.tone}">${escapeHTML(c.text)}</div>`)
              .join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icon('target', 17)} Theo dõi ngân sách tháng này</h3>
              <p class="card-subtitle">
                ${
                  budgetState.totalLimit > 0
                    ? `Đã dùng ${formatPercent(budgetState.totalPercent, 1)} (${formatVND(budgetState.totalSpent)} / ${formatVND(budgetState.totalLimit)})`
                    : 'Chưa thiết lập hạn mức ngân sách cho tháng này'
                }
              </p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-open-budgets">Quản lý</button>
          </div>
          ${
            budgetState.items.length > 0
              ? `
                <div class="section-stack" style="gap:10px;">
                  ${budgetState.items
                    .slice(0, 4)
                    .map((item) => {
                      const pct = Math.min(100, Math.round(item.percent));
                      return `
                        <div>
                          <div class="row-between" style="font-size:13px;margin-bottom:4px;">
                            <span class="font-semibold">${escapeHTML(item.category.name)}</span>
                            <span class="tabular-nums ${item.status === 'exceeded' ? 'text-expense font-bold' : item.status === 'warning' ? 'text-warning font-bold' : ''}">
                              ${formatVND(item.spent, { showSymbol: false })} / ${formatVND(item.limit)} (${formatPercent(item.percent, 0)})
                            </span>
                          </div>
                          <div class="progress-track">
                            <div class="progress-fill ${item.status === 'exceeded' ? 'exceeded' : item.status === 'warning' ? 'warning' : ''}" style="width:${pct}%"></div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              `
              : `
                <div class="empty-state" style="padding:20px 10px;">
                  <div>Đặt hạn mức chi tiêu theo tháng để nhận cảnh báo tự động khi chạm 80% hoặc vượt ngân sách.</div>
                  <button type="button" class="btn btn-outline btn-sm" id="dash-setup-budget">Thiết lập ngân sách</button>
                </div>
              `
          }
        </div>
      </div>

      <!-- Charts Row -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Tỷ trọng chi tiêu theo danh mục</h3>
              <p class="card-subtitle">${escapeHTML(range.label)}</p>
            </div>
          </div>
          ${
            summary.expenseBreakdown.length > 0
              ? `<div class="chart-box"><canvas id="dash-doughnut-chart"></canvas></div>`
              : `<div class="empty-state" style="padding:44px 12px;">Chưa có khoản chi nào trong kỳ để vẽ biểu đồ.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">So sánh Thu và Chi theo tháng (${currentYear})</h3>
              <p class="card-subtitle">Tổng hợp tự động từ lịch sử giao dịch thực tế</p>
            </div>
          </div>
          <div class="chart-box"><canvas id="dash-monthly-bar-chart"></canvas></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Biến động tổng số dư theo thời gian</h3>
            <p class="card-subtitle">Số dư tích lũy tất cả các quỹ (${escapeHTML(range.label)})</p>
          </div>
        </div>
        <div class="chart-box chart-box-sm"><canvas id="dash-balance-line-chart"></canvas></div>
      </div>

      <!-- Funds Quick Grid & Recent Transactions -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Các quỹ tài chính</h3>
              <p class="card-subtitle">Nhấn vào quỹ để mở trang quản lý riêng</p>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-outline btn-sm" id="dash-add-fund">${icon('plus', 14)} Quỹ mới</button>
              <button type="button" class="btn btn-ghost btn-sm" id="dash-all-funds">Tất cả</button>
            </div>
          </div>
          <div class="grid grid-2" style="gap:10px;">${fundStripHTML}</div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Giao dịch gần đây</h3>
              <p class="card-subtitle">Nhấn vào giao dịch để chỉnh sửa nhanh</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-all-tx">Xem tất cả</button>
          </div>
          <div class="tx-list">${recentHTML}</div>
        </div>
      </div>
    </div>
  `;

  // Render Charts
  if (summary.expenseBreakdown.length > 0) {
    renderExpenseDoughnut('dash-doughnut-chart', summary.expenseBreakdown);
  }
  renderIncomeExpenseBar('dash-monthly-bar-chart', monthlySeries, 'label');
  renderBalanceLine('dash-balance-line-chart', trendPoints);

  // Event bindings
  root.querySelector('#dash-period-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-period]');
    if (!btn) return;
    ui.dashboardPeriod = btn.dataset.period;
    renderDashboardView(root, { navigate });
  });

  root.querySelector('#dash-custom-start')?.addEventListener('change', (e) => {
    ui.dashboardCustomStart = e.target.value;
    renderDashboardView(root, { navigate });
  });
  root.querySelector('#dash-custom-end')?.addEventListener('change', (e) => {
    ui.dashboardCustomEnd = e.target.value;
    renderDashboardView(root, { navigate });
  });

  root.querySelector('#dash-open-reports')?.addEventListener('click', () => navigate('reports'));
  root.querySelector('#dash-open-budgets')?.addEventListener('click', () => navigate('budgets'));
  root.querySelector('#dash-setup-budget')?.addEventListener('click', () => navigate('budgets'));
  root.querySelector('#dash-all-funds')?.addEventListener('click', () => {
    state.ui.selectedFundId = null;
    navigate('funds');
  });
  root.querySelector('#dash-all-tx')?.addEventListener('click', () => navigate('transactions'));
  root.querySelector('#dash-add-fund')?.addEventListener('click', () => openFundModal());
  root.querySelector('#dash-empty-add')?.addEventListener('click', () => openQuickAddModal());

  root.addEventListener('click', (e) => {
    const fundEl = e.target.closest('[data-dash-fund]');
    if (fundEl) {
      state.ui.selectedFundId = fundEl.dataset.dashFund;
      navigate('funds');
      return;
    }
    const txEl = e.target.closest('[data-edit-recent]');
    if (txEl) {
      const tx = state.transactions.find((t) => t.id === txEl.dataset.editRecent);
      if (tx) openQuickAddModal({ tx });
    }
  });
}
