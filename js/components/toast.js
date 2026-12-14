import { icon } from '../icons.js';
import { escapeHTML } from '../utils.js';

export function showToast(message, type = 'info', duration = 3200) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const iconName =
    type === 'success' ? 'check' :
    type === 'error' ? 'alert' :
    type === 'warning' ? 'alert' : 'info';

  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `
    <span class="toast-icon">${icon(iconName, 17)}</span>
    <span>${escapeHTML(message)}</span>
  `;
  root.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, duration);
}
