import { FUND_TYPES } from '../constants.js';
import { state, deleteFund, deleteTransaction } from '../store.js';
import {
  computeFundBalances,
  computeBalanceTrend,
  filterTransactionsByFund,
  sortTransactionsNewest
} from '../financeEngine.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatVND,
  formatDateVN,
  getMonthRange,
  toDateStr,
  toMonthStr
} from '../utils.js';
import { openFundModal, openAdjustBalanceModal } from '../components/fundModal.js';
import { openQuickAddModal } from '../components/quickAddModal.js';
import { renderCalendarWidget } from '../components/calendarWidget.js';
import { renderBalanceLine } from '../components/charts.js';
import { confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const fundTypeLabelMap = new Map(FUND_TYPES.map((t) => [t.value, t.label]));

export function renderFundsView(root, { navigate }) {
  if (state.ui.selectedFundId) {
    const exists = state.funds.some((f) => f.id === state.ui.selectedFundId);
    if (exists) {
      renderSingleFundDetail(root, state.ui.selectedFundId, { navigate });
      return;
    }
    state.ui.selectedFundId = null;
  }

  const fundState = computeFundBalances(state.funds, state.transactions);

  const cardsHTML =
    fundState.list.length > 0
      ? fundState.list
          .map((item) => {
            const f = item.fund;
            const typeLabel = fundTypeLabelMap.get(f.fundType) || 'Khác';
            return `
              <div class="fund-card" style="--fund-color:${f.color}" data-open-fund="${f.id}">
                <div class="row-between" style="align-items:flex-start;">
                  <div class="row-wrap" style="gap:11px;flex-wrap:nowrap;min-width:0;">
                    <div class="fund-icon-box" style="background:${f.color}">${icon(f.icon, 20)}</div>
                    <div style="min-width:0;">
                      <div class="font-bold truncate" style="font-size:15.5px;">${escapeHTML(f.name)}</div>
                      <div class="kpi-meta">${escapeHTML(typeLabel)} • Bắt đầu ${formatDateVN(f.startDate)}</div>
                    </div>
                  </div>
                  <div class="row-wrap" style="gap:4px;" data-stop-nav="1">
                    <button type="button" class="icon-btn icon-btn-sm" data-adjust-fund="${f.id}" title="Điều chỉnh số dư">${icon('sliders', 14)}</button>
                    <button type="button" class="icon-btn icon-btn-sm" data-edit-fund="${f.id}" title="Sửa quỹ">${icon('edit', 14)}</button>
                  </div>
                </div>

                <div>
                  <div class="kpi-label">Số dư hiện tại</div>
                  <div class="fund-balance tabular-nums ${item.currentBalance < 0 ? 'text-expense' : ''}">${formatVND(item.currentBalance)}</div>
                </div>

                <div class="row-between" style="font-size:12px;border-top:1px solid var(--border);padding-top:10px;">
                  <span class="text-income tabular-nums">Thu: +${formatVND(item.income, { showSymbol: false })}</span>
                  <span class="text-expense tabular-nums">Chi: -${formatVND(item.expense, { showSymbol: false })}</span>
                  <span class="text-muted">${item.txCount} GD</span>
                </div>

                ${f.purpose ? `<div class="kpi-meta truncate">${escapeHTML(f.purpose)}</div>` : ''}
              </div>
            `;
          })
          .join('')
      : `
        <div class="card empty-state" style="grid-column:1/-1;">
          <div class="empty-state-icon">${icon('wallet', 26)}</div>
          <div class="font-semibold">Bạn chưa có quỹ tài chính nào</div>
          <div class="text-muted" style="font-size:13px;">Hãy tạo quỹ đầu tiên (VD: Quỹ tiền mặt, Quỹ lương, Quỹ tiết kiệm...) để bắt đầu quản lý dòng tiền.</div>
          <button type="button" class="btn btn-primary" id="empty-create-fund">${icon('plus', 16)} Tạo quỹ mới</button>
        </div>
      `;

  root.innerHTML = `
    <div class="section-stack">
      <div class="kpi-card kpi-card-hero">
        <div class="row-between">
          <div>
            <div class="kpi-label">Tổng số tiền hiện có trong tất cả các quỹ (${fundState.list.length} quỹ)</div>
            <div class="kpi-value tabular-nums" style="font-size:30px;margin-top:4px;">${formatVND(fundState.totalBalance)}</div>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn" style="background:rgba(255,255,255,0.2);color:#fff;" id="funds-transfer-btn">
              ${icon('transfer', 16)} Chuyển giữa các quỹ
            </button>
            <button type="button" class="btn" style="background:#ffffff;color:#0f766e;" id="funds-create-btn">
              ${icon('plus', 16)} Tạo quỹ mới
            </button>
          </div>
        </div>
      </div>

      <div class="row-between">
        <div>
          <h2 style="margin:0;font-size:16.5px;">Danh sách quỹ tài chính</h2>
          <p class="card-subtitle">Nhấn vào từng quỹ để mở trang quản lý riêng và lịch thu – chi của quỹ đó</p>
        </div>
      </div>

      <div class="grid grid-3">${cardsHTML}</div>
    </div>
  `;

  root.querySelector('#funds-create-btn')?.addEventListener('click', () => openFundModal());
  root.querySelector('#empty-create-fund')?.addEventListener('click', () => openFundModal());
  root.querySelector('#funds-transfer-btn')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'transfer' })
  );

  root.addEventListener('click', (e) => {
    const adjustBtn = e.target.closest('[data-adjust-fund]');
    if (adjustBtn) {
      e.stopPropagation();
      openAdjustBalanceModal(adjustBtn.dataset.adjustFund);
      return;
    }
    const editBtn = e.target.closest('[data-edit-fund]');
    if (editBtn) {
      e.stopPropagation();
      const fund = state.funds.find((f) => f.id === editBtn.dataset.editFund);
      if (fund) openFundModal(fund);
      return;
    }
    const card = e.target.closest('[data-open-fund]');
    if (card && !e.target.closest('[data-stop-nav]')) {
      state.ui.selectedFundId = card.dataset.openFund;
      navigate('funds');
    }
  });
}

