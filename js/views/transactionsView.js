import { TX_TYPE_LABELS } from '../constants.js';
import { state, deleteTransaction } from '../store.js';
import { sortTransactionsNewest, getFundScopeIds, getFundDisplayName } from '../financeEngine.js';
import { openQuickAddModal } from '../components/quickAddModal.js';
import { confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { icon } from '../icons.js';
import { escapeHTML, formatDateVN, formatDateLongVN, formatVND } from '../utils.js';

export function renderTransactionsView(root) {
  const ui = state.ui;
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));

  const query = (ui.txSearch || '').trim().toLowerCase();
  const numericQuery = query.replace(/[^\d]/g, '');

  const scopeIds = getFundScopeIds(state.funds, ui.txFundId);

  let filtered = state.transactions.filter((tx) => {
    if (ui.txType !== 'all' && tx.type !== ui.txType) return false;
    if (scopeIds) {
      if (!scopeIds.has(tx.fundId) && !scopeIds.has(tx.fromFundId) && !scopeIds.has(tx.toFundId)) {
        return false;
      }
    }
    if (ui.txDateStart && tx.date < ui.txDateStart) return false;
    if (ui.txDateEnd && tx.date > ui.txDateEnd) return false;

    if (query) {
      const fundName = (
        getFundDisplayName(fundMap.get(tx.fundId), fundMap) ||
        `${getFundDisplayName(fundMap.get(tx.fromFundId), fundMap)} ${getFundDisplayName(fundMap.get(tx.toFundId), fundMap)}`
      ).toLowerCase();
      const dateVN = formatDateVN(tx.date).toLowerCase();
      const haystack = `${tx.title || ''} ${tx.reason || ''} ${tx.note || ''} ${fundName} ${dateVN} ${tx.date}`.toLowerCase();
      const matchText = haystack.includes(query);
      const matchAmount = numericQuery.length >= 2 && String(Math.abs(tx.amount)).includes(numericQuery);
      if (!matchText && !matchAmount) return false;
    }
    return true;
  });

  if (ui.txSort === 'date_asc') {
    filtered = [...filtered].sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
  } else if (ui.txSort === 'amount_desc') {
    filtered = [...filtered].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  } else if (ui.txSort === 'amount_asc') {
    filtered = [...filtered].sort((a, b) => Math.abs(a.amount) - Math.abs(b.amount));
  } else {
    filtered = sortTransactionsNewest(filtered);
  }

  let sumIncome = 0;
  let sumExpense = 0;
  for (const tx of filtered) {
    if (tx.type === 'income') sumIncome += tx.amount;
    else if (tx.type === 'expense') sumExpense += tx.amount;
  }

  const grouped = new Map();
  for (const tx of filtered) {
    const key = ui.txSort.startsWith('date') ? tx.date : 'all';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(tx);
  }

  const renderTxCard = (tx) => {
    let color = '#64748b';
    let ic = 'wallet';
    let meta = '';
    let amtText = '';
    let amtClass = '';

    if (tx.type === 'income') {
      const f = fundMap.get(tx.fundId);
      color = f?.color || '#059669';
      ic = 'arrowDownLeft';
      meta = getFundDisplayName(f, fundMap);
      amtText = `+${formatVND(tx.amount)}`;
      amtClass = 'text-income';
    } else if (tx.type === 'expense') {
      const f = fundMap.get(tx.fundId);
      color = f?.color || '#e11d48';
      ic = 'arrowUpRight';
      meta = getFundDisplayName(f, fundMap);
      amtText = `-${formatVND(tx.amount)}`;
      amtClass = 'text-expense';
    } else if (tx.type === 'transfer') {
      const fromF = fundMap.get(tx.fromFundId);
      const toF = fundMap.get(tx.toFundId);
      color = '#2563eb';
      ic = 'transfer';
      meta = `${getFundDisplayName(fromF, fundMap)} → ${getFundDisplayName(toF, fundMap)}`;
      amtText = formatVND(tx.amount);
      amtClass = 'text-transfer';
    } else {
      const f = fundMap.get(tx.fundId);
      color = '#d97706';
      ic = 'sliders';
      meta = `Điều chỉnh • ${getFundDisplayName(f, fundMap)}`;
      amtText = formatVND(tx.amount, { signed: true });
      amtClass = 'text-warning';
    }

    const extra = [
      !ui.txSort.startsWith('date') ? formatDateVN(tx.date) : '',
      tx.time,
      tx.note || tx.reason
    ].filter(Boolean);

    return `
      <div class="tx-row">
        <div class="tx-left">
          <div class="tx-icon" style="background:${color};width:35px;height:35px;">${icon(ic, 16)}</div>
          <div class="tx-info">
            <div class="tx-title">${escapeHTML(tx.title)}</div>
            <div class="tx-meta">
              <span>${escapeHTML(meta)}</span>
              ${extra.length ? `<span>• ${escapeHTML(extra.join(' — '))}</span>` : ''}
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

  let listHTML = '';
  if (filtered.length === 0) {
    listHTML = `
      <div class="card empty-state">
        <div class="empty-state-icon">${icon('search', 22)}</div>
        <div class="font-semibold">Không có giao dịch nào</div>
        <div class="text-muted" style="font-size:13px;">Thử đổi bộ lọc hoặc nhấn "Ghi giao dịch" để thêm mới.</div>
      </div>
    `;
  } else {
    const sections = [];
    for (const [dateKey, items] of grouped.entries()) {
      const dayIn = items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      const dayOut = items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      sections.push(`
        <div class="card" style="padding:14px 16px;">
          ${
            dateKey !== 'all'
              ? `
                <div class="row-between" style="margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border);">
                  <strong style="font-size:14px;">${escapeHTML(formatDateLongVN(dateKey))}</strong>
                  <div class="row-wrap tabular-nums" style="font-size:12.5px;gap:12px;">
                    ${dayIn > 0 ? `<span class="text-income font-semibold">+${formatVND(dayIn)}</span>` : ''}
                    ${dayOut > 0 ? `<span class="text-expense font-semibold">-${formatVND(dayOut)}</span>` : ''}
                  </div>
                </div>
              `
              : ''
          }
          <div class="tx-list">${items.map(renderTxCard).join('')}</div>
        </div>
      `);
    }
    listHTML = sections.join('');
  }

  root.innerHTML = `
    <div class="section-stack">
      <div class="card">
        <div class="form-grid">
          <div class="row-between">
            <div style="flex:1;min-width:220px;">
              <input id="tx-search-input" class="input" placeholder="Tìm theo nội dung, tên quỹ, số tiền, ngày..." value="${escapeHTML(ui.txSearch)}" />
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-outline btn-sm" id="tx-reset-filters">Đặt lại</button>
              <button type="button" class="btn btn-primary btn-sm" id="tx-add-btn">${icon('plus', 14)} Ghi giao dịch</button>
            </div>
          </div>

          <div class="grid grid-3" style="gap:10px;">
            <select id="tx-filter-fund" class="select">
              <option value="all" ${ui.txFundId === 'all' ? 'selected' : ''}>Tất cả các quỹ</option>
              ${state.funds
                .filter((f) => !f.parentId)
                .map((p) => {
                  const subs = state.funds.filter((s) => s.parentId === p.id);
                  if (subs.length === 0) {
                    return `<option value="${p.id}" ${ui.txFundId === p.id ? 'selected' : ''}>${escapeHTML(p.name)}</option>`;
                  }
                  return `
                    <optgroup label="${escapeHTML(p.name)}">
                      <option value="${p.id}" ${ui.txFundId === p.id ? 'selected' : ''}>${escapeHTML(p.name)} (cả nhóm)</option>
                      ${subs.map((s) => `<option value="${s.id}" ${ui.txFundId === s.id ? 'selected' : ''}>↳ ${escapeHTML(s.name)}</option>`).join('')}
                    </optgroup>
                  `;
                })
                .join('')}
            </select>

            <select id="tx-filter-type" class="select">
              <option value="all" ${ui.txType === 'all' ? 'selected' : ''}>Tất cả loại</option>
              ${Object.entries(TX_TYPE_LABELS)
                .map(([k, v]) => `<option value="${k}" ${ui.txType === k ? 'selected' : ''}>${v}</option>`)
                .join('')}
            </select>

            <select id="tx-filter-sort" class="select">
              <option value="date_desc" ${ui.txSort === 'date_desc' ? 'selected' : ''}>Mới nhất trước</option>
              <option value="date_asc" ${ui.txSort === 'date_asc' ? 'selected' : ''}>Cũ nhất trước</option>
              <option value="amount_desc" ${ui.txSort === 'amount_desc' ? 'selected' : ''}>Số tiền lớn nhất</option>
              <option value="amount_asc" ${ui.txSort === 'amount_asc' ? 'selected' : ''}>Số tiền nhỏ nhất</option>
            </select>
          </div>

          <div class="row-wrap" style="gap:10px;">
            <div class="row-wrap" style="gap:6px;">
              <span class="field-label">Từ:</span>
              <input id="tx-date-start" type="date" class="input" style="width:auto;padding:6px 10px;" value="${escapeHTML(ui.txDateStart)}" />
            </div>
            <div class="row-wrap" style="gap:6px;">
              <span class="field-label">Đến:</span>
              <input id="tx-date-end" type="date" class="input" style="width:auto;padding:6px 10px;" value="${escapeHTML(ui.txDateEnd)}" />
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-3" style="gap:10px;">
        <div class="kpi-card" style="padding:11px 14px;">
          <span class="kpi-label">Tổng thu (${filtered.length} GD)</span>
          <strong class="tabular-nums text-income" style="font-size:17px;">+${formatVND(sumIncome)}</strong>
        </div>
        <div class="kpi-card" style="padding:11px 14px;">
          <span class="kpi-label">Tổng chi</span>
          <strong class="tabular-nums text-expense" style="font-size:17px;">-${formatVND(sumExpense)}</strong>
        </div>
        <div class="kpi-card" style="padding:11px 14px;">
          <span class="kpi-label">Chênh lệch</span>
          <strong class="tabular-nums ${sumIncome - sumExpense >= 0 ? 'text-income' : 'text-expense'}" style="font-size:17px;">${formatVND(sumIncome - sumExpense, { signed: true })}</strong>
        </div>
      </div>

      <div class="section-stack" style="gap:12px;">${listHTML}</div>
    </div>
  `;

  const searchInput = root.querySelector('#tx-search-input');
  let searchTimer = null;
  searchInput?.addEventListener('input', (e) => {
    ui.txSearch = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const pos = searchInput.selectionStart;
      renderTransactionsView(root);
      const next = root.querySelector('#tx-search-input');
      if (next) {
        next.focus();
        try { next.setSelectionRange(pos, pos); } catch {}
      }
    }, 180);
  });

  root.querySelector('#tx-filter-type')?.addEventListener('change', (e) => { ui.txType = e.target.value; renderTransactionsView(root); });
  root.querySelector('#tx-filter-fund')?.addEventListener('change', (e) => { ui.txFundId = e.target.value; renderTransactionsView(root); });
  root.querySelector('#tx-filter-sort')?.addEventListener('change', (e) => { ui.txSort = e.target.value; renderTransactionsView(root); });
  root.querySelector('#tx-date-start')?.addEventListener('change', (e) => { ui.txDateStart = e.target.value; renderTransactionsView(root); });
  root.querySelector('#tx-date-end')?.addEventListener('change', (e) => { ui.txDateEnd = e.target.value; renderTransactionsView(root); });

  root.querySelector('#tx-reset-filters')?.addEventListener('click', () => {
    ui.txSearch = '';
    ui.txType = 'all';
    ui.txFundId = 'all';
    ui.txDateStart = '';
    ui.txDateEnd = '';
    ui.txSort = 'date_desc';
    renderTransactionsView(root);
  });

  root.querySelector('#tx-add-btn')?.addEventListener('click', () => openQuickAddModal());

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
