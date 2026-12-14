import { state, deleteFund, deleteTransaction } from '../store.js';
import {
  computeFundBalances,
  computeFundLimitsStatus,
  computePeriodSummary,
  filterTransactionsByFund,
  getFundDisplayName,
  sortTransactionsNewest
} from '../financeEngine.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatCompactVND,
  formatVND,
  formatDateVN,
  formatPercent,
  getMonthRange,
  toDateStr,
  toMonthStr
} from '../utils.js';
import { openFundModal, openAdjustBalanceModal } from '../components/fundModal.js';
import { openQuickAddModal } from '../components/quickAddModal.js';
import { renderCalendarWidget } from '../components/calendarWidget.js';
import { renderExpenseDoughnut } from '../components/charts.js';
import { confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';

export function renderFundsView(root, { navigate }) {
  if (state.ui.selectedFundId) {
    const selected = state.funds.find((f) => f.id === state.ui.selectedFundId);
    if (selected) {
      if (selected.parentId) {
        renderSubFundDetail(root, selected.id, { navigate });
      } else {
        renderParentFundDetail(root, selected.id, { navigate });
      }
      return;
    }
    state.ui.selectedFundId = null;
  }

  const fundState = computeFundBalances(state.funds, state.transactions);

  const cardsHTML =
    fundState.parentList.length > 0
      ? fundState.parentList
          .map((item) => {
            const f = item.fund;
            const noteText = f.note || f.purpose || '';
            const hasChildren = item.children.length > 0;

            const subChipsHTML = hasChildren
              ? `
                <div class="subfund-chip-row" data-stop-nav="1">
                  ${item.children
                    .map(
                      (c) => `
                        <button type="button" class="subfund-mini-chip" data-open-fund="${c.fund.id}" title="Mở quỹ nhỏ ${escapeHTML(c.fund.name)}">
                          <span class="fund-pill-dot" style="background:${c.fund.color};width:7px;height:7px;"></span>
                          <span>${escapeHTML(c.fund.name)}</span>
                          <span class="tabular-nums text-muted">${formatCompactVND(c.currentBalance)}</span>
                        </button>
                      `
                    )
                    .join('')}
                </div>
              `
              : '';

            const allocMetaHTML = hasChildren
              ? `
                <div class="kpi-meta tabular-nums" style="font-size:12px;">
                  Nguồn: <strong>${formatVND(item.directPool)}</strong> • Đã chia: <strong>${formatVND(item.allocatedTotal)}</strong>
                  • Chưa chia: <strong class="${item.unallocatedBalance < 0 ? 'text-expense' : 'text-income'}">${formatVND(item.unallocatedBalance)}</strong>
                </div>
              `
              : `
                <div class="kpi-meta" style="font-size:12px;">
                  Chưa tạo quỹ nhỏ — nhấn vào để phân bổ
                </div>
              `;

            return `
              <div class="fund-card" style="--fund-color:${f.color}" data-open-fund="${f.id}">
                <div class="row-between" style="align-items:flex-start;">
                  <div class="row-wrap" style="gap:9px;flex-wrap:nowrap;min-width:0;">
                    <span class="fund-pill-dot" style="background:${f.color};width:13px;height:13px;"></span>
                    <div style="min-width:0;">
                      <div class="font-bold truncate" style="font-size:16px;">${escapeHTML(f.name)}</div>
                      ${noteText ? `<div class="kpi-meta truncate">${escapeHTML(noteText)}</div>` : ''}
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:4px;" data-stop-nav="1">
                    <button type="button" class="icon-btn icon-btn-sm" data-add-sub="${f.id}" title="Thêm quỹ nhỏ">${icon('plus', 14)}</button>
                    <button type="button" class="icon-btn icon-btn-sm" data-edit-fund="${f.id}" title="Sửa quỹ lớn">${icon('edit', 14)}</button>
                  </div>
                </div>

                <div>
                  <div class="kpi-label">Tổng còn lại</div>
                  <div class="fund-balance tabular-nums ${item.groupBalance < 0 ? 'text-expense' : ''}">${formatVND(item.groupBalance)}</div>
                </div>

                ${allocMetaHTML}
                ${subChipsHTML}

                <div class="row-between" style="font-size:12px;border-top:1px solid var(--border);padding-top:10px;">
                  <span class="text-income tabular-nums">Thu: +${formatVND(item.groupIncome, { showSymbol: false })}</span>
                  <span class="text-expense tabular-nums">Chi: -${formatVND(item.groupExpense, { showSymbol: false })}</span>
                  <span class="text-muted">${item.children.length} quỹ nhỏ</span>
                </div>
              </div>
            `;
          })
          .join('')
      : `
        <div class="card empty-state" style="grid-column:1/-1;">
          <div class="empty-state-icon">${icon('wallet', 26)}</div>
          <div class="font-semibold">Bạn chưa tạo quỹ lớn nào</div>
          <div class="text-muted" style="font-size:13px;max-width:440px;">
            Tạo các quỹ lớn theo nguồn tiền của bạn (VD: Tiền lương, Tiền chạy Grab...), sau đó bấm vào từng quỹ lớn để chia thành các quỹ nhỏ hơn.
          </div>
          <button type="button" class="btn btn-primary" id="empty-create-fund">${icon('plus', 16)} Tạo quỹ lớn đầu tiên</button>
        </div>
      `;

  root.innerHTML = `
    <div class="section-stack">
      <div class="kpi-card kpi-card-hero">
        <div class="row-between">
          <div>
            <div class="kpi-label">Tổng số dư tất cả quỹ lớn (${fundState.parentList.length} quỹ lớn)</div>
            <div class="kpi-value tabular-nums" style="font-size:28px;margin-top:4px;">${formatVND(fundState.totalBalance)}</div>
          </div>
          <div class="row-wrap">
            ${
              state.funds.length >= 2
                ? `<button type="button" class="btn" style="background:rgba(255,255,255,0.2);color:#fff;" id="funds-transfer-btn">
                    ${icon('transfer', 15)} Chuyển quỹ
                  </button>`
                : ''
            }
            <button type="button" class="btn" style="background:#ffffff;color:#0f766e;" id="funds-create-btn">
              ${icon('plus', 15)} Tạo quỹ lớn
            </button>
          </div>
        </div>
      </div>

      <div class="grid grid-2">${cardsHTML}</div>
    </div>
  `;

  root.querySelector('#funds-create-btn')?.addEventListener('click', () => openFundModal());
  root.querySelector('#empty-create-fund')?.addEventListener('click', () => openFundModal());
  root.querySelector('#funds-transfer-btn')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'transfer' })
  );

  root.addEventListener('click', (e) => {
    const addSubBtn = e.target.closest('[data-add-sub]');
    if (addSubBtn) {
      e.stopPropagation();
      openFundModal(null, { parentId: addSubBtn.dataset.addSub });
      return;
    }
    const editBtn = e.target.closest('[data-edit-fund]');
    if (editBtn) {
      e.stopPropagation();
      const fund = state.funds.find((f) => f.id === editBtn.dataset.editFund);
      if (fund) openFundModal(fund);
      return;
    }
    const openEl = e.target.closest('[data-open-fund]');
    if (openEl) {
      if (openEl.classList.contains('fund-card') && e.target.closest('[data-stop-nav]')) {
        return;
      }
      state.ui.selectedFundId = openEl.dataset.openFund;
      navigate('funds');
    }
  });
}

