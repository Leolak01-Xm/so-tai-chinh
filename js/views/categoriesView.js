import { COLOR_PALETTE, CATEGORY_ICON_CHOICES } from '../constants.js';
import { state, saveCategory, deleteCategory } from '../store.js';
import { icon } from '../icons.js';
import { escapeHTML } from '../utils.js';
import { openModal, closeModal, confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';

export function renderCategoriesView(root) {
  const expenseCats = state.categories.filter((c) => c.type === 'expense');
  const incomeCats = state.categories.filter((c) => c.type === 'income');

  const countByCat = new Map();
  for (const tx of state.transactions) {
    if (tx.categoryId) {
      countByCat.set(tx.categoryId, (countByCat.get(tx.categoryId) || 0) + 1);
    }
  }

  const renderGroup = (title, type, cats) => `
    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">${title} (${cats.length})</h3>
          <p class="card-subtitle">Tùy chỉnh tên, màu sắc, biểu tượng hoặc thêm danh mục mới</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-add-cat="${type}">
          ${icon('plus', 14)} Thêm danh mục
        </button>
      </div>
      <div class="grid grid-3" style="gap:10px;">
        ${cats
          .map((c) => {
            const count = countByCat.get(c.id) || 0;
            const isProtected = c.id === 'cat_exp_other' || c.id === 'cat_inc_other';
            return `
              <div class="tx-row" style="padding:10px 12px;">
                <div class="tx-left">
                  <div class="tx-icon" style="background:${c.color};width:34px;height:34px;">${icon(c.icon, 16)}</div>
                  <div class="tx-info">
                    <div class="tx-title">${escapeHTML(c.name)}</div>
                    <div class="tx-meta">${count} giao dịch</div>
                  </div>
                </div>
                <div class="row-wrap" style="gap:4px;">
                  <button type="button" class="icon-btn icon-btn-sm" data-edit-cat="${c.id}" title="Sửa">${icon('edit', 14)}</button>
                  ${
                    isProtected
                      ? ''
                      : `<button type="button" class="icon-btn icon-btn-sm icon-btn-danger" data-del-cat="${c.id}" title="Xóa">${icon('trash', 14)}</button>`
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;

  root.innerHTML = `
    <div class="section-stack">
      ${renderGroup('Danh mục chi tiêu', 'expense', expenseCats)}
      ${renderGroup('Danh mục thu nhập', 'income', incomeCats)}
    </div>
  `;

  root.addEventListener('click', async (e) => {
    const addBtn = e.target.closest('[data-add-cat]');
    if (addBtn) {
      openCategoryModal(null, addBtn.dataset.addCat);
      return;
    }
    const editBtn = e.target.closest('[data-edit-cat]');
    if (editBtn) {
      const cat = state.categories.find((c) => c.id === editBtn.dataset.editCat);
      if (cat) openCategoryModal(cat, cat.type);
      return;
    }
    const delBtn = e.target.closest('[data-del-cat]');
    if (delBtn) {
      const cat = state.categories.find((c) => c.id === delBtn.dataset.delCat);
      if (!cat) return;
      const count = countByCat.get(cat.id) || 0;
      const ok = await confirmDialog({
        title: `Xóa danh mục "${cat.name}"`,
        message:
          count > 0
            ? `Danh mục này đang gắn với ${count} giao dịch. Các giao dịch đó sẽ tự động chuyển về danh mục mặc định khác để không mất dữ liệu. Tiếp tục xóa?`
            : `Bạn có chắc muốn xóa danh mục "${cat.name}"?`,
        confirmText: 'Xóa danh mục',
        danger: true
      });
      if (ok) {
        try {
          await deleteCategory(cat.id);
          showToast(`Đã xóa danh mục "${cat.name}".`, 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      }
    }
  });
}

function openCategoryModal(existing = null, defaultType = 'expense') {
  const isEdit = Boolean(existing);
  let selectedColor = existing?.color || '#0d9488';
  let selectedIcon = existing?.icon || 'tag';

  const bodyHTML = `
    <form id="cat-form" class="form-grid" novalidate>
      <div class="form-row-2">
        <div class="field">
          <label class="field-label" for="cat-name">Tên danh mục *</label>
          <input id="cat-name" class="input" required placeholder="VD: Cà phê, Thể thao, Cổ tức..." value="${escapeHTML(existing?.name || '')}" />
        </div>
        <div class="field">
          <label class="field-label" for="cat-type">Loại danh mục</label>
          <select id="cat-type" class="select" ${isEdit ? 'disabled' : ''}>
            <option value="expense" ${(existing?.type || defaultType) === 'expense' ? 'selected' : ''}>Chi tiêu</option>
            <option value="income" ${(existing?.type || defaultType) === 'income' ? 'selected' : ''}>Thu nhập</option>
          </select>
        </div>
      </div>

      <div class="field">
        <span class="field-label">Màu sắc</span>
        <div class="swatch-row" id="cat-colors">
          ${COLOR_PALETTE.map(
            (c) => `<button type="button" class="color-swatch ${c === selectedColor ? 'selected' : ''}" data-color="${c}" style="background:${c}"></button>`
          ).join('')}
        </div>
      </div>

      <div class="field">
        <span class="field-label">Biểu tượng</span>
        <div class="swatch-row" id="cat-icons">
          ${CATEGORY_ICON_CHOICES.map(
            (ic) => `<button type="button" class="icon-swatch ${ic === selectedIcon ? 'selected' : ''}" data-ic="${ic}">${icon(ic, 16)}</button>`
          ).join('')}
        </div>
      </div>

      <div id="cat-error" class="form-error hidden"></div>
    </form>
  `;

  openModal({
    title: isEdit ? 'Chỉnh sửa danh mục' : 'Thêm danh mục mới',
    bodyHTML,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="cat-cancel">Hủy</button>
      <button type="submit" form="cat-form" class="btn btn-primary">${isEdit ? 'Lưu thay đổi' : 'Thêm danh mục'}</button>
    `,
    onMount: (root) => {
      root.querySelector('#cat-cancel')?.addEventListener('click', closeModal);
      root.querySelector('#cat-colors')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-color]');
        if (!b) return;
        selectedColor = b.dataset.color;
        root.querySelectorAll('#cat-colors .color-swatch').forEach((el) => el.classList.toggle('selected', el === b));
      });
      root.querySelector('#cat-icons')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ic]');
        if (!b) return;
        selectedIcon = b.dataset.ic;
        root.querySelectorAll('#cat-icons .icon-swatch').forEach((el) => el.classList.toggle('selected', el === b));
      });
      root.querySelector('#cat-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = root.querySelector('#cat-error');
        errEl.classList.add('hidden');
        try {
          await saveCategory({
            id: existing?.id,
            name: root.querySelector('#cat-name').value,
            type: existing ? existing.type : root.querySelector('#cat-type').value,
            color: selectedColor,
            icon: selectedIcon
          });
          closeModal();
          showToast(isEdit ? 'Đã cập nhật danh mục.' : 'Đã thêm danh mục mới.', 'success');
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}
