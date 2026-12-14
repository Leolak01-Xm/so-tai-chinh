import { APP_VERSION } from '../constants.js';
import { getAll } from '../db.js';
import {
  state,
  setTheme,
  savePinLock,
  markBackupCompleted,
  restoreFromBackup
} from '../store.js';
import { createPinRecord, verifyPin } from '../security.js';
import {
  exportToExcel,
  downloadExcelTemplate,
  parseExcelImportFile,
  exportJSONBackup,
  exportPDFReport
} from '../exportImport.js';
import { openModal, closeModal, confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { icon } from '../icons.js';
import { escapeHTML, formatDateVN, getMonthRange, toMonthStr } from '../utils.js';

export async function renderSettingsView(root, { lockAppNow }) {
  const isDark = state.settings.theme === 'dark';
  const pinEnabled = Boolean(state.settings.pinLock?.enabled);
  const lastBackup = state.settings.lastBackupAt
    ? new Date(state.settings.lastBackupAt).toLocaleString('vi-VN')
    : 'Chưa sao lưu';

  let snapshots = [];
  try {
    snapshots = (await getAll('snapshots')).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch {}

  root.innerHTML = `
    <div class="section-stack">
      <div class="grid grid-2">
        <div class="card">
          <div class="row-between">
            <div>
              <div class="font-bold">Giao diện hiển thị</div>
              <div class="kpi-meta">${isDark ? 'Chế độ Tối' : 'Chế độ Sáng'} • Tiền tệ VNĐ (₫)</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="set-toggle-theme">
              ${icon(isDark ? 'sun' : 'moon', 15)} ${isDark ? 'Sáng' : 'Tối'}
            </button>
          </div>
        </div>

        <div class="card">
          <div class="row-between">
            <div>
              <div class="font-bold">Khóa mã PIN</div>
              <div class="kpi-meta">${pinEnabled ? 'Đang bật bảo vệ' : 'Chưa thiết lập'}</div>
            </div>
            <div class="row-wrap">
              ${
                pinEnabled
                  ? `
                    <button type="button" class="btn btn-primary btn-sm" id="sec-lock-now">${icon('lock', 14)} Khóa</button>
                    <button type="button" class="btn btn-outline btn-sm" id="sec-change-pin">Đổi mã</button>
                    <button type="button" class="btn btn-ghost btn-sm text-expense" id="sec-disable-pin">Tắt</button>
                  `
                  : `
                    <button type="button" class="btn btn-outline btn-sm" id="sec-enable-pin">${icon('lock', 14)} Bật khóa</button>
                  `
              }
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">${icon('fileText', 17)} Xuất &amp; Nhập dữ liệu</h3>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="set-export-xlsx">${icon('download', 14)} Xuất Excel</button>
          <button type="button" class="btn btn-outline btn-sm" id="set-export-pdf">${icon('printer', 14)} Xuất PDF</button>
          <button type="button" class="btn btn-soft btn-sm" id="set-import-xlsx-btn">${icon('upload', 14)} Nhập Excel</button>
          <button type="button" class="btn btn-ghost btn-sm" id="set-template-xlsx">Tải file mẫu</button>
          <input type="file" id="set-import-xlsx-input" accept=".xlsx,.xls" class="hidden" />
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('shield', 17)} Sao lưu &amp; Khôi phục (JSON)</h3>
            <p class="card-subtitle">Dữ liệu lưu hoàn toàn trên thiết bị của bạn • Sao lưu gần nhất: ${escapeHTML(lastBackup)}</p>
          </div>
        </div>

        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="set-backup-json">${icon('download', 14)} Sao lưu (.json)</button>
          <button type="button" class="btn btn-outline btn-sm" id="set-restore-json-btn">${icon('upload', 14)} Khôi phục (.json)</button>
          <input type="file" id="set-restore-json-input" accept=".json" class="hidden" />
        </div>

        ${
          snapshots.length > 0
            ? `
              <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);">
                <div class="kpi-label" style="margin-bottom:8px;">Bản chụp an toàn tự động:</div>
                <div class="tx-list">
                  ${snapshots
                    .map(
                      (s) => `
                        <div class="tx-row" style="padding:8px 12px;">
                          <div>
                            <div class="font-semibold" style="font-size:13px;">${new Date(s.createdAt).toLocaleString('vi-VN')}</div>
                            <div class="kpi-meta">${s.summary.funds} quỹ • ${s.summary.transactions} giao dịch</div>
                          </div>
                          <button type="button" class="btn btn-outline btn-sm" data-rollback-snap="${s.id}">Khôi phục</button>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              </div>
            `
            : ''
        }
      </div>

      <div class="kpi-meta text-center">
        Sổ Tài Chính v${APP_VERSION} • ${state.funds.length} quỹ • ${state.transactions.length} giao dịch
      </div>
    </div>
  `;

  root.querySelector('#set-toggle-theme')?.addEventListener('click', () => {
    setTheme(isDark ? 'light' : 'dark');
  });

  root.querySelector('#sec-lock-now')?.addEventListener('click', () => lockAppNow());
  root.querySelector('#sec-enable-pin')?.addEventListener('click', () => openSetPinModal(false));
  root.querySelector('#sec-change-pin')?.addEventListener('click', () => openSetPinModal(true));
  root.querySelector('#sec-disable-pin')?.addEventListener('click', () => openDisablePinModal());

  root.querySelector('#set-export-xlsx')?.addEventListener('click', () => {
    try {
      exportToExcel(state);
      showToast('Đã xuất tệp Excel (.xlsx).', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  root.querySelector('#set-template-xlsx')?.addEventListener('click', () => {
    try {
      downloadExcelTemplate();
      showToast('Đã tải tệp Excel mẫu.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  root.querySelector('#set-export-pdf')?.addEventListener('click', () => {
    const m = toMonthStr();
    const r = getMonthRange(m);
    exportPDFReport(state, {
      title: `Báo cáo tài chính ${formatDateVN(r.start)} – ${formatDateVN(r.end)}`,
      startDate: r.start,
      endDate: r.end,
      monthStr: m
    });
  });

  const xlsxInput = root.querySelector('#set-import-xlsx-input');
  root.querySelector('#set-import-xlsx-btn')?.addEventListener('click', () => xlsxInput?.click());
  xlsxInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await parseExcelImportFile(file, state);
      openImportConfirmModal(payload, `tệp Excel "${file.name}"`);
    } catch (err) {
      showToast(err.message || 'Không thể đọc tệp Excel.', 'error');
    }
  });

  root.querySelector('#set-backup-json')?.addEventListener('click', async () => {
    try {
      await exportJSONBackup();
      await markBackupCompleted();
      showToast('Đã tạo tệp sao lưu (.json).', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi sao lưu.', 'error');
    }
  });

  const jsonInput = root.querySelector('#set-restore-json-input');
  root.querySelector('#set-restore-json-btn')?.addEventListener('click', () => jsonInput?.click());
  jsonInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      if (!payload || !payload.data || !Array.isArray(payload.data.transactions)) {
        throw new Error('Tệp JSON không hợp lệ.');
      }
      openImportConfirmModal(payload, `bản sao lưu "${file.name}"`);
    } catch (err) {
      showToast(err.message || 'Không thể đọc tệp sao lưu JSON.', 'error');
    }
  });

  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-rollback-snap]');
    if (!btn) return;
    const snap = snapshots.find((s) => s.id === btn.dataset.rollbackSnap);
    if (!snap) return;
    const ok = await confirmDialog({
      title: 'Khôi phục bản chụp',
      message: `Khôi phục dữ liệu về thời điểm ${new Date(snap.createdAt).toLocaleString('vi-VN')}?`,
      confirmText: 'Khôi phục',
      danger: true
    });
    if (ok) {
      await restoreFromBackup(snap.payload, 'replace');
      showToast('Đã khôi phục dữ liệu.', 'success');
    }
  });
}

function openImportConfirmModal(payload, sourceLabel) {
  const { funds = [], transactions = [] } = payload.data;

  openModal({
    title: 'Xác nhận nhập dữ liệu',
    bodyHTML: `
      <div class="form-grid">
        <div class="insight-item info" style="margin:0;">
          Đã đọc từ <strong>${escapeHTML(sourceLabel)}</strong>:
          <strong>${funds.length}</strong> quỹ và <strong>${transactions.length}</strong> giao dịch.
        </div>
        <div class="kpi-meta">Hệ thống tự động lưu bản chụp an toàn trước khi thay đổi.</div>
      </div>
    `,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="imp-cancel">Hủy</button>
      <button type="button" class="btn btn-soft" id="imp-merge">Gộp thêm</button>
      <button type="button" class="btn btn-danger" id="imp-replace">Thay thế toàn bộ</button>
    `,
    onMount: (root) => {
      root.querySelector('#imp-cancel')?.addEventListener('click', closeModal);
      root.querySelector('#imp-merge')?.addEventListener('click', async () => {
        await restoreFromBackup(payload, 'merge');
        closeModal();
        showToast('Đã gộp dữ liệu mới.', 'success');
      });
      root.querySelector('#imp-replace')?.addEventListener('click', async () => {
        await restoreFromBackup(payload, 'replace');
        closeModal();
        showToast('Đã khôi phục toàn bộ dữ liệu.', 'success');
      });
    }
  });
}

