import { COLOR_PALETTE } from '../constants.js';
import { state, saveFund, saveTransaction, pickNextFundColor } from '../store.js';
import { computeFundBalances } from '../financeEngine.js';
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
 * Create or Edit a Quỹ lớn (parentId = null) OR a Quỹ nhỏ (parentId = parent.id).
 */
export function openFundModal(existingFund = null, { parentId = null, onCreated = null } = {}) {
  const isEdit = Boolean(existingFund);
  const resolvedParentId = existingFund ? (existingFund.parentId || null) : (parentId || null);
  const isSubFund = Boolean(resolvedParentId);

  const fundState = computeFundBalances(state.funds, state.transactions);
  const parentEntry = isSubFund ? fundState.byFundId.get(resolvedParentId) : null;
  const selfEntry = isEdit ? fundState.byFundId.get(existingFund.id) : null;

  // How much is available to allocate to THIS sub-fund without exceeding the parent pool
  const currentSelfAlloc = isEdit && isSubFund ? (existingFund.initialBalance || 0) : 0;
  const availableBeforeThis = parentEntry
    ? parentEntry.unallocatedBalance + currentSelfAlloc
    : 0;

  let selectedColor = existingFund?.color || pickNextFundColor();

  const parentBannerHTML =
    isSubFund && parentEntry
      ? `
        <div class="insight-item info" style="margin:0;" id="fund-alloc-banner">
          <div>Phân bổ từ quỹ lớn: <strong>${escapeHTML(parentEntry.fund.name)}</strong> (nguồn ${formatVND(parentEntry.directPool)})</div>
          <div id="fund-alloc-preview" class="kpi-meta tabular-nums" style="margin-top:3px;font-size:12.5px;"></div>
        </div>
      `
      : !isSubFund && isEdit && selfEntry && selfEntry.children.length > 0
      ? `
        <div class="insight-item info" style="margin:0;" id="parent-pool-banner">
          <div>Đã phân bổ cho ${selfEntry.children.length} quỹ nhỏ: <strong class="tabular-nums">${formatVND(selfEntry.allocatedTotal)}</strong></div>
          <div id="parent-pool-preview" class="kpi-meta tabular-nums" style="margin-top:3px;font-size:12.5px;"></div>
        </div>
      `
      : '';

  const remainingChipHTML =
    isSubFund && parentEntry && availableBeforeThis > 0
      ? `
        <div class="quick-chips">
          <button type="button" class="chip" id="fund-use-remaining" data-val="${availableBeforeThis}">
            Phân bổ hết phần còn lại (${formatVND(availableBeforeThis)})
          </button>
        </div>
      `
      : '';

  const bodyHTML = `
    <form id="fund-form" class="form-grid" novalidate>
      ${parentBannerHTML}

      <div class="field">
        <label class="field-label" for="fund-name">${isSubFund ? 'Tên quỹ nhỏ *' : 'Tên quỹ lớn *'}</label>
        <input
          id="fund-name"
          class="input"
          required
          placeholder="${isSubFund ? 'VD: Tiêu vặt, Gửi gia đình, Tiết kiệm...' : 'VD: Tiền lương, Tiền chạy Grab...'}"
          value="${escapeHTML(existingFund?.name || '')}"
        />
      </div>

      <div class="${isSubFund ? 'form-row-2' : 'field'}">
        <div class="field">
          <label class="field-label" for="fund-initial">${isSubFund ? 'Số tiền phân bổ (VNĐ)' : 'Số tiền ban đầu (VNĐ)'}</label>
          <div class="amount-input-wrap">
            <input
              id="fund-initial"
              class="input tabular-nums"
              inputmode="numeric"
              placeholder="0"
              value="${existingFund ? formatInputDigits(existingFund.initialBalance ?? 0) : ''}"
            />
            <span class="amount-suffix" style="font-size:14px;">₫</span>
          </div>
          ${remainingChipHTML}
        </div>

        ${
          isSubFund
            ? `
              <div class="field">
                <label class="field-label" for="fund-limit">Hạn mức chi / tháng <span class="text-muted">(tùy chọn)</span></label>
                <div class="amount-input-wrap">
                  <input
                    id="fund-limit"
                    class="input tabular-nums"
                    inputmode="numeric"
                    placeholder="Không giới hạn"
                    value="${existingFund?.monthlyLimit ? formatInputDigits(existingFund.monthlyLimit) : ''}"
                  />
                  <span class="amount-suffix" style="font-size:14px;">₫</span>
                </div>
              </div>
            `
            : ''
        }
      </div>

      <div class="field">
        <label class="field-label" for="fund-note">Ghi chú <span class="text-muted">(không bắt buộc)</span></label>
        <input
          id="fund-note"
          class="input"
          placeholder="${isSubFund ? 'Mục đích của quỹ nhỏ này...' : 'VD: Lương tháng 12, thu nhập làm thêm...'}"
          value="${escapeHTML(existingFund?.note || existingFund?.purpose || '')}"
        />
      </div>

      <div class="field">
        <span class="field-label">Màu nhận diện</span>
        <div class="swatch-row" id="fund-colors">
          ${COLOR_PALETTE.map(
            (c) => `<button type="button" class="color-swatch ${c === selectedColor ? 'selected' : ''}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`
          ).join('')}
        </div>
      </div>

      <div id="fund-form-error" class="form-error hidden"></div>
    </form>
  `;

  const modalTitle = isSubFund
    ? isEdit
      ? `Sửa quỹ nhỏ: ${existingFund.name}`
      : `Thêm quỹ nhỏ trong "${parentEntry?.fund.name || ''}"`
    : isEdit
    ? `Sửa quỹ lớn: ${existingFund.name}`
    : 'Tạo quỹ lớn mới';

  openModal({
    title: modalTitle,
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="fund-cancel-btn">Hủy</button>
      <button type="submit" form="fund-form" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : isSubFund ? 'Tạo quỹ nhỏ' : 'Tạo quỹ lớn'}</button>
    `,
    onMount: (root) => {
      const form = root.querySelector('#fund-form');
      const nameInput = root.querySelector('#fund-name');
      const initInput = root.querySelector('#fund-initial');
      const limitInput = root.querySelector('#fund-limit');
      const errEl = root.querySelector('#fund-form-error');
      const allocPreview = root.querySelector('#fund-alloc-preview');
      const allocBanner = root.querySelector('#fund-alloc-banner');
      const parentPoolPreview = root.querySelector('#parent-pool-preview');

      setTimeout(() => nameInput?.focus(), 50);

      const updateLivePreview = () => {
        const val = parseVND(initInput.value || 0, !isSubFund);
        if (isSubFund && parentEntry && allocPreview) {
          const remainingAfter = availableBeforeThis - val;
          if (remainingAfter < 0) {
            allocPreview.innerHTML = `<span class="text-expense font-bold">Vượt quá nguồn quỹ lớn ${formatVND(Math.abs(remainingAfter))}!</span>`;
            allocBanner?.classList.remove('info');
            allocBanner?.classList.add('warning');
          } else {
            allocPreview.innerHTML = `Còn chưa phân bổ sau khi lưu: <strong class="text-income">${formatVND(remainingAfter)}</strong>`;
            allocBanner?.classList.remove('warning');
            allocBanner?.classList.add('info');
          }
        }
        if (!isSubFund && isEdit && selfEntry && parentPoolPreview) {
          const delta = val - (existingFund.initialBalance || 0);
          const nextUnallocated = selfEntry.unallocatedBalance + delta;
          parentPoolPreview.innerHTML =
            nextUnallocated < 0
              ? `<span class="text-expense font-bold">Chưa phân bổ sau khi sửa: ${formatVND(nextUnallocated)} (vượt nguồn)</span>`
              : `Chưa phân bổ sau khi sửa: <strong class="text-income">${formatVND(nextUnallocated)}</strong>`;
        }
      };

      updateLivePreview();

      initInput?.addEventListener('input', (e) => {
        e.target.value = formatInputDigits(e.target.value);
        updateLivePreview();
      });

      limitInput?.addEventListener('input', (e) => {
        e.target.value = formatInputDigits(e.target.value);
      });

      root.querySelector('#fund-use-remaining')?.addEventListener('click', (e) => {
        initInput.value = formatInputDigits(e.currentTarget.dataset.val);
        updateLivePreview();
      });

      root.querySelector('#fund-cancel-btn')?.addEventListener('click', closeModal);

      root.querySelector('#fund-colors')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-color]');
        if (!btn) return;
        selectedColor = btn.dataset.color;
        root.querySelectorAll('#fund-colors .color-swatch').forEach((b) =>
          b.classList.toggle('selected', b === btn)
        );
      });

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');
        try {
          const saved = await saveFund({
            id: existingFund?.id,
            parentId: resolvedParentId,
            name: nameInput.value,
            initialBalance: parseVND(initInput.value || 0, !isSubFund),
            monthlyLimit: limitInput ? parseVND(limitInput.value || 0, false) : (existingFund?.monthlyLimit || 0),
            startDate: existingFund?.startDate || parentEntry?.fund.startDate || toDateStr(),
            note: root.querySelector('#fund-note').value,
            color: selectedColor
          });
          closeModal();
          showToast(
            isEdit
              ? `Đã cập nhật "${saved.name}".`
              : isSubFund
              ? `Đã tạo quỹ nhỏ "${saved.name}" (${formatVND(saved.initialBalance)}).`
              : `Đã tạo quỹ lớn "${saved.name}".`,
            'success'
          );
          if (typeof onCreated === 'function') onCreated(saved);
        } catch (err) {
          errEl.textContent = err.message || 'Không thể lưu quỹ.';
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}

