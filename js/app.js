/**
 * Main Application Bootstrapper, Router, Theme Manager, Lock Screen & PWA Registration.
 */

import { state, initStore, subscribe, setTheme } from './store.js';
import { computeFundBalances } from './financeEngine.js';
import { verifyPin } from './security.js';
import { icon } from './icons.js';
import { formatVND } from './utils.js';
import { destroyAllCharts } from './components/charts.js';
import { openQuickAddModal } from './components/quickAddModal.js';
import { renderDashboardView } from './views/dashboardView.js';
import { renderFundsView } from './views/fundsView.js';
import { renderCalendarView } from './views/calendarView.js';
import { renderTransactionsView } from './views/transactionsView.js';
import { renderBudgetsView } from './views/budgetsView.js';
import { renderReportsView } from './views/reportsView.js';
import { renderCategoriesView } from './views/categoriesView.js';
import { renderSettingsView } from './views/settingsView.js';

const ROUTES = {
  dashboard: { title: 'Tổng quan', subtitle: 'Bảng điều khiển tài chính cá nhân', render: renderDashboardView },
  funds: { title: 'Quỹ tài chính', subtitle: 'Quản lý các nguồn tiền và chuyển quỹ', render: renderFundsView },
  calendar: { title: 'Lịch thu – chi', subtitle: 'Ghi chép và theo dõi số dư từng ngày', render: renderCalendarView },
  transactions: { title: 'Lịch sử giao dịch', subtitle: 'Tìm kiếm, lọc, sửa và xóa giao dịch', render: renderTransactionsView },
  budgets: { title: 'Ngân sách', subtitle: 'Hạn mức chi tiêu và cảnh báo tự động', render: renderBudgetsView },
  reports: { title: 'Báo cáo & Phân tích', subtitle: 'So sánh đa kỳ và đánh giá thông minh', render: renderReportsView },
  categories: { title: 'Danh mục thu – chi', subtitle: 'Tùy chỉnh phân loại giao dịch', render: renderCategoriesView },
  settings: { title: 'Dữ liệu & Cài đặt', subtitle: 'Sao lưu, khôi phục, xuất Excel/PDF và bảo mật', render: renderSettingsView }
};

let deferredInstallPrompt = null;
let isLocked = false;

function hydrateStaticIcons() {
  document.querySelectorAll('[data-icon]').forEach((el) => {
    const name = el.getAttribute('data-icon');
    const size = el.closest('.mobile-fab') ? 24 : 18;
    el.innerHTML = icon(name, size);
  });
  const closeMore = document.getElementById('mobile-more-close');
  if (closeMore) closeMore.innerHTML = icon('close', 18);
}

function applyTheme() {
  const theme = state.settings.theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#111827' : '#0f766e');

  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 18);
  }
}

function updateChromeSummary() {
  const fundState = computeFundBalances(state.funds, state.transactions);
  const el = document.getElementById('sidebar-total-balance');
  if (el) el.textContent = formatVND(fundState.totalBalance);

  const lockBtn = document.getElementById('lock-now-btn');
  if (lockBtn) {
    const enabled = Boolean(state.settings.pinLock?.enabled);
    lockBtn.classList.toggle('hidden', !enabled);
    lockBtn.innerHTML = icon('lock', 18);
  }
}

function updateActiveNav(routeKey) {
  document.querySelectorAll('[data-route]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-route') === routeKey);
  });
}

