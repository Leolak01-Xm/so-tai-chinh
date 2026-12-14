import { FUND_TYPES, FUND_PRESETS, COLOR_PALETTE } from '../constants.js';
import { state, saveFund, saveTransaction } from '../store.js';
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

const FUND_ICON_CHOICES = ['wallet', 'bank', 'piggy', 'home', 'utensils', 'car', 'bag', 'shield', 'coins', 'briefcase', 'heart', 'sparkles'];

export function openFundModal(existingFund = null) {
  const isEdit = Boolean(existingFund);
  let selectedColor = existingFund?.color || '#0d9488';
  let selectedIcon = existingFund?.icon || 'wallet';

  const presetChips = !isEdit
    ? `
      <div class="field">
        <span class="field-label">Gợi ý tạo nhanh</span>
        <div class="quick-chips" id="fund-presets">
          ${FUND_PRESETS.map(
            (p, idx) => `<button type="button" class="chip" data-preset="${idx}">${escapeHTML(p.name)}</button>`
          ).join('')}
        </div>
      </div>
    `
    : '';

  const bodyHTML = `
    <form id="fund-form" class="form-grid" novalidate>
      ${presetChips}

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="fund-name">Tên quỹ *</label>
          <input id="fund-name" class="input" required placeholder="VD: Quỹ lương, Quỹ tiết kiệm..." value="${escapeHTML(existingFund?.name || '')}" />
        </div>
        <div class="field">
          <label class="field-label" for="fund-type">Phân loại quỹ</label>
          <select id="fund-type" class="select">
            ${FUND_TYPES.map(
              (t) => `<option value="${t.value}" ${(existingFund?.fundType || 'cash') === t.value ? 'selected' : ''}>${escapeHTML(t.label)}</option>`
            ).join('')}
          </select>
        </div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="fund-initial">Số tiền ban đầu (VNĐ)</label>
          <div class="amount-input-wrap">
            <input id="fund-initial" class="input tabular-nums" inputmode="numeric" placeholder="0" value="${formatInputDigits(existingFund?.initialBalance ?? 0)}" />
            <span class="amount-suffix" style="font-size:14px;">₫</span>
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="fund-start-date">Ngày bắt đầu quản lý</label>
          <input id="fund-start-date" type="date" class="input" value="${escapeHTML(existingFund?.startDate || toDateStr())}" />
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="fund-purpose">Mục đích sử dụng</label>
        <input id="fund-purpose" class="input" placeholder="VD: Chi tiêu hằng ngày, tích lũy mua nhà..." value="${escapeHTML(existingFund?.purpose || '')}" />
      </div>

      <div class="field">
        <label class="field-label" for="fund-note">Ghi chú</label>
        <textarea id="fund-note" class="textarea" rows="2" placeholder="Ghi chú thêm (không bắt buộc)">${escapeHTML(existingFund?.note || '')}</textarea>
      </div>

      <div class="field">
        <span class="field-label">Màu nhận diện</span>
        <div class="swatch-row" id="fund-colors">
          ${COLOR_PALETTE.map(
            (c) => `<button type="button" class="color-swatch ${c === selectedColor ? 'selected' : ''}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`
          ).join('')}
        </div>
      </div>

      <div class="field">
        <span class="field-label">Biểu tượng</span>
        <div class="swatch-row" id="fund-icons">
          ${FUND_ICON_CHOICES.map(
            (ic) => `<button type="button" class="icon-swatch ${ic === selectedIcon ? 'selected' : ''}" data-icon-choice="${ic}">${icon(ic, 16)}</button>`
          ).join('')}
        </div>
      </div>

      <div id="fund-form-error" class="form-error hidden"></div>
    </form>
  `;

  openModal({
    title: isEdit ? `Chỉnh sửa: ${existingFund.name}` : 'Tạo quỹ tài chính mới',
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="fund-cancel-btn">Hủy</button>
      <button type="submit" form="fund-form" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : 'Tạo quỹ'}</button>
    `,
    onMount: (root) => {
      const form = root.querySelector('#fund-form');
      const initInput = root.querySelector('#fund-initial');
      const errEl = root.querySelector('#fund-form-error');

      initInput?.addEventListener('input', (e) => {
        e.target.value = formatInputDigits(e.target.value);
      });

      root.querySelector('#fund-cancel-btn')?.addEventListener('click', closeModal);

      root.querySelector('#fund-colors')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-color]');
        if (!btn) return;
        selectedColor = btn.dataset.color;
        root.querySelectorAll('#fund-colors .color-swatch').forEach((b) => b.classList.toggle('selected', b === btn));
      });

      root.querySelector('#fund-icons')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-icon-choice]');
        if (!btn) return;
        selectedIcon = btn.dataset.iconChoice;
        root.querySelectorAll('#fund-icons .icon-swatch').forEach((b) => b.classList.toggle('selected', b === btn));
      });

      root.querySelector('#fund-presets')?.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-preset]');
        if (!btn) return;
        const p = FUND_PRESETS[Number(btn.dataset.preset)];
        if (!p) return;
        root.querySelector('#fund-name').value = p.name;
        root.querySelector('#fund-type').value = p.fundType;
        root.querySelector('#fund-purpose').value = p.purpose;
        selectedColor = p.color;
        selectedIcon = p.icon;
        root.querySelectorAll('#fund-colors .color-swatch').forEach((b) =>
          b.classList.toggle('selected', b.dataset.color === selectedColor)
        );
        root.querySelectorAll('#fund-icons .icon-swatch').forEach((b) =>
          b.classList.toggle('selected', b.dataset.iconChoice === selectedIcon)
        );
      });

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');
        try {
          await saveFund({
            id: existingFund?.id,
            name: root.querySelector('#fund-name').value,
            fundType: root.querySelector('#fund-type').value,
            initialBalance: parseVND(initInput.value, true),
            startDate: root.querySelector('#fund-start-date').value,
            purpose: root.querySelector('#fund-purpose').value,
            note: root.querySelector('#fund-note').value,
            color: selectedColor,
            icon: selectedIcon
          });
          closeModal();
          showToast(isEdit ? 'Đã cập nhật thông tin quỹ.' : 'Đã tạo quỹ tài chính mới.', 'success');
        } catch (err) {
          errEl.textContent = err.message || 'Không thể lưu quỹ.';
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}

