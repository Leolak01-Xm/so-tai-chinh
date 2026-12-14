import { state, deleteTransaction } from '../store.js';
import { computeDaySummary } from '../financeEngine.js';
import { icon } from '../icons.js';
import { escapeHTML, formatDateLongVN, formatVND } from '../utils.js';
import { openModal, confirmDialog } from './modal.js';
import { openQuickAddModal } from './quickAddModal.js';
import { showToast } from './toast.js';

/**
 * Day Card Detail Modal (Section II.2).
 * Shows all transactions for a date, quick Thu/Chi/Chuyển quỹ buttons,
 * edit/delete controls, and automatic day summary + end-of-day balance!
 */
export function openDayDetailModal(dateStr, fundId = 'all') {
  const isSingleFund = Boolean(fundId && fundId !== 'all');
  const fund = isSingleFund ? state.funds.find((f) => f.id === fundId) : null;
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));

  const summary = computeDaySummary(state.funds, state.transactions, dateStr, isSingleFund ? fundId : null);

  const renderTxRow = (tx) => {
    let badgeColor = '#64748b';
    let badgeIcon = 'tag';
    let subMeta = '';
    let amtText = formatVND(tx.amount);
    let amtClass = '';

    if (tx.type === 'income') {
      const cat = catMap.get(tx.categoryId);
      const f = fundMap.get(tx.fundId);
      badgeColor = cat?.color || '#10b981';
      badgeIcon = cat?.icon || 'coins';
      subMeta = `${cat?.name || 'Thu nhập'} • ${f?.name || 'Quỹ'}`;
      amtText = `+${formatVND(tx.amount)}`;
      amtClass = 'text-income';
    } else if (tx.type === 'expense') {
      const cat = catMap.get(tx.categoryId);
      const f = fundMap.get(tx.fundId);
      badgeColor = cat?.color || '#e11d48';
      badgeIcon = cat?.icon || 'tag';
      subMeta = `${cat?.name || 'Chi tiêu'} • ${f?.name || 'Quỹ'}`;
      amtText = `-${formatVND(tx.amount)}`;
      amtClass = 'text-expense';
    } else if (tx.type === 'transfer') {
      const fromF = fundMap.get(tx.fromFundId);
      const toF = fundMap.get(tx.toFundId);
      badgeColor = '#2563eb';
      badgeIcon = 'transfer';
      subMeta = `Chuyển quỹ: ${fromF?.name || '?'} → ${toF?.name || '?'}`;
      if (isSingleFund) {
        const isOut = tx.fromFundId === fundId;
        amtText = `${isOut ? '-' : '+'}${formatVND(tx.amount)}`;
      }
      amtClass = 'text-transfer';
    } else {
      const f = fundMap.get(tx.fundId);
      badgeColor = '#d97706';
      badgeIcon = 'sliders';
      subMeta = `Điều chỉnh số dư • ${f?.name || 'Quỹ'}`;
      amtText = formatVND(tx.amount, { signed: true });
      amtClass = 'text-warning';
    }

    const extraParts = [tx.time, tx.reason, tx.note].filter(Boolean);

    return `
      <div class="tx-row" data-tx-id="${tx.id}">
        <div class="tx-left">
          <div class="tx-icon" style="background:${badgeColor}">${icon(badgeIcon, 17)}</div>
          <div class="tx-info">
            <div class="tx-title">${escapeHTML(tx.title)}</div>
            <div class="tx-meta">
              <span>${escapeHTML(subMeta)}</span>
              ${extraParts.length ? `<span>• ${escapeHTML(extraParts.join(' — '))}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="tx-right">
          <span class="tx-amount tabular-nums ${amtClass}">${amtText}</span>
          <button type="button" class="icon-btn icon-btn-sm" data-edit-tx="${tx.id}" title="Sửa">${icon('edit', 14)}</button>
          <button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-del-tx="${tx.id}" title="Xóa">${icon('trash', 14)}</button>
        </div>
      </div>
    `;
  };

  const listHTML =
    summary.transactions.length > 0
      ? `<div class="tx-list">${summary.transactions.map(renderTxRow).join('')}</div>`
      : `
        <div class="empty-state" style="padding:24px 12px;">
          <div class="empty-state-icon">${icon('calendar', 24)}</div>
          <div>Chưa có giao dịch nào trong ngày này.</div>
        </div>
      `;

  const scopeBadge = fund
    ? `<span class="badge badge-neutral">${escapeHTML(fund.name)}</span>`
    : `<span class="badge badge-neutral">Tất cả các quỹ</span>`;

  const bodyHTML = `
    <div class="row-between" style="margin-bottom:14px;">
      <div>
        <div class="font-bold" style="font-size:15px;">${escapeHTML(formatDateLongVN(dateStr))}</div>
        <div style="margin-top:4px;">${scopeBadge}</div>
      </div>
      <div class="row-wrap">
        <button type="button" class="btn btn-expense btn-sm" id="day-add-expense">${icon('plus', 14)} Chi</button>
        <button type="button" class="btn btn-income btn-sm" id="day-add-income">${icon('plus', 14)} Thu</button>
        <button type="button" class="btn btn-outline btn-sm" id="day-add-transfer">${icon('transfer', 14)} Chuyển quỹ</button>
      </div>
    </div>

    ${listHTML}

    <div class="day-summary-grid">
      <div class="day-summary-item">
        <span class="day-summary-label">Tổng thu trong ngày</span>
        <span class="day-summary-val tabular-nums text-income">+${formatVND(summary.income)}</span>
      </div>
      <div class="day-summary-item">
        <span class="day-summary-label">Tổng chi trong ngày</span>
        <span class="day-summary-val tabular-nums text-expense">-${formatVND(summary.expense)}</span>
      </div>
      <div class="day-summary-item">
        <span class="day-summary-label">Chênh lệch thu – chi</span>
        <span class="day-summary-val tabular-nums ${summary.netIncomeExpense >= 0 ? 'text-income' : 'text-expense'}">
          ${formatVND(summary.netIncomeExpense, { signed: true })}
        </span>
      </div>
      <div class="day-summary-item">
        <span class="day-summary-label">Số dư cuối ngày ${fund ? `(${escapeHTML(fund.name)})` : '(Tổng các quỹ)'}</span>
        <span class="day-summary-val tabular-nums text-primary">${formatVND(summary.endingBalance)}</span>
      </div>
    </div>
    <div class="kpi-meta tabular-nums" style="margin-top:8px;text-align:right;">
      Số dư đầu ngày: <strong>${formatVND(summary.openingBalance)}</strong>
    </div>
  `;

  openModal({
    title: 'Chi tiết thẻ ngày',
    size: 'lg',
    bodyHTML,
    onMount: (root) => {
      const reopen = () => openDayDetailModal(dateStr, fundId);

      root.querySelector('#day-add-expense')?.addEventListener('click', () => {
        openQuickAddModal({
          defaultType: 'expense',
          defaultDate: dateStr,
          defaultFundId: isSingleFund ? fundId : null,
          onDone: reopen
        });
      });

      root.querySelector('#day-add-income')?.addEventListener('click', () => {
        openQuickAddModal({
          defaultType: 'income',
          defaultDate: dateStr,
          defaultFundId: isSingleFund ? fundId : null,
          onDone: reopen
        });
      });

      root.querySelector('#day-add-transfer')?.addEventListener('click', () => {
        openQuickAddModal({
          defaultType: 'transfer',
          defaultDate: dateStr,
          defaultFundId: isSingleFund ? fundId : null,
          onDone: reopen
        });
      });

      root.addEventListener('click', async (e) => {
        const editBtn = e.target.closest('[data-edit-tx]');
        if (editBtn) {
          const tx = state.transactions.find((t) => t.id === editBtn.dataset.editTx);
          if (tx) openQuickAddModal({ tx, onDone: reopen });
          return;
        }
        const delBtn = e.target.closest('[data-del-tx]');
        if (delBtn) {
          const tx = state.transactions.find((t) => t.id === delBtn.dataset.delTx);
          if (!tx) return;
          const ok = await confirmDialog({
            title: 'Xóa giao dịch',
            message: `Bạn có chắc muốn xóa giao dịch "${tx.title}" (${formatVND(Math.abs(tx.amount))})? Số dư tất cả các ngày sau đó sẽ được tính toán lại tự động.`,
            confirmText: 'Xóa giao dịch',
            danger: true
          });
          if (ok) {
            await deleteTransaction(tx.id);
            showToast('Đã xóa giao dịch và cập nhật lại số dư.', 'success');
          }
          reopen();
        }
      });
    }
  });
}