function getRouteFromHash() {
  const raw = (window.location.hash || '#dashboard').replace(/^#\/?/, '').split('?')[0];
  return ROUTES[raw] ? raw : 'dashboard';
}

function navigate(routeKey) {
  const safe = ROUTES[routeKey] ? routeKey : 'dashboard';
  state.ui.currentRoute = safe;
  if (window.location.hash !== `#${safe}`) {
    window.location.hash = `#${safe}`;
  } else {
    renderCurrentView();
  }
  closeMobileMoreSheet();
}

function renderCurrentView() {
  if (!state.ready || isLocked) return;

  const routeKey = getRouteFromHash();
  state.ui.currentRoute = routeKey;
  const route = ROUTES[routeKey];

  destroyAllCharts();
  updateActiveNav(routeKey);
  updateChromeSummary();

  const titleEl = document.getElementById('page-title');
  const subEl = document.getElementById('page-subtitle');
  if (titleEl) titleEl.textContent = route.title;
  if (subEl) subEl.textContent = route.subtitle;

  const root = document.getElementById('view-root');
  if (!root) return;

  route.render(root, { navigate, lockAppNow });
}

function showLockScreen() {
  isLocked = true;
  const lockEl = document.getElementById('lock-screen');
  const appEl = document.getElementById('app-shell');
  lockEl?.classList.remove('hidden');
  appEl?.classList.add('hidden');
  const input = document.getElementById('lock-pin-input');
  if (input) {
    input.value = '';
    setTimeout(() => input.focus(), 50);
  }
}

function hideLockScreen() {
  isLocked = false;
  document.getElementById('lock-screen')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.remove('hidden');
  renderCurrentView();
}

function lockAppNow() {
  if (state.settings.pinLock?.enabled) {
    showLockScreen();
  }
}

function closeMobileMoreSheet() {
  document.getElementById('mobile-more-sheet')?.classList.add('hidden');
}

function bindGlobalEvents() {
  window.addEventListener('hashchange', () => renderCurrentView());

  document.getElementById('sidebar-quick-add')?.addEventListener('click', () => openQuickAddModal());
  document.getElementById('topbar-quick-add')?.addEventListener('click', () => openQuickAddModal());
  document.getElementById('mobile-fab-add')?.addEventListener('click', () => openQuickAddModal());
  document.getElementById('topbar-transfer-btn')?.addEventListener('click', () =>
    openQuickAddModal({ defaultType: 'transfer' })
  );

  document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
    setTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('lock-now-btn')?.addEventListener('click', () => lockAppNow());

  // Mobile "More" menu sheet
  const moreSheet = document.getElementById('mobile-more-sheet');
  document.getElementById('mobile-more-btn')?.addEventListener('click', () => {
    moreSheet?.classList.remove('hidden');
  });
  document.getElementById('mobile-more-close')?.addEventListener('click', closeMobileMoreSheet);
  moreSheet?.addEventListener('click', (e) => {
    if (e.target === moreSheet || e.target.closest('a[data-route]')) {
      closeMobileMoreSheet();
    }
  });
  document.getElementById('mobile-quick-transfer')?.addEventListener('click', () => {
    closeMobileMoreSheet();
    openQuickAddModal({ defaultType: 'transfer' });
  });

  // Lock form submission
  document.getElementById('lock-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('lock-pin-input');
    const err = document.getElementById('lock-error');
    err?.classList.add('hidden');
    const ok = await verifyPin(input?.value || '', state.settings.pinLock);
    if (ok) {
      hideLockScreen();
    } else {
      err?.classList.remove('hidden');
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  });

  // Keyboard shortcut 'N' for quick add when not typing in an input
  document.addEventListener('keydown', (e) => {
    if (isLocked) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.getElementById('modal-root') && !document.getElementById('modal-root').classList.contains('hidden')) return;
    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openQuickAddModal();
    }
  });

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    document.getElementById('pwa-install-btn')?.classList.remove('hidden');
  });

  document.getElementById('pwa-install-btn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    document.getElementById('pwa-install-btn')?.classList.add('hidden');
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker registration skipped:', err);
    });
  }
}

async function bootstrap() {
  hydrateStaticIcons();
  bindGlobalEvents();
  registerServiceWorker();

  subscribe((_st, reason) => {
    applyTheme();
    updateChromeSummary();
    if (reason !== 'init') {
      renderCurrentView();
    }
  });

  await initStore();
  applyTheme();
  updateChromeSummary();

  if (state.settings.pinLock?.enabled) {
    showLockScreen();
  } else {
    renderCurrentView();
  }
}

bootstrap();
