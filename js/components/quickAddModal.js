import { state, saveTransaction, findPotentialDuplicates } from '../store.js';
import { computeFundBalances } from '../financeEngine.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatInputDigits,
  formatVND,
  parseVND,
  toDateStr,
  toTimeStr
} from '../utils.js';
import { openModal, closeModal } from './modal.js';
import { showToast } from './toast.js';

/**
 * Fast Transaction Entry / Edit Modal (Thu / Chi / Chuyển quỹ / Điều chỉnh).
 * Optional fields (time, title, reason, note) allow 3-tap quick entry on mobile.
 */
export function openQuickAddModal({
  tx = null,
  defaultType = 'expense',
  defaultDate = toDateStr(),
  defaultFundId = null,
  onDone = null
} = {}) {
  const isEdit = Boolean(tx);

  if (state.funds.length === 0) {
    showToast('Bạn cần tạo ít nhất một quỹ tài chính trước khi ghi giao dịch.', 'warning');
    return;
  }

  let activeType = tx ? tx.type : defaultType;
  let selectedFundId = tx?.fundId || defaultFundId || state.funds[0]?.id || '';
  let selectedFromFundId = tx?.fromFundId || defaultFundId || state.funds[0]?.id || '';
  let selectedToFundId =
    tx?.toFundId ||
    state.funds.find((f) => f.id !== selectedFromFundId)?.id ||
    state.funds[0]?.id ||
    '';

  const getCategoriesForType = (type) =>
    state.categories.filter((c) => c.type === type);

  let selectedCategoryId =
    tx?.categoryId ||
    getCategoriesForType(activeType === 'income' ? 'income' : 'expense')[0]?.id ||
    '';

  let duplicateAcknowledged = false;

  const fundBalances = computeFundBalances(state.funds, state.transactions).byFundId;

  const renderCategoryPicker = () => {
    const cats = getCategoriesForType(activeType === 'income' ? 'income' : 'expense');
    if (!cats.some((c) => c.id === selectedCategoryId)) {
      selectedCategoryId = cats[0]?.id || '';
    }
    return cats
      .map(
        (c) => `
          <button type="button" class="picker-item ${c.id === selectedCategoryId ? 'selected' : ''}" data-cat-id="${c.id}">
            <span class="cat-dot" style="background:${c.color}">${icon(c.icon, 13)}</span>
            <span>${escapeHTML(c.name)}</span>
          </button>
        `
      )
      .join('');
  };

  const renderFundOptions = (chosenId) =>
    state.funds
      .map((f) => {
        const bal = fundBalances.get(f.id)?.currentBalance ?? 0;
        return `<option value="${f.id}" ${f.id === chosenId ? 'selected' : ''}>${escapeHTML(f.name)} (${formatVND(bal)})</option>`;
      })
      .join('');

  const typeTabsHTML =
    isEdit && tx.type === 'adjustment'
      ? `<div class="badge badge-warning">Đang chỉnh sửa giao dịch Điều chỉnh số dư</div>`
      : `
        <div class="segmented" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);" id="tx-type-tabs">
          <button type="button" class="seg-btn ${activeType === 'expense' ? 'active-expense' : ''}" data-tx-type="expense">Chi tiêu</button>
          <button type="button" class="seg-btn ${activeType === 'income' ? 'active-income' : ''}" data-tx-type="income">Thu nhập</button>
          <button type="button" class="seg-btn ${activeType === 'transfer' ? 'active-transfer' : ''}" data-tx-type="transfer">Chuyển quỹ</button>
        </div>
      `;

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
          <button type="button" class="chip" data-mul="1000">×1.000</button>
          <button type="button" class="chip" data-clear="1">Xóa</button>
        </div>
      </div>

      <!-- Income / Expense Fund & Category -->
      <div id="tx-standard-section" class="form-grid ${activeType === 'transfer' ? 'hidden' : ''}">
        <div class="field">
          <label class="field-label" for="tx-fund">Quỹ liên quan *</label>
          <select id="tx-fund" class="select">${renderFundOptions(selectedFundId)}</select>
        </div>

        <div class="field ${activeType === 'adjustment' ? 'hidden' : ''}" id="tx-category-field">
          <span class="field-label">Danh mục giao dịch *</span>
          <div class="picker-grid" id="tx-cat-picker">${renderCategoryPicker()}</div>
        </div>
      </div>

      <!-- Transfer Section -->
      <div id="tx-transfer-section" class="form-grid ${activeType === 'transfer' ? '' : 'hidden'}">
        <div class="insight-item info" style="margin:0;font-size:12.5px;">
          Chuyển tiền giữa các quỹ sẽ tự động trừ quỹ nguồn và cộng quỹ nhận. Không tính vào Thu nhập hay Chi tiêu và không làm thay đổi tổng tài sản.
        </div>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="tx-from-fund">Từ quỹ nguồn *</label>
            <select id="tx-from-fund" class="select">${renderFundOptions(selectedFromFundId)}</select>
          </div>
          <div class="field">
            <label class="field-label" for="tx-to-fund">Đến quỹ nhận *</label>
            <select id="tx-to-fund" class="select">${renderFundOptions(selectedToFundId)}</select>
          </div>
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="tx-date">Ngày giao dịch *</label>
          <input id="tx-date" type="date" class="input" value="${escapeHTML(tx?.date || defaultDate)}" required />
        </div>
        <div class="field">
          <label class="field-label" for="tx-time">Giờ (không bắt buộc)</label>
          <input id="tx-time" type="time" class="input" value="${escapeHTML(tx?.time ?? (isEdit ? '' : toTimeStr()))}" />
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="tx-title">Nội dung giao dịch <span class="text-muted">(bỏ trống sẽ lấy tên danh mục)</span></label>
        <input id="tx-title" class="input" placeholder="VD: Ăn sáng, Đổ xăng, Nhận lương tháng 12..." value="${escapeHTML(tx?.title || '')}" />
      </div>

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="tx-reason" id="tx-reason-label">${activeType === 'income' ? 'Nguồn thu (không bắt buộc)' : 'Lý do chi tiêu (không bắt buộc)'}</label>
          <input id="tx-reason" class="input" placeholder="VD: Công việc, gia đình..." value="${escapeHTML(tx?.reason || '')}" />
        </div>
        <div class="field">
          <label class="field-label" for="tx-note">Ghi chú bổ sung</label>
          <input id="tx-note" class="input" placeholder="Ghi chú thêm..." value="${escapeHTML(tx?.note || '')}" />
        </div>
      </div>

      <div id="tx-dup-warning" class="insight-item warning hidden" style="margin:0;"></div>
      <div id="tx-form-error" class="form-error hidden"></div>
    </form>
  `;

  openModal({
    title: isEdit ? 'Chỉnh sửa giao dịch' : 'Ghi giao dịch mới',
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="tx-cancel-btn">Hủy</button>
      <button type="submit" form="quick-tx-form" class="btn btn-primary" id="tx-submit-btn">
        ${isEdit ? 'Lưu thay đổi' : 'Lưu giao dịch'}
      </button>
    `,
    onMount: (root) => {
      const form = root.querySelector('#quick-tx-form');
      const amountInput = root.querySelector('#tx-amount');
      const catPicker = root.querySelector('#tx-cat-picker');
      const stdSection = root.querySelector('#tx-standard-section');
      const transferSection = root.querySelector('#tx-transfer-section');
      const reasonLabel = root.querySelector('#tx-reason-label');
      const errEl = root.querySelector('#tx-form-error');
      const dupEl = root.querySelector('#tx-dup-warning');

      setTimeout(() => amountInput?.focus(), 60);

      const resetDup = () => {
        duplicateAcknowledged = false;
        dupEl.classList.add('hidden');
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
        } else if (chip.dataset.mul) {
          const next = (cur || 1) * Number(chip.dataset.mul);
          amountInput.value = formatInputDigits(next);
        } else if (chip.dataset.add) {
          const next = cur + Number(chip.dataset.add);
          amountInput.value = formatInputDigits(next);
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
        if (!isTransfer) {
          catPicker.innerHTML = renderCategoryPicker();
        }
        if (reasonLabel) {
          reasonLabel.textContent =
            activeType === 'income'
              ? 'Nguồn thu (không bắt buộc)'
              : activeType === 'transfer'
              ? 'Mục đích chuyển quỹ (không bắt buộc)'
              : 'Lý do chi tiêu (không bắt buộc)';
        }
        resetDup();
      });

      catPicker?.addEventListener('click', (e) => {
        const item = e.target.closest('[data-cat-id]');
        if (!item) return;
        selectedCategoryId = item.dataset.catId;
        catPicker.querySelectorAll('.picker-item').forEach((el) =>
          el.classList.toggle('selected', el.dataset.catId === selectedCategoryId)
        );
        resetDup();
      });

      root.querySelector('#tx-cancel-btn')?.addEventListener('click', closeModal);

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');

        try {
          const payload = {
            id: tx?.id,
            type: activeType,
            amount: parseVND(amountInput.value, activeType === 'adjustment'),
            date: root.querySelector('#tx-date').value,
            time: root.querySelector('#tx-time').value,
            title: root.querySelector('#tx-title').value,
            reason: root.querySelector('#tx-reason').value,
            note: root.querySelector('#tx-note').value,
            fundId: root.querySelector('#tx-fund')?.value || selectedFundId,
            fromFundId: root.querySelector('#tx-from-fund')?.value,
            toFundId: root.querySelector('#tx-to-fund')?.value,
            categoryId: activeType === 'income' || activeType === 'expense' ? selectedCategoryId : null
          };

          if (activeType === 'transfer' && state.funds.length < 2) {
            throw new Error('Bạn cần có ít nhất 2 quỹ để thực hiện chuyển tiền giữa các quỹ.');
          }

          // Duplicate guard on new transactions
          if (!isEdit && !duplicateAcknowledged) {
            const dups = findPotentialDuplicates(payload);
            if (dups.length > 0) {
              duplicateAcknowledged = true;
              dupEl.innerHTML = `<strong>Phát hiện giao dịch trùng lặp!</strong> Đã có ${dups.length} giao dịch cùng ngày, cùng số tiền (${formatVND(payload.amount)}) và cùng quỹ. Nhấn <strong>Lưu giao dịch</strong> lần nữa nếu bạn chắc chắn đây là giao dịch mới.`;
              dupEl.classList.remove('hidden');
              return;
            }
          }

          const saved = await saveTransaction(payload);
          closeModal();
          showToast(
            isEdit
              ? 'Đã cập nhật giao dịch và tính lại số dư.'
              : activeType === 'transfer'
              ? 'Đã chuyển tiền giữa các quỹ.'
              : 'Đã ghi nhận giao dịch mới.',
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