function openSetPinModal(isChange) {
  openModal({
    title: isChange ? 'Đổi mã khóa' : 'Thiết lập mã khóa',
    bodyHTML: `
      <form id="pin-setup-form" class="form-grid" autocomplete="off">
        ${
          isChange
            ? `
              <div class="field">
                <label class="field-label" for="pin-old">Mã khóa hiện tại *</label>
                <input id="pin-old" type="password" class="input" required />
              </div>
            `
            : ''
        }
        <div class="field">
          <label class="field-label" for="pin-new">Mã PIN / mật khẩu mới (tối thiểu 4 ký tự) *</label>
          <input id="pin-new" type="password" class="input" minlength="4" required />
        </div>
        <div class="field">
          <label class="field-label" for="pin-confirm">Nhập lại mã khóa mới *</label>
          <input id="pin-confirm" type="password" class="input" minlength="4" required />
        </div>
        <div id="pin-err" class="form-error hidden"></div>
      </form>
    `,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="pin-cancel">Hủy</button>
      <button type="submit" form="pin-setup-form" class="btn btn-primary">Lưu</button>
    `,
    onMount: (root) => {
      root.querySelector('#pin-cancel')?.addEventListener('click', closeModal);
      root.querySelector('#pin-setup-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = root.querySelector('#pin-err');
        errEl.classList.add('hidden');
        try {
          if (isChange) {
            const okOld = await verifyPin(root.querySelector('#pin-old').value, state.settings.pinLock);
            if (!okOld) throw new Error('Mã khóa hiện tại không chính xác.');
          }
          const p1 = root.querySelector('#pin-new').value;
          const p2 = root.querySelector('#pin-confirm').value;
          if (p1 !== p2) throw new Error('Mã khóa nhập lại không khớp.');
          const rec = await createPinRecord(p1);
          await savePinLock(rec);
          closeModal();
          showToast('Đã lưu mã khóa.', 'success');
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      });
    }
  });
}

function openDisablePinModal() {
  openModal({
    title: 'Tắt mã khóa',
    bodyHTML: `
      <form id="pin-disable-form" class="form-grid" autocomplete="off">
        <div class="field">
          <label class="field-label" for="pin-verify-off">Nhập mã khóa hiện tại *</label>
          <input id="pin-verify-off" type="password" class="input" required />
        </div>
        <div id="pin-off-err" class="form-error hidden"></div>
      </form>
    `,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="pin-off-cancel">Hủy</button>
      <button type="submit" form="pin-disable-form" class="btn btn-danger">Tắt khóa</button>
    `,
    onMount: (root) => {
      root.querySelector('#pin-off-cancel')?.addEventListener('click', closeModal);
      root.querySelector('#pin-disable-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = root.querySelector('#pin-off-err');
        errEl.classList.add('hidden');
        const ok = await verifyPin(root.querySelector('#pin-verify-off').value, state.settings.pinLock);
        if (!ok) {
          errEl.textContent = 'Mã khóa không chính xác.';
          errEl.classList.remove('hidden');
          return;
        }
        await savePinLock(null);
        closeModal();
        showToast('Đã tắt khóa bảo mật.', 'success');
      });
    }
  });
}
