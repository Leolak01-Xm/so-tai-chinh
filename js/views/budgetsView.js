import { state, saveBudget, deleteBudget, copyBudgetsFromMonth } from '../store.js';
import { computeMonthlyBudgets, computePeriodSummary } from '../financeEngine.js';
import { renderBudgetProgressBar } from '../components/charts.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatVND,
  formatMonthVN,
  formatPercent,
  formatInputDigits,
  getMonthRange,
  getPrevMonthStr,
  getNextMonthStr,
  parseVND,
  toMonthStr
} from '../utils.js';

export function renderBudgetsView(root) {
  const monthStr = state.ui.budgetMonth || toMonthStr();
  const prevMonthStr = getPrevMonthStr(monthStr);
  const budgetState = computeMonthlyBudgets(state.budgets, state.transactions, state.categories, monthStr);
  const monthRange = getMonthRange(monthStr);
  const periodSummary = computePeriodSummary(state.transactions, state.categories, monthRange.start, monthRange.end);

  const expenseCategories = state.categories.filter((c) => c.type === 'expense');
  const budgetByCatId = new Map(budgetState.items.map((item) => [item.category.id, item]));
  const spentByCatId = new Map(periodSummary.expenseBreakdown.map((item) => [item.categoryId, item.amount]));

  const alertsHTML =
    budgetState.alerts.length > 0
      ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title text-warning">${icon('alert', 18)} Cảnh báo hạn mức chi tiêu</h3>
          </div>
          <div class="insight-list">
            ${budgetState.alerts
              .map((item) => {
                const isOver = item.status === 'exceeded';
                return `
                  <div class="insight-item ${isOver ? 'danger' : 'warning'}">
                    <strong>${escapeHTML(item.category.name)}</strong>:
                    ${
                      isOver
                        ? `Đã <strong>vượt ngân sách</strong> (${formatPercent(item.percent, 0)}) — đã chi ${formatVND(item.spent)} / hạn mức ${formatVND(item.limit)} (vượt ${formatVND(Math.abs(item.remaining))}).`
                        : `Đã sử dụng <strong>${formatPercent(item.percent, 0)}</strong> hạn mức — còn được phép chi ${formatVND(item.remaining)}.`
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  const categoryRowsHTML = expenseCategories
    .map((cat) => {
      const bItem = budgetByCatId.get(cat.id);
      const spent = spentByCatId.get(cat.id) || 0;
      const limit = bItem?.limit || 0;
      const remaining = limit - spent;
      const percent = limit > 0 ? (spent / limit) * 100 : 0;
      const barWidth = Math.min(100, Math.round(percent));
      const status = bItem?.status || 'none';

      let statusBadge = '<span class="badge badge-neutral">Chưa đặt hạn mức</span>';
      if (status === 'exceeded') {
        statusBadge = `<span class="badge badge-expense">Vượt ${formatPercent(percent - 100, 0)}</span>`;
      } else if (status === 'warning') {
        statusBadge = `<span class="badge badge-warning">Cảnh báo ${formatPercent(percent, 0)}</span>`;
      } else if (status === 'ok') {
        statusBadge = `<span class="badge badge-income">${formatPercent(percent, 0)} đã dùng</span>`;
      }

      return `
        <div class="card" style="padding:14px 16px;">
          <div class="row-between" style="margin-bottom:8px;">
            <div class="row-wrap" style="gap:10px;">
              <div class="tx-icon" style="background:${cat.color};width:34px;height:34px;">${icon(cat.icon, 16)}</div>
              <div>
                <div class="font-bold">${escapeHTML(cat.name)}</div>
                <div class="kpi-meta tabular-nums">
                  Đã chi: <strong>${formatVND(spent)}</strong>
                  ${limit > 0 ? ` / Hạn mức: <strong>${formatVND(limit)}</strong>` : ''}
                </div>
              </div>
            </div>
            <div class="row-wrap">
              ${statusBadge}
              <button type="button" class="btn btn-outline btn-sm" data-set-budget="${cat.id}">
                ${limit > 0 ? 'Sửa hạn mức' : 'Đặt hạn mức'}
              </button>
              ${
                bItem
                  ? `<button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-del-budget="${bItem.budget.id}" title="Xóa hạn mức">${icon('trash', 14)}</button>`
                  : ''
              }
            </div>
          </div>

          ${
            limit > 0
              ? `
                <div class="progress-track">
                  <div class="progress-fill ${status === 'exceeded' ? 'exceeded' : status === 'warning' ? 'warning' : ''}" style="width:${barWidth}%"></div>
                </div>
                <div class="row-between" style="margin-top:6px;font-size:12px;">
                  <span class="text-muted">Tỷ lệ sử dụng: <strong class="tabular-nums">${formatPercent(percent, 1)}</strong></span>
                  <span class="tabular-nums ${remaining < 0 ? 'text-expense font-bold' : 'text-income font-semibold'}">
                    ${remaining >= 0 ? `Còn được chi: ${formatVND(remaining)}` : `Đã vượt mức: ${formatVND(Math.abs(remaining))}`}
                  </span>
                </div>
              `
              : ''
          }
        </div>
      `;
    })
    .join('');

  const topSpendHTML =
    periodSummary.expenseBreakdown.length > 0
      ? periodSummary.expenseBreakdown
          .slice(0, 5)
          .map(
            (item, idx) => `
              <div class="row-between" style="padding:8px 0;border-bottom:1px solid var(--border);">
                <div class="row-wrap" style="gap:9px;">
                  <span class="badge badge-neutral">#${idx + 1}</span>
                  <span class="cat-dot" style="background:${item.category.color}">${icon(item.category.icon, 13)}</span>
                  <span class="font-semibold">${escapeHTML(item.category.name)}</span>
                </div>
                <div class="text-right tabular-nums">
                  <div class="font-bold text-expense">${formatVND(item.amount)}</div>
                  <div class="kpi-meta">${formatPercent(item.percent, 1)} tổng chi</div>
                </div>
              </div>
            `
          )
          .join('')
      : `<div class="empty-state" style="padding:20px;">Chưa có khoản chi tiêu nào trong ${formatMonthVN(monthStr)}.</div>`;

  root.innerHTML = `
    <div class="section-stack">
      <div class="row-between">
        <div class="calendar-nav">
          <button type="button" class="icon-btn" id="budget-prev-month" title="Tháng trước">${icon('chevronLeft', 18)}</button>
          <input type="month" class="input" id="budget-month-input" value="${monthStr}" style="width:auto;font-weight:700;" />
          <button type="button" class="icon-btn" id="budget-next-month" title="Tháng sau">${icon('chevronRight', 18)}</button>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="budget-copy-prev">
          ${icon('copy', 14)} Sao chép hạn mức từ ${formatMonthVN(prevMonthStr)}
        </button>
      </div>

      <div class="grid grid-4">
        <div class="kpi-card">
          <span class="kpi-label">Tổng ngân sách ${formatMonthVN(monthStr)}</span>
          <div class="kpi-value tabular-nums">${formatVND(budgetState.totalLimit)}</div>
          <span class="kpi-meta">${budgetState.items.length} danh mục đã đặt hạn mức</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Đã chi (trong danh mục có ngân sách)</span>
          <div class="kpi-value tabular-nums text-expense">${formatVND(budgetState.totalSpent)}</div>
          <span class="kpi-meta">Tổng chi toàn tháng: ${formatVND(periodSummary.expense)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Số tiền còn được phép chi</span>
          <div class="kpi-value tabular-nums ${budgetState.totalRemaining < 0 ? 'text-expense' : 'text-income'}">${formatVND(budgetState.totalRemaining)}</div>
          <span class="kpi-meta">${budgetState.totalRemaining < 0 ? 'Đã vượt tổng ngân sách' : 'Trong giới hạn dự kiến'}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Tỷ lệ đã sử dụng ngân sách</span>
          <div class="kpi-value tabular-nums ${budgetState.overallStatus === 'exceeded' ? 'text-expense' : budgetState.overallStatus === 'warning' ? 'text-warning' : 'text-primary'}">
            ${budgetState.totalLimit > 0 ? formatPercent(budgetState.totalPercent, 1) : '—'}
          </div>
          <span class="kpi-meta">Cảnh báo tự động ở mức 80% và 100%</span>
        </div>
      </div>

      ${alertsHTML}

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Tiến độ sử dụng ngân sách</h3>
              <p class="card-subtitle">So sánh hạn mức dự kiến và chi tiêu thực tế</p>
            </div>
          </div>
          ${
            budgetState.items.length > 0
              ? `<div class="chart-box chart-box-sm"><canvas id="budget-progress-chart"></canvas></div>`
              : `<div class="empty-state" style="padding:36px 12px;">Hãy đặt hạn mức cho các danh mục bên dưới để xem biểu đồ so sánh.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Danh mục chi tiêu cao nhất</h3>
              <p class="card-subtitle">Xếp hạng thực chi trong ${formatMonthVN(monthStr)}</p>
            </div>
          </div>
          <div>${topSpendHTML}</div>
        </div>
      </div>

      <div>
        <h3 style="margin:0 0 10px;font-size:16px;">Thiết lập hạn mức theo từng danh mục (${formatMonthVN(monthStr)})</h3>
        <div class="section-stack" style="gap:10px;">${categoryRowsHTML}</div>
      </div>
    </div>
  `;

  if (budgetState.items.length > 0) {
    renderBudgetProgressBar('budget-progress-chart', budgetState.items);
  }

  root.querySelector('#budget-prev-month')?.addEventListener('click', () => {
    state.ui.budgetMonth = prevMonthStr;
    renderBudgetsView(root);
  });
  root.querySelector('#budget-next-month')?.addEventListener('click', () => {
    state.ui.budgetMonth = getNextMonthStr(monthStr);
    renderBudgetsView(root);
  });
  root.querySelector('#budget-month-input')?.addEventListener('change', (e) => {
    if (e.target.value) {
      state.ui.budgetMonth = e.target.value;
      renderBudgetsView(root);
    }
  });

  root.querySelector('#budget-copy-prev')?.addEventListener('click', async () => {
    try {
      const count = await copyBudgetsFromMonth(prevMonthStr, monthStr);
      showToast(`Đã sao chép ${count} hạn mức từ ${formatMonthVN(prevMonthStr)}.`, 'success');
    } catch (err) {
      showToast(err.message, 'warning');
    }
  });

  root.addEventListener('click', async (e) => {
    const setBtn = e.target.closest('[data-set-budget]');
    if (setBtn) {
      const cat = state.categories.find((c) => c.id === setBtn.dataset.setBudget);
      if (!cat) return;
      const curLimit = budgetByCatId.get(cat.id)?.limit || 0;
      openSetBudgetModal(cat, monthStr, curLimit);
      return;
    }
    const delBtn = e.target.closest('[data-del-budget]');
    if (delBtn) {
      await deleteBudget(delBtn.dataset.delBudget);
      showToast('Đã gỡ hạn mức ngân sách.', 'success');
    }
  });
}

function openSetBudgetModal(cat, monthStr, currentLimit) {
  openModal({
    title: `Hạn mức: ${cat.name} (${formatMonthVN(monthStr)})`,
    bodyHTML: `
      <form id="set-budget-form" class="form-grid" novalidate>
        <div class="field">
          <label class="field-label" for="budget-limit-input">Số tiền hạn mức trong tháng (VNĐ)</label>
          <div class="amount-input-wrap">
            <input id="budget-limit-input" class="input amount-input tabular-nums" inputmode="numeric" placeholder="VD: 3.000.000" value="${currentLimit ? formatInputDigits(currentLimit) : ''}" required />
            <span class="amount-suffix">₫</span>
          </div>
          <div class="quick-chips" id="budget-presets">
            <button type="button" class="chip" data-val="1000000">1 triệu</button>
            <button type="button" class="chip" data-val="2000000">2 triệu</button>
            <button type="button" class="chip" data-val="3000000">3 triệu</button>
            <button type="button" class="chip" data-val="5000000">5 triệu</button>
          </div>
          <span class="kpi-meta">Nhập 0 nếu muốn xóa hạn mức của danh mục này trong tháng.</span>
        </div>
      </form>
    `,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="budget-modal-cancel">Hủy</button>
      <button type="submit" form="set-budget-form" class="btn btn-primary">Lưu hạn mức</button>
    `,
    onMount: (root) => {
      const input = root.querySelector('#budget-limit-input');
      setTimeout(() => input?.focus(), 60);
      input?.addEventListener('input', (e) => {
        e.target.value = formatInputDigits(e.target.value);
      });
      root.querySelector('#budget-presets')?.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-val]');
        if (!chip) return;
        input.value = formatInputDigits(chip.dataset.val);
      });
      root.querySelector('#budget-modal-cancel')?.addEventListener('click', closeModal);
      root.querySelector('#set-budget-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const val = parseVND(input.value, false);
          await saveBudget({ month: monthStr, categoryId: cat.id, limit: val });
          closeModal();
          showToast(val > 0 ? `Đã đặt hạn mức ${formatVND(val)} cho "${cat.name}".` : `Đã gỡ hạn mức cho "${cat.name}".`, 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}