/**
 * Dedicated Adjust Balance modal — creates an explicit 'adjustment' transaction
 * (never miscounted as income or expense!).
 */
export function openAdjustBalanceModal(fundId) {
  const fundState = computeFundBalances(state.funds, state.transactions);
  const info = fundState.byFundId.get(fundId);
  if (!info) return;

  const currentBal = info.currentBalance;

  const bodyHTML = `
    <form id="adjust-form" class="form-grid" novalidate>
      <div class="insight-item info" style="margin:0;">
        <strong>${escapeHTML(info.fund.name)}</strong><br/>
        Số dư hệ thống hiện tại: <strong class="tabular-nums">${formatVND(currentBal)}</strong><br/>
        <span class="text-muted" style="font-size:12px;">Thao tác điều chỉnh số dư được ghi nhận riêng biệt, không tính vào Thu nhập hay Chi tiêu.</span>
      </div>

      <div class="field">
        <label class="field-label" for="adjust-target">Số dư thực tế mong muốn (VNĐ) *</label>
        <div class="amount-input-wrap">
          <input id="adjust-target" class="input amount-input tabular-nums" inputmode="numeric" value="${formatInputDigits(currentBal)}" required />
          <span class="amount-suffix">₫</span>
        </div>
        <div id="adjust-diff-preview" class="kpi-meta tabular-nums">Chênh lệch điều chỉnh: 0 ₫</div>
      </div>

      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="adjust-date">Ngày điều chỉnh</label>
          <input id="adjust-date" type="date" class="input" value="${toDateStr()}" required />
        </div>
        <div class="field">
          <label class="field-label" for="adjust-reason">Lý do điều chỉnh</label>
          <input id="adjust-reason" class="input" placeholder="VD: Kiểm kê tiền mặt thực tế" value="Đối soát số dư thực tế" />
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="adjust-note">Ghi chú bổ sung</label>
        <input id="adjust-note" class="input" placeholder="Không bắt buộc" />
      </div>

      <div id="adjust-error" class="form-error hidden"></div>
    </form>
  `;

  openModal({
    title: 'Điều chỉnh số dư quỹ',
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="adjust-cancel-btn">Hủy</button>
      <button type="submit" form="adjust-form" class="btn btn-primary">Xác nhận điều chỉnh</button>
    `,
    onMount: (root) => {
      const targetInput = root.querySelector('#adjust-target');
      const preview = root.querySelector('#adjust-diff-preview');
      const errEl = root.querySelector('#adjust-error');

      const updatePreview = () => {
        const target = parseVND(targetInput.value, true);
        const diff = target - currentBal;
        preview.textContent = `Chênh lệch điều chỉnh: ${formatVND(diff, { signed: true })}`;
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
            throw new Error('Số dư thực tế trùng với số dư hiện tại, không cần điều chỉnh.');
          }
          await saveTransaction({
            type: 'adjustment',
            fundId,
            amount: delta,
            date: root.querySelector('#adjust-date').value,
            time: toTimeStr(),
            title: `Điều chỉnh số dư ${info.fund.name}`,
            reason: root.querySelector('#adjust-reason').value,
            note: root.querySelector('#adjust-note').value
          });
          closeModal();
          showToast(`Đã điều chỉnh số dư ${info.fund.name} (${formatVND(delta, { signed: true })}).`, 'success');
        } catch (err) {
          errEl.textContent = err.message || 'Không thể điều chỉnh số dư.';
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}
