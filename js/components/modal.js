import { icon } from '../icons.js';
import { escapeHTML } from '../utils.js';

let activeCleanup = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  root.classList.add('hidden');
  root.innerHTML = '';
}

export function openModal({ title, bodyHTML, footerHTML = '', size = 'md', onMount = null }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  root.innerHTML = `
    <div class="modal-panel ${size === 'lg' ? 'modal-panel-lg' : ''}" role="document">
      <div class="modal-header">
        <h2 class="modal-title">${escapeHTML(title)}</h2>
        <button type="button" class="icon-btn" id="modal-close-btn" aria-label="Đóng">${icon('close', 18)}</button>
      </div>
      <div class="modal-body" id="modal-body">${bodyHTML}</div>
      ${footerHTML ? `<div class="modal-footer" id="modal-footer">${footerHTML}</div>` : ''}
    </div>
  `;
  root.classList.remove('hidden');

  const closeBtn = root.querySelector('#modal-close-btn');
  const onBackdropClick = (e) => {
    if (e.target === root) closeModal();
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') closeModal();
  };

  closeBtn?.addEventListener('click', closeModal);
  root.addEventListener('click', onBackdropClick);
  document.addEventListener('keydown', onKeyDown);

  const customCleanup = onMount ? onMount(root) : null;

  activeCleanup = () => {
    root.removeEventListener('click', onBackdropClick);
    document.removeEventListener('keydown', onKeyDown);
    if (typeof customCleanup === 'function') customCleanup();
  };
}

export function confirmDialog({
  title = 'Xác nhận',
  message = 'Bạn có chắc chắn muốn thực hiện thao tác này?',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  danger = false
}) {
  return new Promise((resolve) => {
    let resolved = false;
    const finish = (val) => {
      if (resolved) return;
      resolved = true;
      closeModal();
      resolve(val);
    };

    openModal({
      title,
      bodyHTML: `<p style="margin:0;line-height:1.6;">${escapeHTML(message)}</p>`,
      footerHTML: `
        <button type="button" class="btn btn-outline" id="confirm-cancel-btn">${escapeHTML(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${escapeHTML(confirmText)}</button>
      `,
      onMount: (root) => {
        root.querySelector('#confirm-cancel-btn')?.addEventListener('click', () => finish(false));
        root.querySelector('#confirm-ok-btn')?.addEventListener('click', () => finish(true));
        return () => {
          if (!resolved) {
            resolved = true;
            resolve(false);
          }
        };
      }
    });
  });
}