/**
 * Detail View for a Quỹ lớn (Parent Fund) — shows its pool, allocation bar,
 * all Quỹ nhỏ inside it, spending chart, calendar, and transactions.
 */
function renderParentFundDetail(root, parentId, { navigate }) {
  const fundState = computeFundBalances(state.funds, state.transactions);
  const info = fundState.byFundId.get(parentId);
  if (!info) return;
  const f = info.fund;

  const fundMap = new Map(state.funds.map((x) => [x.id, x]));
  const monthStr = state.ui.calendarMonth || toMonthStr();
  const monthRange = getMonthRange(monthStr);
  const groupSummary = computePeriodSummary(state.transactions, state.funds, monthRange.start, monthRange.end, parentId);
  const limitState = computeFundLimitsStatus(state.funds, state.transactions, monthStr, parentId);
  const limitByFundId = new Map(limitState.items.map((i) => [i.fund.id, i]));

  const groupTxs = sortTransactionsNewest(filterTransactionsByFund(state.transactions, parentId, state.funds));
  const recentTxs = groupTxs.slice(0, 12);

  const allocPct = info.directPool > 0 ? (info.allocatedTotal / info.directPool) * 100 : 0;
  const allocOver = info.unallocatedBalance < 0;
  const noteText = f.note || f.purpose || '';

  const subCardsHTML = info.children
    .map((cItem) => {
      const c = cItem.fund;
      const lim = limitByFundId.get(c.id);
      const spentPct = cItem.allocated > 0 ? Math.min(100, Math.round((cItem.expense / cItem.allocated) * 100)) : 0;
      const cNote = c.note || c.purpose || '';

      return `
        <div class="fund-card" style="--fund-color:${c.color};padding:14px 15px;gap:10px;" data-open-sub="${c.id}">
          <div class="row-between" style="align-items:flex-start;">
            <div class="row-wrap" style="gap:8px;flex-wrap:nowrap;min-width:0;">
              <span class="fund-pill-dot" style="background:${c.color};width:11px;height:11px;"></span>
              <div style="min-width:0;">
                <div class="font-bold truncate" style="font-size:15px;">${escapeHTML(c.name)}</div>
                ${cNote ? `<div class="kpi-meta truncate">${escapeHTML(cNote)}</div>` : ''}
              </div>
            </div>
            <div class="row-wrap" style="gap:4px;" data-stop-nav="1">
              <button type="button" class="icon-btn icon-btn-sm" data-quick-sub-exp="${c.id}" title="Ghi chi tiêu nhanh">${icon('plus', 14)}</button>
              <button type="button" class="icon-btn icon-btn-sm" data-edit-sub="${c.id}" title="Sửa số tiền phân bổ">${icon('edit', 14)}</button>
            </div>
          </div>

          <div>
            <div class="kpi-label">Số dư còn lại</div>
            <div class="font-bold tabular-nums ${cItem.currentBalance < 0 ? 'text-expense' : ''}" style="font-size:19px;">
              ${formatVND(cItem.currentBalance)}
            </div>
            <div class="kpi-meta tabular-nums">Phân bổ từ quỹ lớn: <strong>${formatVND(cItem.allocated)}</strong></div>
          </div>

          ${
            cItem.allocated > 0
              ? `
                <div>
                  <div class="progress-track" style="height:6px;">
                    <div class="progress-fill ${cItem.currentBalance < 0 ? 'exceeded' : spentPct >= 80 ? 'warning' : ''}" style="width:${spentPct}%"></div>
                  </div>
                </div>
              `
              : ''
          }

          ${
            lim
              ? `<div class="kpi-meta tabular-nums" style="font-size:11.5px;">Hạn mức tháng: ${formatVND(lim.spent, { showSymbol: false })} / ${formatVND(lim.limit)} (${formatPercent(lim.percent, 0)})</div>`
              : ''
          }

          <div class="row-between" style="font-size:12px;border-top:1px solid var(--border);padding-top:8px;">
            <span class="text-income tabular-nums">Thu: +${formatVND(cItem.income, { showSymbol: false })}</span>
            <span class="text-expense tabular-nums">Chi: -${formatVND(cItem.expense, { showSymbol: false })}</span>
            <span class="text-muted">${cItem.txCount} GD</span>
          </div>
        </div>
      `;
    })
    .join('');

  const txRowsHTML =
    recentTxs.length > 0
      ? recentTxs
          .map((tx) => {
            let color = f.color || '#64748b';
            let ic = 'wallet';
            let sub = formatDateVN(tx.date);
            let amt = '';
            let cls = '';

            if (tx.type === 'income') {
              const tf = fundMap.get(tx.fundId);
              color = tf?.color || '#059669';
              ic = 'arrowDownLeft';
              sub += ` • ${tf?.name || f.name}`;
              amt = `+${formatVND(tx.amount)}`;
              cls = 'text-income';
            } else if (tx.type === 'expense') {
              const tf = fundMap.get(tx.fundId);
              color = tf?.color || '#e11d48';
              ic = 'arrowUpRight';
              sub += ` • ${tf?.name || f.name}`;
              amt = `-${formatVND(tx.amount)}`;
              cls = 'text-expense';
            } else if (tx.type === 'transfer') {
              color = '#2563eb';
              ic = 'transfer';
              sub += ` • ${getFundDisplayName(fundMap.get(tx.fromFundId), fundMap)} → ${getFundDisplayName(fundMap.get(tx.toFundId), fundMap)}`;
              amt = formatVND(tx.amount);
              cls = 'text-transfer';
            } else {
              const tf = fundMap.get(tx.fundId);
              color = '#d97706';
              ic = 'sliders';
              sub += ` • Điều chỉnh (${tf?.name || f.name})`;
              amt = formatVND(tx.amount, { signed: true });
              cls = 'text-warning';
            }

            const extraNote = tx.note || tx.reason;
            return `
              <div class="tx-row">
                <div class="tx-left">
                  <div class="tx-icon" style="background:${color};width:34px;height:34px;">${icon(ic, 15)}</div>
                  <div class="tx-info">
                    <div class="tx-title">${escapeHTML(tx.title)}</div>
                    <div class="tx-meta">${escapeHTML(sub)}${extraNote ? ` • ${escapeHTML(extraNote)}` : ''}</div>
                  </div>
                </div>
                <div class="tx-right">
                  <span class="tx-amount tabular-nums ${cls}">${amt}</span>
                  <button type="button" class="icon-btn icon-btn-sm" data-edit-tx="${tx.id}" title="Sửa">${icon('edit', 14)}</button>
                  <button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-del-tx="${tx.id}" title="Xóa">${icon('trash', 14)}</button>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state" style="padding:20px;">Chưa có giao dịch nào trong nhóm quỹ này.</div>`;

  root.innerHTML = `
    <div class="section-stack">
      <div class="row-between">
        <button type="button" class="btn btn-outline btn-sm" id="back-to-funds">
          ${icon('arrowLeft', 15)} Tất cả quỹ lớn
        </button>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="parent-add-sub">${icon('plus', 14)} Thêm quỹ nhỏ</button>
          <button type="button" class="btn btn-outline btn-sm" id="parent-edit">${icon('edit', 14)} Sửa số tiền / tên</button>
          <button type="button" class="btn btn-income btn-sm" id="parent-add-income">${icon('plus', 14)} Thu thêm</button>
          <button type="button" class="btn btn-expense btn-sm" id="parent-add-expense">${icon('plus', 14)} Ghi chi</button>
          <button type="button" class="btn btn-ghost btn-sm text-expense" id="parent-delete">${icon('trash', 14)} Xóa</button>
        </div>
      </div>

      <!-- Parent Fund Summary Card -->
      <div class="card" style="border-top:4px solid ${f.color};">
        <div class="row-between" style="align-items:flex-start;">
          <div>
            <div class="row-wrap" style="gap:8px;">
              <h2 style="margin:0;font-size:21px;">${escapeHTML(f.name)}</h2>
              <span class="badge badge-neutral">Quỹ lớn</span>
            </div>
            ${noteText ? `<div class="kpi-meta" style="margin-top:3px;">${escapeHTML(noteText)}</div>` : ''}
          </div>
          <div class="text-right">
            <div class="kpi-label">Tổng còn lại (gồm các quỹ nhỏ)</div>
            <div class="kpi-value tabular-nums ${info.groupBalance < 0 ? 'text-expense' : 'text-primary'}" style="font-size:26px;">${formatVND(info.groupBalance)}</div>
          </div>
        </div>

        <div class="grid grid-4" style="margin-top:14px;gap:10px;">
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Nguồn quỹ lớn</span>
            <span class="font-bold tabular-nums">${formatVND(info.directPool)}</span>
            <span class="kpi-meta">Ban đầu: ${formatVND(info.initialBalance)}</span>
          </div>
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Đã phân bổ (${info.children.length} quỹ nhỏ)</span>
            <span class="font-bold tabular-nums text-primary">${formatVND(info.allocatedTotal)}</span>
          </div>
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Chưa phân bổ</span>
            <span class="font-bold tabular-nums ${allocOver ? 'text-expense' : 'text-income'}">${formatVND(info.unallocatedBalance)}</span>
            ${allocOver ? `<span class="kpi-meta text-expense">Vượt nguồn quỹ lớn!</span>` : ''}
          </div>
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Tổng chi nhóm quỹ</span>
            <span class="font-bold tabular-nums text-expense">-${formatVND(info.groupExpense)}</span>
            <span class="kpi-meta">Thu thêm: +${formatVND(info.groupIncome)}</span>
          </div>
        </div>

        ${
          info.directPool > 0
            ? `
              <div style="margin-top:14px;">
                <div class="row-between" style="font-size:12.5px;margin-bottom:5px;">
                  <span class="text-muted">Tỷ lệ đã phân bổ từ quỹ lớn</span>
                  <strong class="tabular-nums ${allocOver ? 'text-expense' : ''}">${formatPercent(allocPct, 0)}</strong>
                </div>
                <div class="progress-track">
                  <div class="progress-fill ${allocOver ? 'exceeded' : ''}" style="width:${Math.min(100, Math.round(allocPct))}%"></div>
                </div>
              </div>
            `
            : ''
        }
      </div>

      <!-- Sub-funds Allocation Grid -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Các quỹ nhỏ phân bổ từ "${escapeHTML(f.name)}" (${info.children.length})</h3>
            <p class="card-subtitle">Nhấn vào từng quỹ nhỏ để ghi thu – chi, xem lịch và thống kê riêng; nhấn biểu tượng sửa để điều chỉnh số tiền phân bổ</p>
          </div>
        </div>
        <div class="grid grid-3" style="gap:12px;">
          ${subCardsHTML}
          <button type="button" class="fund-card-add" id="parent-add-sub-card">
            ${icon('plus', 18)}
            <span>Thêm quỹ nhỏ &amp; phân bổ</span>
          </button>
        </div>
      </div>

      <!-- Group Spending Breakdown + Recent Txs -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Chi tiêu theo quỹ nhỏ (Tháng ${monthStr.slice(5)}/${monthStr.slice(0, 4)})</h3>
          </div>
          ${
            groupSummary.expenseBreakdown.length > 0
              ? `<div class="chart-box chart-box-sm"><canvas id="parent-doughnut-chart"></canvas></div>`
              : `<div class="empty-state" style="padding:32px 12px;">Chưa có khoản chi nào trong tháng này.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Giao dịch gần đây (${groupTxs.length})</h3>
            ${groupTxs.length > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="parent-view-all-tx">Xem tất cả</button>` : ''}
          </div>
          <div class="tx-list">${txRowsHTML}</div>
        </div>
      </div>

      <!-- Group Calendar -->
      <div id="parent-fund-calendar"></div>
    </div>
  `;

  if (groupSummary.expenseBreakdown.length > 0) {
    renderExpenseDoughnut('parent-doughnut-chart', groupSummary.expenseBreakdown);
  }

  renderCalendarWidget({
    container: root.querySelector('#parent-fund-calendar'),
    funds: state.funds,
    transactions: state.transactions,
    monthStr,
    fundId: parentId,
    showFundFilter: false,
    onChangeMonth: (nextMonth) => {
      state.ui.calendarMonth = nextMonth;
      renderParentFundDetail(root, parentId, { navigate });
    }
  });

  root.querySelector('#back-to-funds')?.addEventListener('click', () => {
    state.ui.selectedFundId = null;
    navigate('funds');
  });

  root.querySelector('#parent-add-sub')?.addEventListener('click', () => openFundModal(null, { parentId }));
  root.querySelector('#parent-add-sub-card')?.addEventListener('click', () => openFundModal(null, { parentId }));
  root.querySelector('#parent-edit')?.addEventListener('click', () => openFundModal(f));
  root.querySelector('#parent-add-income')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'income', defaultFundId: parentId, defaultDate: toDateStr() })
  );
  root.querySelector('#parent-add-expense')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'expense', defaultFundId: parentId, defaultDate: toDateStr() })
  );

  root.querySelector('#parent-delete')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: `Xóa quỹ lớn "${f.name}"`,
      message:
        info.children.length > 0 || groupTxs.length > 0
          ? `Quỹ lớn này đang có ${info.children.length} quỹ nhỏ và ${groupTxs.length} giao dịch liên quan. Xóa sẽ xóa toàn bộ các quỹ nhỏ và giao dịch đó. Bạn có chắc muốn tiếp tục?`
          : `Bạn có chắc muốn xóa quỹ lớn "${f.name}"?`,
      confirmText: 'Xóa quỹ lớn',
      danger: true
    });
    if (ok) {
      await deleteFund(parentId, { deleteTransactions: true });
      showToast(`Đã xóa quỹ lớn "${f.name}".`, 'success');
      navigate('funds');
    }
  });

  root.querySelector('#parent-view-all-tx')?.addEventListener('click', () => {
    state.ui.txFundId = parentId;
    navigate('transactions');
  });

  root.addEventListener('click', async (e) => {
    const quickExp = e.target.closest('[data-quick-sub-exp]');
    if (quickExp) {
      e.stopPropagation();
      openQuickAddModal({ defaultType: 'expense', defaultFundId: quickExp.dataset.quickSubExp, defaultDate: toDateStr() });
      return;
    }
    const editSub = e.target.closest('[data-edit-sub]');
    if (editSub) {
      e.stopPropagation();
      const sub = state.funds.find((x) => x.id === editSub.dataset.editSub);
      if (sub) openFundModal(sub);
      return;
    }
    const subCard = e.target.closest('[data-open-sub]');
    if (subCard && !e.target.closest('[data-stop-nav]')) {
      state.ui.selectedFundId = subCard.dataset.openSub;
      navigate('funds');
      return;
    }
    const editTx = e.target.closest('[data-edit-tx]');
    if (editTx) {
      const tx = state.transactions.find((t) => t.id === editTx.dataset.editTx);
      if (tx) openQuickAddModal({ tx });
      return;
    }
    const delTx = e.target.closest('[data-del-tx]');
    if (delTx) {
      const tx = state.transactions.find((t) => t.id === delTx.dataset.delTx);
      if (!tx) return;
      const ok = await confirmDialog({
        title: 'Xóa giao dịch',
        message: `Xóa giao dịch "${tx.title}" (${formatVND(Math.abs(tx.amount))})?`,
        confirmText: 'Xóa',
        danger: true
      });
      if (ok) {
        await deleteTransaction(tx.id);
        showToast('Đã xóa giao dịch.', 'success');
      }
    }
  });
}

