import { state } from '../store.js';
import {
  computeMonthlySeries,
  computeQuarterlySeries,
  computeYearlySeries,
  computeBalanceTrend,
  computePercentChange
} from '../financeEngine.js';
import { computeMonthlyAnalysis } from '../analytics.js';
import {
  renderIncomeExpenseBar,
  renderExpenseDoughnut,
  renderCategoryComparisonBar,
  renderBudgetProgressBar,
  renderBalanceLine
} from '../components/charts.js';
import { exportToExcel, exportPDFReport } from '../exportImport.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatVND,
  formatDateVN,
  formatMonthVN,
  formatPercent,
  getMonthRange,
  getYearRange,
  toMonthStr
} from '../utils.js';
import { showToast } from '../components/toast.js';

let compareMode = 'monthly'; // monthly | quarterly | yearly

export function renderReportsView(root) {
  const ui = state.ui;
  const targetMonth = ui.reportMonth || toMonthStr();
  const targetYear = Number(targetMonth.slice(0, 4)) || new Date().getFullYear();
  const fundId = ui.reportFundId || 'all';

  const analysis = computeMonthlyAnalysis(state, targetMonth);
  const monthlySeries = computeMonthlySeries(state.transactions, targetYear, fundId);
  const quarterlySeries = computeQuarterlySeries(state.transactions, targetYear, fundId);
  const yearlySeries = computeYearlySeries(state.transactions, fundId);

  const yearRange = getYearRange(targetYear);
  const balancePoints = computeBalanceTrend(state.funds, state.transactions, yearRange.start, yearRange.end, fundId);

  const activeSeries =
    compareMode === 'quarterly'
      ? quarterlySeries
      : compareMode === 'yearly'
      ? yearlySeries.map((y) => ({ ...y, label: `Năm ${y.year}` }))
      : monthlySeries;

  const formatChangeBadge = (ch, inverseColor = false) => {
    if (ch.diff === 0) return '<span class="badge badge-neutral">Không đổi</span>';
    const isUp = ch.diff > 0;
    const cls = inverseColor
      ? isUp ? 'badge-expense' : 'badge-income'
      : isUp ? 'badge-income' : 'badge-expense';
    const pctText = ch.percent !== null ? ` (${isUp ? '+' : ''}${formatPercent(ch.percent, 1)})` : ' (Mới)';
    return `<span class="badge ${cls} tabular-nums">${isUp ? '+' : ''}${formatVND(ch.diff, { showSymbol: false })}${pctText}</span>`;
  };

  const adequacyText =
    analysis.incomeAdequacy === 'sufficient'
      ? `<span class="text-income font-bold">Đủ đáp ứng</span> — dư ${formatVND(analysis.curSummary.net)}`
      : analysis.incomeAdequacy === 'deficit'
      ? `<span class="text-expense font-bold">Chưa đủ (Thâm hụt)</span> — thiếu ${formatVND(Math.abs(analysis.curSummary.net))}`
      : analysis.incomeAdequacy === 'no_income'
      ? `<span class="text-warning font-bold">Chưa ghi nhận thu nhập</span>`
      : `<span class="text-muted">Chưa có dữ liệu</span>`;

  const comparisonTableRows = activeSeries
    .map((row, idx) => {
      const prev = idx > 0 ? activeSeries[idx - 1] : null;
      const expDelta = prev ? computePercentChange(row.expense, prev.expense) : null;
      const ratio = row.income > 0 ? formatPercent((row.expense / row.income) * 100, 1) : '—';
      return `
        <tr>
          <td class="font-semibold">${escapeHTML(row.label)}</td>
          <td class="text-right tabular-nums text-income">+${formatVND(row.income)}</td>
          <td class="text-right tabular-nums text-expense">-${formatVND(row.expense)}</td>
          <td class="text-right tabular-nums font-bold ${row.net >= 0 ? 'text-income' : 'text-expense'}">${formatVND(row.net, { signed: true })}</td>
          <td class="text-right tabular-nums">${ratio}</td>
          <td class="text-right">${expDelta ? formatChangeBadge(expDelta, true) : '<span class="text-muted">—</span>'}</td>
        </tr>
      `;
    })
    .join('');

  root.innerHTML = `
    <div class="section-stack">
      <!-- Controls Bar -->
      <div class="card" style="padding:14px 16px;">
        <div class="row-between">
          <div class="row-wrap" style="gap:10px;">
            <div class="row-wrap" style="gap:6px;">
              <span class="field-label">Tháng phân tích:</span>
              <input type="month" id="rep-month-input" class="input" style="width:auto;font-weight:700;" value="${targetMonth}" />
            </div>
            <select id="rep-fund-select" class="select" style="width:auto;min-width:165px;">
              <option value="all" ${fundId === 'all' ? 'selected' : ''}>Tất cả các quỹ</option>
              ${state.funds.map((f) => `<option value="${f.id}" ${fundId === f.id ? 'selected' : ''}>${escapeHTML(f.name)}</option>`).join('')}
            </select>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-outline btn-sm" id="rep-export-xlsx">${icon('download', 14)} Xuất Excel (.xlsx)</button>
            <button type="button" class="btn btn-primary btn-sm" id="rep-export-pdf">${icon('printer', 14)} Xuất báo cáo PDF</button>
          </div>
        </div>
      </div>

      <!-- Automated Vietnamese Evaluation & Smart Answers (Section VII) -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('sparkles', 18)} Phân tích &amp; Đánh giá tài chính — ${formatMonthVN(targetMonth)}</h3>
            <p class="card-subtitle">Tổng hợp và nhận xét tự động 100% từ dữ liệu giao dịch thực tế đã ghi nhận</p>
          </div>
        </div>

        <div class="insight-list" style="margin-bottom:16px;">
          ${analysis.comments.map((c) => `<div class="insight-item ${c.tone}">${escapeHTML(c.text)}</div>`).join('')}
        </div>

        <div class="grid grid-4" style="gap:10px;">
          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Chi tiêu so với ${formatMonthVN(analysis.prevMonth)}</span>
            <div class="font-bold tabular-nums" style="font-size:15px;">${formatVND(analysis.curSummary.expense)}</div>
            <div>${formatChangeBadge(analysis.expenseChange, true)}</div>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Danh mục chi nhiều nhất</span>
            <div class="font-bold truncate" style="font-size:15px;">
              ${analysis.curSummary.topExpenseCategory ? escapeHTML(analysis.curSummary.topExpenseCategory.category.name) : 'Chưa có'}
            </div>
            <span class="kpi-meta tabular-nums">
              ${
                analysis.curSummary.topExpenseCategory
                  ? `${formatVND(analysis.curSummary.topExpenseCategory.amount)} (${formatPercent(analysis.curSummary.topExpenseCategory.percent, 1)})`
                  : '—'
              }
            </span>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Ngày chi tiêu nhiều nhất</span>
            <div class="font-bold tabular-nums" style="font-size:15px;">
              ${analysis.curSummary.highestSpendDay ? formatDateVN(analysis.curSummary.highestSpendDay.date) : 'Chưa có'}
            </div>
            <span class="kpi-meta tabular-nums text-expense">
              ${analysis.curSummary.highestSpendDay ? formatVND(analysis.curSummary.highestSpendDay.amount) : '—'}
            </span>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Chi tiêu trung bình / ngày</span>
            <div class="font-bold tabular-nums text-expense" style="font-size:15px;">${formatVND(analysis.avgDailyExpense)}</div>
            <span class="kpi-meta">Tính trên ${analysis.elapsedDays} ngày trong tháng</span>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Tiết kiệm TB / tháng</span>
            <div class="font-bold tabular-nums ${analysis.avgMonthlySavings !== null && analysis.avgMonthlySavings < 0 ? 'text-expense' : 'text-income'}" style="font-size:15px;">
              ${analysis.avgMonthlySavings !== null ? formatVND(analysis.avgMonthlySavings, { signed: true }) : 'Chưa có'}
            </div>
            <span class="kpi-meta">Trên ${analysis.activeMonthCount} tháng có dữ liệu</span>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Khoản chi tăng bất thường</span>
            <div class="font-bold truncate" style="font-size:15px;">
              ${analysis.anomalies.length > 0 ? escapeHTML(analysis.anomalies[0].category.name) : 'Không phát hiện'}
            </div>
            <span class="kpi-meta text-warning">
              ${analysis.anomalies.length > 0 ? `+${formatPercent(analysis.anomalies[0].percent, 0)} (+${formatVND(analysis.anomalies[0].diff)})` : 'Các danh mục ổn định'}
            </span>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Khả năng đáp ứng của thu nhập</span>
            <div style="font-size:14px;">${adequacyText}</div>
            <span class="kpi-meta">Thu: ${formatVND(analysis.curSummary.income)}</span>
          </div>

          <div class="kpi-card" style="padding:12px 14px;">
            <span class="kpi-label">Dự báo cuối tháng</span>
            <div class="font-bold tabular-nums text-primary" style="font-size:15px;">
              ${analysis.projection ? formatVND(analysis.projection.projectedEndOfMonthBalance) : '—'}
            </div>
            <span class="kpi-meta">
              ${
                analysis.projection
                  ? `Dự kiến tổng chi: ${formatVND(analysis.projection.projectedMonthExpense)}`
                  : 'Hiển thị khi có chi tiêu tháng hiện tại'
              }
            </span>
          </div>
        </div>
      </div>

      <!-- Multi-period Income vs Expense Comparison (Months / Quarters / Years) -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">So sánh Thu – Chi (${targetYear})</h3>
            <p class="card-subtitle">Đối chiếu theo tháng, theo quý hoặc giữa các năm</p>
          </div>
          <div class="segmented" id="rep-compare-tabs">
            <button type="button" class="seg-btn ${compareMode === 'monthly' ? 'active' : ''}" data-mode="monthly">Theo tháng</button>
            <button type="button" class="seg-btn ${compareMode === 'quarterly' ? 'active' : ''}" data-mode="quarterly">Theo quý</button>
            <button type="button" class="seg-btn ${compareMode === 'yearly' ? 'active' : ''}" data-mode="yearly">Theo năm</button>
          </div>
        </div>
        <div class="chart-box" style="margin-bottom:16px;">
          <canvas id="rep-compare-bar"></canvas>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Kỳ thống kê</th>
                <th class="text-right">Tổng thu</th>
                <th class="text-right">Tổng chi</th>
                <th class="text-right">Chênh lệch</th>
                <th class="text-right">Tỷ lệ Chi/Thu</th>
                <th class="text-right">Chi tiêu so với kỳ trước</th>
              </tr>
            </thead>
            <tbody>${comparisonTableRows}</tbody>
          </table>
        </div>
      </div>

      <!-- Category Breakdown & Comparison -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Tỷ trọng chi tiêu — ${formatMonthVN(targetMonth)}</h3>
              <p class="card-subtitle">Phân bổ phần trăm từng danh mục chi</p>
            </div>
          </div>
          ${
            analysis.curSummary.expenseBreakdown.length > 0
              ? `<div class="chart-box"><canvas id="rep-doughnut"></canvas></div>`
              : `<div class="empty-state" style="padding:40px;">Chưa có dữ liệu chi tiêu trong ${formatMonthVN(targetMonth)}.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">So sánh mức chi giữa các danh mục</h3>
              <p class="card-subtitle">Xếp hạng từ cao xuống thấp</p>
            </div>
          </div>
          ${
            analysis.curSummary.expenseBreakdown.length > 0
              ? `<div class="chart-box"><canvas id="rep-cat-bar"></canvas></div>`
              : `<div class="empty-state" style="padding:40px;">Chưa có dữ liệu chi tiêu trong ${formatMonthVN(targetMonth)}.</div>`
          }
        </div>
      </div>

      <!-- Budget vs Actual & Yearly Balance Trend -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Chi tiêu thực tế vs Ngân sách (${formatMonthVN(targetMonth)})</h3>
              <p class="card-subtitle">Theo dõi tiến độ sử dụng hạn mức từng danh mục</p>
            </div>
          </div>
          ${
            analysis.budgetStatus.items.length > 0
              ? `<div class="chart-box"><canvas id="rep-budget-bar"></canvas></div>`
              : `<div class="empty-state" style="padding:40px;">Chưa có hạn mức ngân sách nào cho ${formatMonthVN(targetMonth)}.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Biến động số dư cả năm ${targetYear}</h3>
              <p class="card-subtitle">Đường diễn biến tài sản theo thời gian</p>
            </div>
          </div>
          <div class="chart-box"><canvas id="rep-balance-line"></canvas></div>
        </div>
      </div>
    </div>
  `;

  // Render all charts
  renderIncomeExpenseBar('rep-compare-bar', activeSeries, 'label');
  if (analysis.curSummary.expenseBreakdown.length > 0) {
    renderExpenseDoughnut('rep-doughnut', analysis.curSummary.expenseBreakdown);
    renderCategoryComparisonBar('rep-cat-bar', analysis.curSummary.expenseBreakdown);
  }
  if (analysis.budgetStatus.items.length > 0) {
    renderBudgetProgressBar('rep-budget-bar', analysis.budgetStatus.items);
  }
  renderBalanceLine('rep-balance-line', balancePoints);

  root.querySelector('#rep-month-input')?.addEventListener('change', (e) => {
    if (e.target.value) {
      ui.reportMonth = e.target.value;
      renderReportsView(root);
    }
  });

  root.querySelector('#rep-fund-select')?.addEventListener('change', (e) => {
    ui.reportFundId = e.target.value;
    renderReportsView(root);
  });

  root.querySelector('#rep-compare-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    compareMode = btn.dataset.mode;
    renderReportsView(root);
  });

  root.querySelector('#rep-export-xlsx')?.addEventListener('click', () => {
    try {
      exportToExcel(state);
      showToast('Đã xuất báo cáo Excel (.xlsx) thành công.', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi xuất Excel.', 'error');
    }
  });

  root.querySelector('#rep-export-pdf')?.addEventListener('click', () => {
    const mRange = getMonthRange(targetMonth);
    exportPDFReport(state, {
      title: `Báo cáo tài chính ${formatMonthVN(targetMonth)}`,
      startDate: mRange.start,
      endDate: mRange.end,
      monthStr: targetMonth
    });
  });
}
