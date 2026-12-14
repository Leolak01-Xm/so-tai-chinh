import { state, saveFund, saveTransaction, findPotentialDuplicates } from '../store.js';
import { computeFundBalances } from '../financeEngine.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatCompactVND,
  formatInputDigits,
  formatVND,
  parseVND,
  toDateStr,
  toTimeStr
} from '../utils.js';
import { openModal, closeModal } from './modal.js';
import { showToast } from './toast.js';

/**
 * Simple, fast Transaction Entry / Edit Modal (Chi / Thu / Chuyển quỹ).
 * Groups user-named sub-funds neatly under their parent funds.
 */
export function openQuickAddModal({
  tx = null,
  defaultType = 'expense',
  defaultDate = toDateStr(),
  defaultFundId = null,
  onDone = null
} = {}) {
  const isEdit = Boolean(tx);

  let activeType = tx ? tx.type : defaultType;

  // Prefer selecting a sub-fund if defaultFundId wasn't passed and sub-funds exist
  const getDefaultPickId = () => {
    if (tx?.fundId) return tx.fundId;
    if (defaultFundId) {
      const target = state.funds.find((f) => f.id === defaultFundId);
      // If user clicked "+ Chi" from a Parent Fund that has sub-funds, default to its first sub-fund for convenience
      if (target && !target.parentId && defaultType === 'expense') {
        const firstChild = state.funds.find((f) => f.parentId === target.id);
        if (firstChild) return firstChild.id;
      }
      return defaultFundId;
    }
    const firstSub = state.funds.find((f) => f.parentId);
    return firstSub?.id || state.funds[0]?.id || '';
  };

  let selectedFundId = getDefaultPickId();
  let selectedFromFundId = tx?.fromFundId || defaultFundId || state.funds[0]?.id || '';
  let selectedToFundId =
    tx?.toFundId ||
    state.funds.find((f) => f.id !== selectedFromFundId)?.id ||
    state.funds[0]?.id ||
    '';

  let duplicateAcknowledged = false;
  let showInlineCreate = state.funds.length === 0;

  const renderFundPickerHTML = () => {
    const fundState = computeFundBalances(state.funds, state.transactions);
    if (!state.funds.some((f) => f.id === selectedFundId)) {
      selectedFundId = getDefaultPickId();
    }

    if (fundState.parentList.length === 0) {
      return `
        <button type="button" class="fund-pill fund-pill-add" id="tx-toggle-new-fund">
          ${icon('plus', 14)} Tạo quỹ đầu tiên
        </button>
      `;
    }

    const groupsHTML = fundState.parentList
      .map((pEntry) => {
        const p = pEntry.fund;
        if (pEntry.children.length === 0) {
          const isSel = p.id === selectedFundId;
          return `
            <button type="button" class="fund-pill ${isSel ? 'selected' : ''}" data-fund-pick="${p.id}">
              <span class="fund-pill-dot" style="background:${p.color}"></span>
              <span class="fund-pill-info">
                <span class="fund-pill-name">${escapeHTML(p.name)}</span>
                <span class="fund-pill-bal tabular-nums">${formatCompactVND(pEntry.groupBalance)} ₫</span>
              </span>
            </button>
          `;
        }

        const childPills = pEntry.children
          .map((cEntry) => {
            const c = cEntry.fund;
            const isSel = c.id === selectedFundId;
            return `
              <button type="button" class="fund-pill ${isSel ? 'selected' : ''}" data-fund-pick="${c.id}">
                <span class="fund-pill-dot" style="background:${c.color}"></span>
                <span class="fund-pill-info">
                  <span class="fund-pill-name">${escapeHTML(c.name)}</span>
                  <span class="fund-pill-bal tabular-nums">${formatCompactVND(cEntry.currentBalance)} ₫</span>
                </span>
              </button>
            `;
          })
          .join('');

        const isParentSel = p.id === selectedFundId;
        const parentDirectPill = `
          <button type="button" class="fund-pill ${isParentSel ? 'selected' : ''}" data-fund-pick="${p.id}" title="Ghi trực tiếp vào phần chưa phân bổ của quỹ lớn">
            <span class="fund-pill-dot" style="background:${p.color}"></span>
            <span class="fund-pill-info">
              <span class="fund-pill-name">${escapeHTML(p.name)} (nguồn)</span>
              <span class="fund-pill-bal tabular-nums">Chưa chia: ${formatCompactVND(pEntry.unallocatedBalance)} ₫</span>
            </span>
          </button>
        `;

        return `
          <div class="fund-picker-group">
            <div class="fund-picker-group-label">
              <span class="fund-pill-dot" style="background:${p.color};width:8px;height:8px;"></span>
              <span>${escapeHTML(p.name)}</span>
              <span class="text-muted tabular-nums" style="font-weight:500;">(${formatCompactVND(pEntry.groupBalance)} ₫)</span>
            </div>
            <div class="fund-picker-grid">${childPills}${parentDirectPill}</div>
          </div>
        `;
      })
      .join('');

    // Separate flat parent-only pills vs grouped sections cleanly
    const hasGrouped = fundState.parentList.some((p) => p.children.length > 0);
    if (!hasGrouped) {
      return `
        <div class="fund-picker-grid">
          ${groupsHTML}
          <button type="button" class="fund-pill fund-pill-add" id="tx-toggle-new-fund">
            ${icon('plus', 14)} Quỹ mới
          </button>
        </div>
      `;
    }

    const standaloneParents = fundState.parentList.filter((p) => p.children.length === 0);
    const groupedParents = fundState.parentList.filter((p) => p.children.length > 0);

    const groupedPart = groupedParents
      .map((pEntry) => {
        const p = pEntry.fund;
        const childPills = pEntry.children
          .map((cEntry) => {
            const c = cEntry.fund;
            const isSel = c.id === selectedFundId;
            return `
              <button type="button" class="fund-pill ${isSel ? 'selected' : ''}" data-fund-pick="${c.id}">
                <span class="fund-pill-dot" style="background:${c.color}"></span>
                <span class="fund-pill-info">
                  <span class="fund-pill-name">${escapeHTML(c.name)}</span>
                  <span class="fund-pill-bal tabular-nums">${formatCompactVND(cEntry.currentBalance)} ₫</span>
                </span>
              </button>
            `;
          })
          .join('');

        const isParentSel = p.id === selectedFundId;
        const parentDirectPill = `
          <button type="button" class="fund-pill ${isParentSel ? 'selected' : ''}" data-fund-pick="${p.id}">
            <span class="fund-pill-dot" style="background:${p.color}"></span>
            <span class="fund-pill-info">
              <span class="fund-pill-name">Nguồn ${escapeHTML(p.name)}</span>
              <span class="fund-pill-bal tabular-nums">Chưa chia: ${formatCompactVND(pEntry.unallocatedBalance)} ₫</span>
            </span>
          </button>
        `;

        return `
          <div class="fund-picker-group">
            <div class="fund-picker-group-label">
              <span class="fund-pill-dot" style="background:${p.color};width:8px;height:8px;"></span>
              <span>${escapeHTML(p.name)}</span>
              <span class="text-muted tabular-nums" style="font-weight:500;">(${formatCompactVND(pEntry.groupBalance)} ₫)</span>
            </div>
            <div class="fund-picker-grid">${childPills}${parentDirectPill}</div>
          </div>
        `;
      })
      .join('');

    const standalonePart = standaloneParents.length
      ? `
        <div class="fund-picker-group">
          <div class="fund-picker-group-label"><span>Quỹ lớn khác</span></div>
          <div class="fund-picker-grid">
            ${standaloneParents
              .map((pEntry) => {
                const p = pEntry.fund;
                const isSel = p.id === selectedFundId;
                return `
                  <button type="button" class="fund-pill ${isSel ? 'selected' : ''}" data-fund-pick="${p.id}">
                    <span class="fund-pill-dot" style="background:${p.color}"></span>
                    <span class="fund-pill-info">
                      <span class="fund-pill-name">${escapeHTML(p.name)}</span>
                      <span class="fund-pill-bal tabular-nums">${formatCompactVND(pEntry.groupBalance)} ₫</span>
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="fund-picker-sections">
        ${groupedPart}
        ${standalonePart}
        <div>
          <button type="button" class="btn btn-outline btn-sm" id="tx-toggle-new-fund">
            ${icon('plus', 13)} Tạo quỹ mới
          </button>
        </div>
      </div>
    `;
  };

  const renderFundSelectOptions = (chosenId) => {
    const fundState = computeFundBalances(state.funds, state.transactions);
    if (fundState.parentList.length === 0) {
      return '<option value="">Chưa có quỹ nào</option>';
    }
    return fundState.parentList
      .map((pEntry) => {
        const p = pEntry.fund;
        if (pEntry.children.length === 0) {
          return `<option value="${p.id}" ${p.id === chosenId ? 'selected' : ''}>${escapeHTML(p.name)} (${formatVND(pEntry.groupBalance)})</option>`;
        }
        const opts = [
          `<option value="${p.id}" ${p.id === chosenId ? 'selected' : ''}>${escapeHTML(p.name)} — chưa phân bổ (${formatVND(pEntry.unallocatedBalance)})</option>`,
          ...pEntry.children.map(
            (cEntry) =>
              `<option value="${cEntry.fund.id}" ${cEntry.fund.id === chosenId ? 'selected' : ''}>↳ ${escapeHTML(cEntry.fund.name)} (${formatVND(cEntry.currentBalance)})</option>`
          )
        ];
        return `<optgroup label="${escapeHTML(p.name)}">${opts.join('')}</optgroup>`;
      })
      .join('');
  };

  const renderInlineParentOptions = () => {
    const parents = state.funds.filter((f) => !f.parentId);
    return `
      <option value="">Tạo quỹ lớn mới</option>
      ${parents.map((p) => `<option value="${p.id}">Quỹ nhỏ thuộc "${escapeHTML(p.name)}"</option>`).join('')}
    `;
  };

  const typeTabsHTML =
    isEdit && tx.type === 'adjustment'
      ? `<div class="badge badge-warning">Đang sửa giao dịch điều chỉnh số dư</div>`
      : `
        <div class="segmented" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);" id="tx-type-tabs">
          <button type="button" class="seg-btn ${activeType === 'expense' ? 'active-expense' : ''}" data-tx-type="expense">Chi tiêu</button>
          <button type="button" class="seg-btn ${activeType === 'income' ? 'active-income' : ''}" data-tx-type="income">Thu nhập</button>
          <button type="button" class="seg-btn ${activeType === 'transfer' ? 'active-transfer' : ''}" data-tx-type="transfer">Chuyển quỹ</button>
        </div>
      `;

  const hasExtraNote = Boolean(tx?.note || tx?.reason);

  const bodyHTML = `
    <form id="quick-tx-form" class="form-grid" novalidate>
      ${typeTabsHTML}

      <div class="field">
        <label class="field-label" for="tx-amount">Số tiền (VNĐ) *</label>
        <div class="amount-input-wrap">
          <input
            id="tx-amount"
            class="input amount-input tabular-nums"
            inputmode="numeric"
            placeholder="0"
            value="${tx ? formatInputDigits(tx.amount) : ''}"
            required
          />
          <span class="amount-suffix">₫</span>
        </div>
        <div class="quick-chips" id="tx-quick-amounts">
          <button type="button" class="chip" data-add="10000">+10k</button>
          <button type="button" class="chip" data-add="50000">+50k</button>
          <button type="button" class="chip" data-add="100000">+100k</button>
          <button type="button" class="chip" data-add="500000">+500k</button>
          <button type="button" class="chip" data-clear="1">Xóa</button>
        </div>
      </div>

      <!-- Hierarchical Fund Picker -->
      <div id="tx-standard-section" class="form-grid ${activeType === 'transfer' ? 'hidden' : ''}">
        <div class="field">
          <span class="field-label">Chọn quỹ *</span>
          <div id="tx-fund-picker">${renderFundPickerHTML()}</div>
        </div>

        <div id="tx-inline-new-fund" class="inline-fund-box ${showInlineCreate ? '' : 'hidden'}" style="flex-wrap:wrap;">
          <select id="tx-new-fund-parent" class="select" style="width:auto;min-width:155px;padding:7px 10px;font-size:13px;">
            ${renderInlineParentOptions()}
          </select>
          <input
            id="tx-new-fund-name"
            class="input"
            placeholder="Tên quỹ mới..."
            style="flex:1;min-width:150px;"
          />
          <button type="button" class="btn btn-primary btn-sm" id="tx-create-fund-btn">Tạo</button>
        </div>
      </div>

      <!-- Transfer Section -->
      <div id="tx-transfer-section" class="form-grid ${activeType === 'transfer' ? '' : 'hidden'}">
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="tx-from-fund">Từ quỹ *</label>
            <select id="tx-from-fund" class="select">${renderFundSelectOptions(selectedFromFundId)}</select>
          </div>
          <div class="field">
            <label class="field-label" for="tx-to-fund">Đến quỹ *</label>
            <select id="tx-to-fund" class="select">${renderFundSelectOptions(selectedToFundId)}</select>
          </div>
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="tx-title">Nội dung <span class="text-muted">(tùy chọn)</span></label>
          <input id="tx-title" class="input" placeholder="Mặc định lấy tên quỹ" value="${escapeHTML(tx?.title || '')}" />
        </div>
        <div class="field">
          <label class="field-label" for="tx-date">Ngày *</label>
          <input id="tx-date" type="date" class="input" value="${escapeHTML(tx?.date || defaultDate)}" required />
        </div>
      </div>

      <details class="more-fields" ${hasExtraNote ? 'open' : ''}>
        <summary>Thêm giờ hoặc ghi chú</summary>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="tx-time">Giờ</label>
            <input id="tx-time" type="time" class="input" value="${escapeHTML(tx?.time ?? (isEdit ? '' : toTimeStr()))}" />
          </div>
          <div class="field">
            <label class="field-label" for="tx-note">Ghi chú</label>
            <input id="tx-note" class="input" placeholder="Ghi chú thêm..." value="${escapeHTML(tx?.note || tx?.reason || '')}" />
          </div>
        </div>
      </details>

      <div id="tx-dup-warning" class="insight-item warning hidden" style="margin:0;"></div>
      <div id="tx-form-error" class="form-error hidden"></div>
    </form>
  `;

  openModal({
    title: isEdit ? 'Sửa giao dịch' : 'Ghi giao dịch',
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="tx-cancel-btn">Hủy</button>
      <button type="submit" form="quick-tx-form" class="btn btn-primary" id="tx-submit-btn">
        ${isEdit ? 'Lưu thay đổi' : 'Lưu'}
      </button>
    `,
    onMount: (root) => {
      const form = root.querySelector('#quick-tx-form');
      const amountInput = root.querySelector('#tx-amount');
      const fundPicker = root.querySelector('#tx-fund-picker');
      const inlineBox = root.querySelector('#tx-inline-new-fund');
      const inlineNameInput = root.querySelector('#tx-new-fund-name');
      const inlineParentSelect = root.querySelector('#tx-new-fund-parent');
      const stdSection = root.querySelector('#tx-standard-section');
      const transferSection = root.querySelector('#tx-transfer-section');
      const fromSelect = root.querySelector('#tx-from-fund');
      const toSelect = root.querySelector('#tx-to-fund');
      const errEl = root.querySelector('#tx-form-error');
      const dupEl = root.querySelector('#tx-dup-warning');

      setTimeout(() => {
        if (state.funds.length === 0) {
          inlineNameInput?.focus();
        } else {
          amountInput?.focus();
        }
      }, 60);

      const resetDup = () => {
        duplicateAcknowledged = false;
        dupEl.classList.add('hidden');
      };

      const refreshFundControls = () => {
        fundPicker.innerHTML = renderFundPickerHTML();
        if (inlineParentSelect) inlineParentSelect.innerHTML = renderInlineParentOptions();
        if (fromSelect) fromSelect.innerHTML = renderFundSelectOptions(selectedFromFundId);
        if (toSelect) toSelect.innerHTML = renderFundSelectOptions(selectedToFundId);
      };

      amountInput?.addEventListener('input', (e) => {
        e.target.value = formatInputDigits(e.target.value);
        resetDup();
      });

      root.querySelector('#tx-quick-amounts')?.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        const cur = parseVND(amountInput.value, activeType === 'adjustment');
        if (chip.dataset.clear) {
          amountInput.value = '';
        } else if (chip.dataset.add) {
          amountInput.value = formatInputDigits(cur + Number(chip.dataset.add));
        }
        resetDup();
        amountInput.focus();
      });

      root.querySelector('#tx-type-tabs')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tx-type]');
        if (!btn) return;
        activeType = btn.dataset.txType;
        root.querySelectorAll('#tx-type-tabs .seg-btn').forEach((b) => {
          b.classList.remove('active-expense', 'active-income', 'active-transfer');
          if (b.dataset.txType === activeType) {
            b.classList.add(`active-${activeType}`);
          }
        });

        const isTransfer = activeType === 'transfer';
        stdSection.classList.toggle('hidden', isTransfer);
        transferSection.classList.toggle('hidden', !isTransfer);
        resetDup();
      });

      fundPicker?.addEventListener('click', (e) => {
        if (e.target.closest('#tx-toggle-new-fund')) {
          showInlineCreate = !showInlineCreate;
          inlineBox.classList.toggle('hidden', !showInlineCreate);
          if (showInlineCreate) inlineNameInput?.focus();
          return;
        }
        const item = e.target.closest('[data-fund-pick]');
        if (!item) return;
        selectedFundId = item.dataset.fundPick;
        fundPicker.querySelectorAll('[data-fund-pick]').forEach((el) =>
          el.classList.toggle('selected', el.dataset.fundPick === selectedFundId)
        );
        resetDup();
      });

      const handleInlineCreateFund = async () => {
        errEl.classList.add('hidden');
        const name = inlineNameInput.value.trim();
        if (!name) {
          errEl.textContent = 'Vui lòng nhập tên quỹ mới.';
          errEl.classList.remove('hidden');
          inlineNameInput.focus();
          return;
        }
        try {
          const parentId = inlineParentSelect?.value || null;
          const created = await saveFund({ name, parentId, initialBalance: 0 });
          selectedFundId = created.id;
          if (!selectedFromFundId) selectedFromFundId = created.id;
          else if (!selectedToFundId || selectedToFundId === selectedFromFundId) selectedToFundId = created.id;
          inlineNameInput.value = '';
          showInlineCreate = false;
          inlineBox.classList.add('hidden');
          refreshFundControls();
          showToast(`Đã tạo quỹ "${created.name}".`, 'success');
          amountInput?.focus();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      };

      root.querySelector('#tx-create-fund-btn')?.addEventListener('click', handleInlineCreateFund);
      inlineNameInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleInlineCreateFund();
        }
      });

      root.querySelector('#tx-cancel-btn')?.addEventListener('click', closeModal);

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');

        try {
          if (activeType !== 'transfer' && state.funds.length === 0) {
            throw new Error('Hãy đặt tên và tạo ít nhất 1 quỹ ở trên trước khi lưu.');
          }
          if (activeType === 'transfer' && state.funds.length < 2) {
            throw new Error('Bạn cần có ít nhất 2 quỹ để chuyển tiền giữa các quỹ.');
          }

          const payload = {
            id: tx?.id,
            type: activeType,
            amount: parseVND(amountInput.value, activeType === 'adjustment'),
            date: root.querySelector('#tx-date').value,
            time: root.querySelector('#tx-time')?.value || '',
            title: root.querySelector('#tx-title').value,
            note: root.querySelector('#tx-note')?.value || '',
            fundId: activeType === 'transfer' ? null : selectedFundId,
            fromFundId: fromSelect?.value,
            toFundId: toSelect?.value
          };

          if (!isEdit && !duplicateAcknowledged) {
            const dups = findPotentialDuplicates(payload);
            if (dups.length > 0) {
              duplicateAcknowledged = true;
              dupEl.innerHTML = `<strong>Trùng giao dịch:</strong> Đã có giao dịch cùng ngày, số tiền (${formatVND(payload.amount)}) và cùng quỹ. Nhấn <strong>Lưu</strong> lần nữa nếu muốn ghi thêm.`;
              dupEl.classList.remove('hidden');
              return;
            }
          }

          const saved = await saveTransaction(payload);
          closeModal();
          showToast(
            isEdit
              ? 'Đã cập nhật giao dịch.'
              : activeType === 'transfer'
              ? 'Đã chuyển tiền giữa các quỹ.'
              : 'Đã lưu giao dịch.',
            'success'
          );
          if (typeof onDone === 'function') onDone(saved);
        } catch (err) {
          errEl.textContent = err.message || 'Không thể lưu giao dịch.';
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}