/**
 * Detail View for a Quỹ nhỏ (Sub-fund) — full Thu/Chi, Calendar, History, Edit allocation, Adjust balance.
 */
function renderSubFundDetail(root, subFundId, { navigate }) {
  const fundState = computeFundBalances(state.funds, state.transactions);
  const info = fundState.byFundId.get(subFundId);
  if (!info) return;
  const f = info.fund;
  const parent = state.funds.find((x) => x.id === f.parentId);

  const fundMap = new Map(state.funds.map((x) => [x.id, x]));
  const fundTxs = sortTransactionsNewest(filterTransactionsByFund(state.transactions, subFundId));
  const recentTxs = fundTxs.slice(0, 15);
  const monthStr = state.ui.calendarMonth || toMonthStr();

  const limitState = computeFundLimitsStatus(state.funds, state.transactions, monthStr, subFundId);
  const lim = limitState.items[0] || null;
  const noteText = f.note || f.purpose || '';

  const txRowsHTML =
    recentTxs.length > 0
      ? recentTxs
          .map((tx) => {
            let color = f.color || '#64748b';
            let ic = 'wallet';
            let sub = formatDateVN(tx.date);
            let amt = '';
            let cls = '';

            if (tx.type === 'income') {
              ic = 'arrowDownLeft';
              amt = `+${formatVND(tx.amount)}`;
              cls = 'text-income';
            } else if (tx.type === 'expense') {
              ic = 'arrowUpRight';
              amt = `-${formatVND(tx.amount)}`;
              cls = 'text-expense';
            } else if (tx.type === 'transfer') {
              const isOut = tx.fromFundId === subFundId;
              const other = fundMap.get(isOut ? tx.toFundId : tx.fromFundId);
              color = '#2563eb';
              ic = 'transfer';
              sub += ` • ${isOut ? `Chuyển đến ${getFundDisplayName(other, fundMap)}` : `Nhận từ ${getFundDisplayName(other, fundMap)}`}`;
              amt = `${isOut ? '-' : '+'}${formatVND(tx.amount)}`;
              cls = 'text-transfer';
            } else {
              color = '#d97706';
              ic = 'sliders';
              sub += ' • Điều chỉnh số dư';
              amt = formatVND(tx.amount, { signed: true });
              cls = 'text-warning';
            }

            const extraNote = tx.note || tx.reason;
            return `
              <div class="tx-row">
                <div class="tx-left">
                  <div class="tx-icon" style="background:${color};width:34px;height:34px;">${icon(ic, 15)}</div>
                  <div class="tx-info">
                    <div class="tx-title">${escapeHTML(tx.title)}</div>
                    <div class="tx-meta">${escapeHTML(sub)}${extraNote ? ` • ${escapeHTML(extraNote)}` : ''}</div>
                  </div>
                </div>
                <div class="tx-right">
                  <span class="tx-amount tabular-nums ${cls}">${amt}</span>
                  <button type="button" class="icon-btn icon-btn-sm" data-edit-tx="${tx.id}" title="Sửa">${icon('edit', 14)}</button>
                  <button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-del-tx="${tx.id}" title="Xóa">${icon('trash', 14)}</button>
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state" style="padding:20px;">Quỹ nhỏ này chưa có giao dịch nào.</div>`;

  root.innerHTML = `
    <div class="section-stack">
      <div class="row-between">
        <div class="row-wrap">
          <button type="button" class="btn btn-outline btn-sm" id="back-to-parent">
            ${icon('arrowLeft', 15)} ${parent ? escapeHTML(parent.name) : 'Quỹ của tôi'}
          </button>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-expense btn-sm" id="sub-add-expense">${icon('plus', 14)} Chi</button>
          <button type="button" class="btn btn-income btn-sm" id="sub-add-income">${icon('plus', 14)} Thu</button>
          <button type="button" class="btn btn-outline btn-sm" id="sub-transfer">${icon('transfer', 14)} Chuyển</button>
          <button type="button" class="btn btn-outline btn-sm" id="sub-adjust">${icon('sliders', 14)} Điều chỉnh</button>
          <button type="button" class="btn btn-outline btn-sm" id="sub-edit">${icon('edit', 14)} Sửa phân bổ</button>
          <button type="button" class="btn btn-ghost btn-sm text-expense" id="sub-delete">${icon('trash', 14)} Xóa</button>
        </div>
      </div>

      <div class="card" style="border-top:4px solid ${f.color};">
        <div class="row-between" style="align-items:flex-start;">
          <div>
            <div class="row-wrap" style="gap:8px;">
              <h2 style="margin:0;font-size:20px;">${escapeHTML(f.name)}</h2>
              ${parent ? `<span class="badge badge-neutral">Thuộc: ${escapeHTML(parent.name)}</span>` : ''}
            </div>
            ${noteText ? `<div class="kpi-meta" style="margin-top:3px;">${escapeHTML(noteText)}</div>` : ''}
          </div>
          <div class="text-right">
            <div class="kpi-label">Số dư hiện tại</div>
            <div class="kpi-value tabular-nums ${info.currentBalance < 0 ? 'text-expense' : 'text-primary'}" style="font-size:26px;">${formatVND(info.currentBalance)}</div>
          </div>
        </div>

        <div class="grid grid-4" style="margin-top:14px;gap:10px;">
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Được phân bổ</span>
            <span class="font-bold tabular-nums">${formatVND(info.allocated)}</span>
          </div>
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Tổng thu thêm</span>
            <span class="font-bold tabular-nums text-income">+${formatVND(info.income)}</span>
          </div>
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Tổng chi</span>
            <span class="font-bold tabular-nums text-expense">-${formatVND(info.expense)}</span>
          </div>
          <div class="kpi-card" style="padding:10px 12px;">
            <span class="kpi-label">Chuyển quỹ (Vào / Ra)</span>
            <span class="font-bold tabular-nums text-transfer">+${formatVND(info.transferIn, { showSymbol: false })} / -${formatVND(info.transferOut, { showSymbol: false })}</span>
          </div>
        </div>

        ${
          lim
            ? `
              <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
                <div class="row-between" style="font-size:13px;margin-bottom:6px;">
                  <span class="font-semibold">Hạn mức chi tháng này</span>
                  <span class="tabular-nums ${lim.status === 'exceeded' ? 'text-expense font-bold' : lim.status === 'warning' ? 'text-warning font-bold' : ''}">
                    ${formatVND(lim.spent)} / ${formatVND(lim.limit)} (${formatPercent(lim.percent, 0)})
                  </span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill ${lim.status === 'exceeded' ? 'exceeded' : lim.status === 'warning' ? 'warning' : ''}" style="width:${Math.min(100, Math.round(lim.percent))}%"></div>
                </div>
              </div>
            `
            : ''
        }
      </div>

      <div id="sub-fund-calendar"></div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Giao dịch của "${escapeHTML(f.name)}" (${fundTxs.length})</h3>
          ${fundTxs.length > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="sub-view-all-tx">Xem tất cả</button>` : ''}
        </div>
        <div class="tx-list">${txRowsHTML}</div>
      </div>
    </div>
  `;

  renderCalendarWidget({
    container: root.querySelector('#sub-fund-calendar'),
    funds: state.funds,
    transactions: state.transactions,
    monthStr,
    fundId: subFundId,
    showFundFilter: false,
    onChangeMonth: (nextMonth) => {
      state.ui.calendarMonth = nextMonth;
      renderSubFundDetail(root, subFundId, { navigate });
    }
  });

  root.querySelector('#back-to-parent')?.addEventListener('click', () => {
    state.ui.selectedFundId = parent ? parent.id : null;
    navigate('funds');
  });

  root.querySelector('#sub-add-expense')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'expense', defaultFundId: subFundId, defaultDate: toDateStr() })
  );
  root.querySelector('#sub-add-income')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'income', defaultFundId: subFundId, defaultDate: toDateStr() })
  );
  root.querySelector('#sub-transfer')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'transfer', defaultFundId: subFundId, defaultDate: toDateStr() })
  );
  root.querySelector('#sub-adjust')?.addEventListener('click', () => openAdjustBalanceModal(subFundId));
  root.querySelector('#sub-edit')?.addEventListener('click', () => openFundModal(f));

  root.querySelector('#sub-delete')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: `Xóa quỹ nhỏ "${f.name}"`,
      message:
        fundTxs.length > 0
          ? `Quỹ nhỏ này đang có ${fundTxs.length} giao dịch. Xóa sẽ xóa các giao dịch đó và trả lại phần tiền phân bổ về quỹ lớn "${parent?.name || ''}". Tiếp tục?`
          : `Xóa quỹ nhỏ "${f.name}" và trả lại ${formatVND(info.allocated)} về phần chưa phân bổ của "${parent?.name || ''}"?`,
      confirmText: 'Xóa quỹ nhỏ',
      danger: true
    });
    if (ok) {
      await deleteFund(subFundId, { deleteTransactions: true });
      showToast(`Đã xóa quỹ nhỏ "${f.name}".`, 'success');
      navigate('funds');
    }
  });

  root.querySelector('#sub-view-all-tx')?.addEventListener('click', () => {
    state.ui.txFundId = subFundId;
    navigate('transactions');
  });

  root.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-tx]');
    if (editBtn) {
      const tx = state.transactions.find((t) => t.id === editBtn.dataset.editTx);
      if (tx) openQuickAddModal({ tx });
      return;
    }
    const delBtn = e.target.closest('[data-del-tx]');
    if (delBtn) {
      const tx = state.transactions.find((t) => t.id === delBtn.dataset.delTx);
      if (!tx) return;
      const ok = await confirmDialog({
        title: 'Xóa giao dịch',
        message: `Xóa giao dịch "${tx.title}" (${formatVND(Math.abs(tx.amount))})?`,
        confirmText: 'Xóa',
        danger: true
      });
      if (ok) {
        await deleteTransaction(tx.id);
        showToast('Đã xóa giao dịch.', 'success');
      }
    }
  });
}