/**
 * Dedicated Management Page for a Single Fund (Section II.1 & II.2).
 */
function renderSingleFundDetail(root, fundId, { navigate }) {
  const fundState = computeFundBalances(state.funds, state.transactions);
  const info = fundState.byFundId.get(fundId);
  if (!info) return;
  const f = info.fund;
  const typeLabel = fundTypeLabelMap.get(f.fundType) || 'Khác';

  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const fundMap = new Map(state.funds.map((x) => [x.id, x]));

  const fundTxs = sortTransactionsNewest(filterTransactionsByFund(state.transactions, fundId));
  const recentTxs = fundTxs.slice(0, 15);

  const monthStr = state.ui.calendarMonth || toMonthStr();
  const monthRange = getMonthRange(monthStr);
  const trendPoints = computeBalanceTrend(state.funds, state.transactions, monthRange.start, monthRange.end, fundId);

  const txRowsHTML =
    recentTxs.length > 0
      ? recentTxs
          .map((tx) => {
            let color = '#64748b';
            let ic = 'tag';
            let sub = '';
            let amt = '';
            let cls = '';

            if (tx.type === 'income') {
              const c = catMap.get(tx.categoryId);
              color = c?.color || '#10b981';
              ic = c?.icon || 'coins';
              sub = `${formatDateVN(tx.date)} • ${c?.name || 'Thu nhập'}`;
              amt = `+${formatVND(tx.amount)}`;
              cls = 'text-income';
            } else if (tx.type === 'expense') {
              const c = catMap.get(tx.categoryId);
              color = c?.color || '#e11d48';
              ic = c?.icon || 'tag';
              sub = `${formatDateVN(tx.date)} • ${c?.name || 'Chi tiêu'}`;
              amt = `-${formatVND(tx.amount)}`;
              cls = 'text-expense';
            } else if (tx.type === 'transfer') {
              const isOut = tx.fromFundId === fundId;
              const other = fundMap.get(isOut ? tx.toFundId : tx.fromFundId);
              color = '#2563eb';
              ic = 'transfer';
              sub = `${formatDateVN(tx.date)} • ${isOut ? `Chuyển đến ${other?.name || '?'}` : `Nhận từ ${other?.name || '?'}`}`;
              amt = `${isOut ? '-' : '+'}${formatVND(tx.amount)}`;
              cls = 'text-transfer';
            } else {
              color = '#d97706';
              ic = 'sliders';
              sub = `${formatDateVN(tx.date)} • Điều chỉnh số dư`;
              amt = formatVND(tx.amount, { signed: true });
              cls = 'text-warning';
            }

            return `
              <div class="tx-row">
                <div class="tx-left">
                  <div class="tx-icon" style="background:${color}">${icon(ic, 16)}</div>
                  <div class="tx-info">
                    <div class="tx-title">${escapeHTML(tx.title)}</div>
                    <div class="tx-meta">${escapeHTML(sub)}${tx.note ? ` • ${escapeHTML(tx.note)}` : ''}</div>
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
      : `<div class="empty-state" style="padding:20px;">Quỹ này chưa có giao dịch nào. Hãy nhấn vào bất kỳ ngày nào trên lịch hoặc dùng nút Ghi Thu/Chi ở trên.</div>`;

  root.innerHTML = `
    <div class="section-stack">
      <div class="row-between">
        <button type="button" class="btn btn-outline btn-sm" id="back-to-funds">
          ${icon('arrowLeft', 15)} Tất cả các quỹ
        </button>
        <div class="row-wrap">
          <button type="button" class="btn btn-expense btn-sm" id="fund-add-expense">${icon('plus', 14)} Chi tiêu</button>
          <button type="button" class="btn btn-income btn-sm" id="fund-add-income">${icon('plus', 14)} Thu nhập</button>
          <button type="button" class="btn btn-outline btn-sm" id="fund-transfer">${icon('transfer', 14)} Chuyển quỹ</button>
          <button type="button" class="btn btn-outline btn-sm" id="fund-adjust">${icon('sliders', 14)} Điều chỉnh số dư</button>
          <button type="button" class="btn btn-outline btn-sm" id="fund-edit">${icon('edit', 14)} Sửa</button>
          <button type="button" class="btn btn-ghost btn-sm text-expense" id="fund-delete">${icon('trash', 14)} Xóa</button>
        </div>
      </div>

      <div class="card" style="border-top:4px solid ${f.color};">
        <div class="row-between" style="align-items:flex-start;">
          <div class="row-wrap" style="gap:14px;">
            <div class="fund-icon-box" style="background:${f.color};width:48px;height:48px;">${icon(f.icon, 24)}</div>
            <div>
              <h2 style="margin:0;font-size:20px;">${escapeHTML(f.name)}</h2>
              <div class="kpi-meta">${escapeHTML(typeLabel)} • Quản lý từ ${formatDateVN(f.startDate)}${f.purpose ? ` • ${escapeHTML(f.purpose)}` : ''}</div>
              ${f.note ? `<div class="kpi-meta" style="margin-top:2px;">Ghi chú: ${escapeHTML(f.note)}</div>` : ''}
            </div>
          </div>
          <div class="text-right">
            <div class="kpi-label">Số dư hiện tại</div>
            <div class="kpi-value tabular-nums ${info.currentBalance < 0 ? 'text-expense' : 'text-primary'}" style="font-size:28px;">${formatVND(info.currentBalance)}</div>
          </div>
        </div>

        <div class="grid grid-4" style="margin-top:16px;gap:10px;">
          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Số tiền ban đầu</span>
            <span class="font-bold tabular-nums">${formatVND(info.initialBalance)}</span>
          </div>
          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Tổng thu vào quỹ</span>
            <span class="font-bold tabular-nums text-income">+${formatVND(info.income)}</span>
          </div>
          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Tổng chi từ quỹ</span>
            <span class="font-bold tabular-nums text-expense">-${formatVND(info.expense)}</span>
          </div>
          <div class="kpi-card" style="padding:11px 13px;">
            <span class="kpi-label">Chuyển quỹ (Vào / Ra)</span>
            <span class="font-bold tabular-nums text-transfer">+${formatVND(info.transferIn, { showSymbol: false })} / -${formatVND(info.transferOut, { showSymbol: false })}</span>
          </div>
        </div>
      </div>

      <!-- Fund's own Daily Calendar -->
      <div id="single-fund-calendar"></div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Biến động số dư quỹ trong tháng</h3>
              <p class="card-subtitle">Số dư cuối ngày theo dòng thời gian</p>
            </div>
          </div>
          <div class="chart-box chart-box-sm">
            <canvas id="single-fund-trend-chart"></canvas>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Giao dịch gần đây của quỹ</h3>
              <p class="card-subtitle">Hiển thị ${recentTxs.length} / ${fundTxs.length} giao dịch</p>
            </div>
            ${fundTxs.length > 0 ? `<button type="button" class="btn btn-ghost btn-sm" id="fund-view-all-tx">Xem tất cả</button>` : ''}
          </div>
          <div class="tx-list">${txRowsHTML}</div>
        </div>
      </div>
    </div>
  `;

  // Mount fund's calendar
  renderCalendarWidget({
    container: root.querySelector('#single-fund-calendar'),
    funds: state.funds,
    transactions: state.transactions,
    monthStr,
    fundId,
    showFundFilter: false,
    onChangeMonth: (nextMonth) => {
      state.ui.calendarMonth = nextMonth;
      renderSingleFundDetail(root, fundId, { navigate });
    }
  });

  // Render fund balance trend chart
  renderBalanceLine('single-fund-trend-chart', trendPoints);

  root.querySelector('#back-to-funds')?.addEventListener('click', () => {
    state.ui.selectedFundId = null;
    navigate('funds');
  });

  root.querySelector('#fund-add-expense')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'expense', defaultFundId: fundId, defaultDate: toDateStr() })
  );
  root.querySelector('#fund-add-income')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'income', defaultFundId: fundId, defaultDate: toDateStr() })
  );
  root.querySelector('#fund-transfer')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'transfer', defaultFundId: fundId, defaultDate: toDateStr() })
  );
  root.querySelector('#fund-adjust')?.addEventListener('click', () => openAdjustBalanceModal(fundId));
  root.querySelector('#fund-edit')?.addEventListener('click', () => openFundModal(f));

  root.querySelector('#fund-delete')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: `Xóa quỹ "${f.name}"`,
      message:
        fundTxs.length > 0
          ? `Quỹ này đang có ${fundTxs.length} giao dịch liên quan. Xóa quỹ sẽ đồng thời xóa các giao dịch đó và tính lại tổng tài sản. Bạn có chắc muốn tiếp tục?`
          : `Bạn có chắc muốn xóa quỹ "${f.name}"?`,
      confirmText: 'Xóa quỹ',
      danger: true
    });
    if (ok) {
      await deleteFund(fundId, { deleteTransactions: true });
      showToast(`Đã xóa quỹ "${f.name}".`, 'success');
      navigate('funds');
    }
  });

  root.querySelector('#fund-view-all-tx')?.addEventListener('click', () => {
    state.ui.txFundId = fundId;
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
        showToast('Đã xóa giao dịch và tính lại số dư.', 'success');
      }
    }
  });
}
