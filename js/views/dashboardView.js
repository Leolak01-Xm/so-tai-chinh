import { state, saveFund } from '../store.js';
import {
  computeFundBalances,
  computePeriodSummary,
  computeFundLimitsStatus,
  getFundDisplayName,
  sortTransactionsNewest
} from '../financeEngine.js';
import { renderExpenseDoughnut } from '../components/charts.js';
import { openQuickAddModal } from '../components/quickAddModal.js';
import { openFundModal } from '../components/fundModal.js';
import { showToast } from '../components/toast.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatCompactVND,
  formatInputDigits,
  formatVND,
  formatDateVN,
  formatPercent,
  getWeekRange,
  getMonthRange,
  getYearRange,
  parseVND,
  toDateStr,
  toMonthStr
} from '../utils.js';

function getSelectedPeriodRange(ui) {
  const today = toDateStr();
  const now = new Date();
  const y = now.getFullYear();

  switch (ui.dashboardPeriod) {
    case 'day':
      return { start: today, end: today, label: `Hôm nay (${formatDateVN(today)})` };
    case 'week': {
      const r = getWeekRange(today);
      return { ...r, label: 'Tuần này' };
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
  const currentMonth = toMonthStr();
  const range = getSelectedPeriodRange(ui);

  const fundState = computeFundBalances(state.funds, state.transactions);
  const summary = computePeriodSummary(state.transactions, state.funds, range.start, range.end);
  const limitState = computeFundLimitsStatus(state.funds, state.transactions, currentMonth);

  const fundMap = new Map(state.funds.map((f) => [f.id, f]));
  const recentTxs = sortTransactionsNewest(state.transactions).slice(0, 6);

  const periodButtons = [
    { key: 'month', label: 'Tháng này' },
    { key: 'week', label: 'Tuần này' },
    { key: 'day', label: 'Hôm nay' },
    { key: 'year', label: 'Năm nay' },
    { key: 'custom', label: 'Tùy chọn' }
  ];

  const fundsSectionHTML =
    fundState.parentList.length === 0
      ? `
        <div class="card">
          <div class="empty-state" style="padding:26px 14px;">
            <div class="empty-state-icon">${icon('wallet', 24)}</div>
            <div class="font-bold" style="font-size:16px;color:var(--text);">Tạo quỹ lớn đầu tiên của bạn</div>
            <div style="font-size:13.5px;max-width:480px;">
              Nhập tên quỹ lớn (VD: Tiền lương, Tiền chạy Grab...) và số tiền ban đầu. Sau đó bấm vào quỹ lớn để chia thành các quỹ nhỏ hơn và ghi thu – chi.
            </div>
            <form id="dash-quick-fund-form" class="row-wrap" style="justify-content:center;width:100%;max-width:540px;margin-top:6px;">
              <input id="dash-quick-fund-name" class="input" placeholder="Tên quỹ lớn (VD: Tiền lương)" style="flex:1.2;min-width:170px;" required />
              <input id="dash-quick-fund-amount" class="input tabular-nums" inputmode="numeric" placeholder="Số tiền ban đầu (VNĐ)" style="flex:1;min-width:150px;" />
              <button type="submit" class="btn btn-primary">${icon('plus', 15)} Tạo quỹ</button>
            </form>
          </div>
        </div>
      `
      : `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Các quỹ lớn của tôi (${fundState.parentList.length})</h3>
              <p class="card-subtitle">Nhấn vào quỹ lớn để chia quỹ nhỏ hoặc nhấn trực tiếp vào quỹ nhỏ bên dưới</p>
            </div>
            <div class="row-wrap">
              ${
                state.funds.length >= 2
                  ? `<button type="button" class="btn btn-outline btn-sm" id="dash-transfer-btn">${icon('transfer', 14)} Chuyển quỹ</button>`
                  : ''
              }
              <button type="button" class="btn btn-ghost btn-sm" id="dash-all-funds">Quản lý</button>
            </div>
          </div>
          <div class="grid grid-2" style="gap:12px;">
            ${fundState.parentList
              .map((item) => {
                const f = item.fund;
                const hasChildren = item.children.length > 0;
                const subChipsHTML = hasChildren
                  ? `
                    <div class="subfund-chip-row" data-stop-nav="1">
                      ${item.children
                        .map(
                          (c) => `
                            <button type="button" class="subfund-mini-chip" data-dash-fund="${c.fund.id}">
                              <span class="fund-pill-dot" style="background:${c.fund.color};width:7px;height:7px;"></span>
                              <span>${escapeHTML(c.fund.name)}</span>
                              <span class="tabular-nums text-muted">${formatCompactVND(c.currentBalance)}</span>
                            </button>
                          `
                        )
                        .join('')}
                    </div>
                  `
                  : `<div class="kpi-meta" style="font-size:12px;">Nhấn vào để tạo quỹ nhỏ phân bổ</div>`;

                return `
                  <div class="fund-card" style="--fund-color:${f.color};padding:14px 15px;gap:8px;" data-dash-fund="${f.id}">
                    <div class="row-between">
                      <div class="row-wrap" style="gap:8px;flex-wrap:nowrap;min-width:0;">
                        <span class="fund-pill-dot" style="background:${f.color};width:12px;height:12px;"></span>
                        <div class="font-bold truncate" style="font-size:15px;">${escapeHTML(f.name)}</div>
                      </div>
                      <span class="font-bold tabular-nums ${item.groupBalance < 0 ? 'text-expense' : ''}" style="font-size:17px;">
                        ${formatVND(item.groupBalance)}
                      </span>
                    </div>
                    ${
                      hasChildren
                        ? `<div class="kpi-meta tabular-nums" style="font-size:11.5px;">Nguồn: ${formatVND(item.directPool)} • Đã chia: ${formatVND(item.allocatedTotal)} • Chưa chia: <strong class="${item.unallocatedBalance < 0 ? 'text-expense' : 'text-income'}">${formatVND(item.unallocatedBalance)}</strong></div>`
                        : ''
                    }
                    ${subChipsHTML}
                  </div>
                `;
              })
              .join('')}
            <button type="button" class="fund-card-add" id="dash-add-fund">
              ${icon('plus', 18)}
              <span>Tạo quỹ lớn mới</span>
            </button>
          </div>
        </div>
      `;

  const recentHTML =
    recentTxs.length > 0
      ? recentTxs
          .map((tx) => {
            let color = '#64748b';
            let ic = 'wallet';
            let meta = formatDateVN(tx.date);
            let amtText = '';
            let cls = '';
            if (tx.type === 'income') {
              const f = fundMap.get(tx.fundId);
              color = f?.color || '#059669';
              ic = 'arrowDownLeft';
              meta += ` • ${getFundDisplayName(f, fundMap)}`;
              amtText = `+${formatVND(tx.amount)}`;
              cls = 'text-income';
            } else if (tx.type === 'expense') {
              const f = fundMap.get(tx.fundId);
              color = f?.color || '#e11d48';
              ic = 'arrowUpRight';
              meta += ` • ${getFundDisplayName(f, fundMap)}`;
              amtText = `-${formatVND(tx.amount)}`;
              cls = 'text-expense';
            } else if (tx.type === 'transfer') {
              color = '#2563eb';
              ic = 'transfer';
              meta += ` • ${getFundDisplayName(fundMap.get(tx.fromFundId), fundMap)} → ${getFundDisplayName(fundMap.get(tx.toFundId), fundMap)}`;
              amtText = formatVND(tx.amount);
              cls = 'text-transfer';
            } else {
              color = '#d97706';
              ic = 'sliders';
              meta += ` • Điều chỉnh • ${getFundDisplayName(fundMap.get(tx.fundId), fundMap)}`;
              amtText = formatVND(tx.amount, { signed: true });
              cls = 'text-warning';
            }
            return `
              <div class="tx-row" data-edit-recent="${tx.id}" style="cursor:pointer;">
                <div class="tx-left">
                  <div class="tx-icon" style="background:${color};width:34px;height:34px;">${icon(ic, 15)}</div>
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
        <div class="empty-state" style="padding:28px 12px;">
          <div>Chưa có giao dịch nào.</div>
          <button type="button" class="btn btn-primary btn-sm" id="dash-empty-add">${icon('plus', 14)} Ghi giao dịch</button>
        </div>
      `;

  const limitAlertsHTML =
    limitState.alerts.length > 0
      ? `
        <div class="insight-list">
          ${limitState.alerts
            .map((i) => {
              const over = i.status === 'exceeded';
              return `
                <div class="insight-item ${over ? 'danger' : 'warning'}">
                  <strong>${escapeHTML(i.fund.displayName || i.fund.name)}</strong>: ${
                    over
                      ? `Đã vượt hạn mức tháng (${formatVND(i.spent)} / ${formatVND(i.limit)}).`
                      : `Đã dùng ${formatPercent(i.percent, 0)} hạn mức tháng (còn ${formatVND(i.remaining)}).`
                  }
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

  root.innerHTML = `
    <div class="section-stack">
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
      </div>

      <div class="grid grid-4">
        <div class="kpi-card kpi-card-hero">
          <span class="kpi-label">Tổng số dư các quỹ</span>
          <div class="kpi-value tabular-nums">${formatVND(fundState.totalBalance)}</div>
          <span class="kpi-meta">${fundState.parentList.length} quỹ lớn</span>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Tổng thu (${escapeHTML(range.label)})</span>
          <div class="kpi-value tabular-nums text-income">+${formatVND(summary.income)}</div>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Tổng chi (${escapeHTML(range.label)})</span>
          <div class="kpi-value tabular-nums text-expense">-${formatVND(summary.expense)}</div>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Chênh lệch (${escapeHTML(range.label)})</span>
          <div class="kpi-value tabular-nums ${summary.net >= 0 ? 'text-income' : 'text-expense'}">${formatVND(summary.net, { signed: true })}</div>
        </div>
      </div>

      ${limitAlertsHTML}

      ${fundsSectionHTML}

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Chi tiêu theo quỹ</h3>
              <p class="card-subtitle">${escapeHTML(range.label)}</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-open-reports">Báo cáo</button>
          </div>
          ${
            summary.expenseBreakdown.length > 0
              ? `<div class="chart-box chart-box-sm"><canvas id="dash-doughnut-chart"></canvas></div>`
              : `<div class="empty-state" style="padding:36px 12px;">Chưa có khoản chi nào trong ${escapeHTML(range.label).toLowerCase()}.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Giao dịch gần đây</h3>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="dash-all-tx">Xem tất cả</button>
          </div>
          <div class="tx-list">${recentHTML}</div>
        </div>
      </div>
    </div>
  `;

  if (summary.expenseBreakdown.length > 0) {
    renderExpenseDoughnut('dash-doughnut-chart', summary.expenseBreakdown);
  }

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

  const quickAmtInput = root.querySelector('#dash-quick-fund-amount');
  quickAmtInput?.addEventListener('input', (e) => {
    e.target.value = formatInputDigits(e.target.value);
  });

  root.querySelector('#dash-quick-fund-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nameInput = root.querySelector('#dash-quick-fund-name');
    try {
      const created = await saveFund({
        name: nameInput.value,
        initialBalance: parseVND(quickAmtInput?.value || 0, true)
      });
      showToast(`Đã tạo quỹ lớn "${created.name}".`, 'success');
      state.ui.selectedFundId = created.id;
      navigate('funds');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  root.querySelector('#dash-open-reports')?.addEventListener('click', () => navigate('reports'));
  root.querySelector('#dash-all-funds')?.addEventListener('click', () => {
    state.ui.selectedFundId = null;
    navigate('funds');
  });
  root.querySelector('#dash-all-tx')?.addEventListener('click', () => navigate('transactions'));
  root.querySelector('#dash-add-fund')?.addEventListener('click', () => openFundModal());
  root.querySelector('#dash-transfer-btn')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'transfer' })
  );
  root.querySelector('#dash-empty-add')?.addEventListener('click', () => openQuickAddModal());

  root.addEventListener('click', (e) => {
    const fundEl = e.target.closest('[data-dash-fund]');
    if (fundEl) {
      if (fundEl.classList.contains('fund-card') && e.target.closest('[data-stop-nav]')) {
        return;
      }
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