/**
 * Dedicated Adjust Balance modal — creates an explicit 'adjustment' transaction.
 */
export function openAdjustBalanceModal(fundId) {
  const fundState = computeFundBalances(state.funds, state.transactions);
  const info = fundState.byFundId.get(fundId);
  if (!info) return;

  const isParentWithChildren = info.isParent && info.children.length > 0;
  const currentBal = info.isParent ? info.unallocatedBalance : info.currentBalance;
  const balLabel = isParentWithChildren ? 'Số dư chưa phân bổ hiện tại' : 'Số dư hiện tại';

  const bodyHTML = `
    <form id="adjust-form" class="form-grid" novalidate>
      <div class="insight-item info" style="margin:0;">
        <strong>${escapeHTML(info.fund.name)}</strong> — ${balLabel}: <strong class="tabular-nums">${formatVND(currentBal)}</strong>
      </div>

      <div class="field">
        <label class="field-label" for="adjust-target">Số dư thực tế (VNĐ) *</label>
        <div class="amount-input-wrap">
          <input id="adjust-target" class="input amount-input tabular-nums" inputmode="numeric" value="${formatInputDigits(currentBal)}" required />
          <span class="amount-suffix">₫</span>
        </div>
        <div id="adjust-diff-preview" class="kpi-meta tabular-nums">Chênh lệch: 0 ₫</div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="adjust-date">Ngày điều chỉnh</label>
          <input id="adjust-date" type="date" class="input" value="${toDateStr()}" required />
        </div>
        <div class="field">
          <label class="field-label" for="adjust-note">Ghi chú</label>
          <input id="adjust-note" class="input" placeholder="VD: Kiểm kê thực tế" />
        </div>
      </div>

      <div id="adjust-error" class="form-error hidden"></div>
    </form>
  `;

  openModal({
    title: 'Điều chỉnh số dư',
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="adjust-cancel-btn">Hủy</button>
      <button type="submit" form="adjust-form" class="btn btn-primary">Xác nhận</button>
    `,
    onMount: (root) => {
      const targetInput = root.querySelector('#adjust-target');
      const preview = root.querySelector('#adjust-diff-preview');
      const errEl = root.querySelector('#adjust-error');

      const updatePreview = () => {
        const target = parseVND(targetInput.value, true);
        const diff = target - currentBal;
        preview.textContent = `Chênh lệch: ${formatVND(diff, { signed: true })}`;
        preview.className = `kpi-meta tabular-nums ${diff > 0 ? 'text-income' : diff < 0 ? 'text-expense' : ''}`;
      };

      targetInput?.addEventListener('input', (e) => {
        e.target.value = formatInputDigits(e.target.value);
        updatePreview();
      });

      root.querySelector('#adjust-cancel-btn')?.addEventListener('click', closeModal);

      root.querySelector('#adjust-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');
        try {
          const target = parseVND(targetInput.value, true);
          const delta = target - currentBal;
          if (delta === 0) {
            throw new Error('Số dư thực tế trùng với số dư hiện tại.');
          }
          await saveTransaction({
            type: 'adjustment',
            fundId,
            amount: delta,
            date: root.querySelector('#adjust-date').value,
            time: toTimeStr(),
            title: `Điều chỉnh số dư ${info.fund.name}`,
            note: root.querySelector('#adjust-note').value
          });
          closeModal();
          showToast(`Đã điều chỉnh số dư "${info.fund.name}".`, 'success');
        } catch (err) {
          errEl.textContent = err.message || 'Không thể điều chỉnh số dư.';
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}
