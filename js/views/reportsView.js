import { state } from '../store.js';
import {
  computeMonthlySeries,
  computeQuarterlySeries,
  computeYearlySeries,
  computePercentChange
} from '../financeEngine.js';
import { computeMonthlyAnalysis } from '../analytics.js';
import {
  renderIncomeExpenseBar,
  renderExpenseDoughnut,
  renderFundComparisonBar,
  renderFundLimitBar
} from '../components/charts.js';
import { exportToExcel, exportPDFReport } from '../exportImport.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatVND,
  formatMonthVN,
  formatPercent,
  getMonthRange,
  toMonthStr
} from '../utils.js';
import { showToast } from '../components/toast.js';

let compareMode = 'monthly'; // monthly | quarterly | yearly

export function renderReportsView(root) {
  const ui = state.ui;
  const targetMonth = ui.reportMonth || toMonthStr();
  const targetYear = Number(targetMonth.slice(0, 4)) || new Date().getFullYear();
  const fundId = ui.reportFundId || 'all';

  const analysis = computeMonthlyAnalysis(state, targetMonth, fundId);
  const monthlySeries = computeMonthlySeries(state.transactions, targetYear, fundId, state.funds);
  const quarterlySeries = computeQuarterlySeries(state.transactions, targetYear, fundId, state.funds);
  const yearlySeries = computeYearlySeries(state.transactions, fundId, state.funds);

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
    const pctText = ch.percent !== null ? ` (${isUp ? '+' : ''}${formatPercent(ch.percent, 1)})` : '';
    return `<span class="badge ${cls} tabular-nums">${isUp ? '+' : ''}${formatVND(ch.diff, { showSymbol: false })}${pctText}</span>`;
  };

  const comparisonTableRows = activeSeries
    .map((row, idx) => {
      const prev = idx > 0 ? activeSeries[idx - 1] : null;
      const expDelta = prev ? computePercentChange(row.expense, prev.expense) : null;
      return `
        <tr>
          <td class="font-semibold">${escapeHTML(row.label)}</td>
          <td class="text-right tabular-nums text-income">+${formatVND(row.income)}</td>
          <td class="text-right tabular-nums text-expense">-${formatVND(row.expense)}</td>
          <td class="text-right tabular-nums font-bold ${row.net >= 0 ? 'text-income' : 'text-expense'}">${formatVND(row.net, { signed: true })}</td>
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
            <input type="month" id="rep-month-input" class="input" style="width:auto;font-weight:700;" value="${targetMonth}" />
            <select id="rep-fund-select" class="select" style="width:auto;min-width:175px;">
              <option value="all" ${fundId === 'all' ? 'selected' : ''}>Tất cả các quỹ</option>
              ${state.funds
                .filter((f) => !f.parentId)
                .map((p) => {
                  const subs = state.funds.filter((s) => s.parentId === p.id);
                  if (subs.length === 0) {
                    return `<option value="${p.id}" ${fundId === p.id ? 'selected' : ''}>${escapeHTML(p.name)}</option>`;
                  }
                  return `
                    <optgroup label="${escapeHTML(p.name)}">
                      <option value="${p.id}" ${fundId === p.id ? 'selected' : ''}>${escapeHTML(p.name)} (cả nhóm)</option>
                      ${subs.map((s) => `<option value="${s.id}" ${fundId === s.id ? 'selected' : ''}>↳ ${escapeHTML(s.name)}</option>`).join('')}
                    </optgroup>
                  `;
                })
                .join('')}
            </select>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-outline btn-sm" id="rep-export-xlsx">${icon('download', 14)} Excel</button>
            <button type="button" class="btn btn-primary btn-sm" id="rep-export-pdf">${icon('printer', 14)} PDF</button>
          </div>
        </div>
      </div>

      <!-- Summary & Insights -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${icon('sparkles', 17)} Tóm tắt ${formatMonthVN(targetMonth)}</h3>
        </div>

        <div class="insight-list" style="margin-bottom:14px;">
          ${analysis.comments.map((c) => `<div class="insight-item ${c.tone}">${escapeHTML(c.text)}</div>`).join('')}
        </div>

        <div class="grid grid-4" style="gap:10px;">
          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Chi tiêu tháng</span>
            <div class="font-bold tabular-nums text-expense" style="font-size:15px;">${formatVND(analysis.curSummary.expense)}</div>
            <div>${formatChangeBadge(analysis.expenseChange, true)}</div>
          </div>

          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Quỹ chi nhiều nhất</span>
            <div class="font-bold truncate" style="font-size:15px;">
              ${analysis.curSummary.topExpenseFund ? escapeHTML(analysis.curSummary.topExpenseFund.fund.displayName || analysis.curSummary.topExpenseFund.fund.name) : 'Chưa có'}
            </div>
            <span class="kpi-meta tabular-nums">
              ${
                analysis.curSummary.topExpenseFund
                  ? `${formatVND(analysis.curSummary.topExpenseFund.amount)} (${formatPercent(analysis.curSummary.topExpenseFund.percent, 0)})`
                  : '—'
              }
            </span>
          </div>

          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Chi trung bình / ngày</span>
            <div class="font-bold tabular-nums" style="font-size:15px;">${formatVND(analysis.avgDailyExpense)}</div>
            <span class="kpi-meta">${analysis.elapsedDays} ngày</span>
          </div>

          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Tiết kiệm TB / tháng</span>
            <div class="font-bold tabular-nums ${analysis.avgMonthlySavings !== null && analysis.avgMonthlySavings < 0 ? 'text-expense' : 'text-income'}" style="font-size:15px;">
              ${analysis.avgMonthlySavings !== null ? formatVND(analysis.avgMonthlySavings, { signed: true }) : '—'}
            </div>
            <span class="kpi-meta">${analysis.activeMonthCount} tháng có dữ liệu</span>
          </div>
        </div>
      </div>

      <!-- Fund Breakdown -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Tỷ trọng chi theo quỹ (${formatMonthVN(targetMonth)})</h3>
          </div>
          ${
            analysis.curSummary.expenseBreakdown.length > 0
              ? `<div class="chart-box chart-box-sm"><canvas id="rep-doughnut"></canvas></div>`
              : `<div class="empty-state" style="padding:36px;">Chưa có khoản chi nào.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">So sánh mức chi giữa các quỹ</h3>
          </div>
          ${
            analysis.curSummary.expenseBreakdown.length > 0
              ? `<div class="chart-box chart-box-sm"><canvas id="rep-fund-bar"></canvas></div>`
              : `<div class="empty-state" style="padding:36px;">Chưa có khoản chi nào.</div>`
          }
        </div>
      </div>

      ${
        analysis.limitStatus.items.length > 0
          ? `
            <div class="card">
              <div class="card-header">
                <h3 class="card-title">Thực chi vs Hạn mức tháng (${formatMonthVN(targetMonth)})</h3>
              </div>
              <div class="chart-box chart-box-sm"><canvas id="rep-limit-bar"></canvas></div>
            </div>
          `
          : ''
      }

      <!-- Multi-period Income vs Expense Comparison -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Thu – Chi (${targetYear})</h3>
          <div class="segmented" id="rep-compare-tabs">
            <button type="button" class="seg-btn ${compareMode === 'monthly' ? 'active' : ''}" data-mode="monthly">Tháng</button>
            <button type="button" class="seg-btn ${compareMode === 'quarterly' ? 'active' : ''}" data-mode="quarterly">Quý</button>
            <button type="button" class="seg-btn ${compareMode === 'yearly' ? 'active' : ''}" data-mode="yearly">Năm</button>
          </div>
        </div>
        <div class="chart-box chart-box-sm" style="margin-bottom:14px;">
          <canvas id="rep-compare-bar"></canvas>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Kỳ</th>
                <th class="text-right">Tổng thu</th>
                <th class="text-right">Tổng chi</th>
                <th class="text-right">Chênh lệch</th>
                <th class="text-right">So với kỳ trước</th>
              </tr>
            </thead>
            <tbody>${comparisonTableRows}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  renderIncomeExpenseBar('rep-compare-bar', activeSeries, 'label');
  if (analysis.curSummary.expenseBreakdown.length > 0) {
    renderExpenseDoughnut('rep-doughnut', analysis.curSummary.expenseBreakdown);
    renderFundComparisonBar('rep-fund-bar', analysis.curSummary.expenseBreakdown);
  }
  if (analysis.limitStatus.items.length > 0) {
    renderFundLimitBar('rep-limit-bar', analysis.limitStatus.items);
  }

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
      showToast('Đã xuất file Excel (.xlsx).', 'success');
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
