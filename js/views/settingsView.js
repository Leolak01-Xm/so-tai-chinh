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
    : 'Chưa sao lưu lần nào';

  let snapshots = [];
  try {
    snapshots = (await getAll('snapshots')).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch {}

  root.innerHTML = `
    <div class="section-stack">
      <!-- Appearance & Security -->
      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icon(isDark ? 'moon' : 'sun', 18)} Giao diện hiển thị</h3>
              <p class="card-subtitle">Chuyển đổi nhanh giữa chế độ Sáng và Tối</p>
            </div>
          </div>
          <div class="row-between">
            <div>
              <div class="font-semibold">Chế độ hiện tại: ${isDark ? 'Tối (Dark Mode)' : 'Sáng (Light Mode)'}</div>
              <div class="kpi-meta">Đơn vị tiền tệ mặc định: VNĐ (₫) • Ngôn ngữ: Tiếng Việt</div>
            </div>
            <button type="button" class="btn btn-outline" id="set-toggle-theme">
              ${icon(isDark ? 'sun' : 'moon', 16)} ${isDark ? 'Chuyển sang Sáng' : 'Chuyển sang Tối'}
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${icon(pinEnabled ? 'lock' : 'unlock', 18)} Khóa bảo mật ứng dụng</h3>
              <p class="card-subtitle">Bảo vệ dữ liệu tài chính cá nhân bằng mã PIN / mật khẩu</p>
            </div>
            <span class="badge ${pinEnabled ? 'badge-income' : 'badge-neutral'}">
              ${pinEnabled ? 'Đang bật' : 'Đang tắt'}
            </span>
          </div>
          <div class="row-wrap">
            ${
              pinEnabled
                ? `
                  <button type="button" class="btn btn-primary btn-sm" id="sec-lock-now">${icon('lock', 14)} Khóa ngay</button>
                  <button type="button" class="btn btn-outline btn-sm" id="sec-change-pin">Đổi mã khóa</button>
                  <button type="button" class="btn btn-ghost btn-sm text-expense" id="sec-disable-pin">Tắt khóa</button>
                `
                : `
                  <button type="button" class="btn btn-primary btn-sm" id="sec-enable-pin">${icon('lock', 14)} Thiết lập mã khóa</button>
                `
            }
          </div>
        </div>
      </div>

      <!-- Export & Import Excel / PDF -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('fileText', 18)} Xuất báo cáo &amp; Nhập dữ liệu Excel / PDF</h3>
            <p class="card-subtitle">Xuất dữ liệu thực tế ra bảng tính Excel (.xlsx), báo cáo PDF hoặc nhập giao dịch từ Excel</p>
          </div>
        </div>
        <div class="grid grid-3" style="gap:12px;">
          <div class="kpi-card">
            <div class="font-bold">Xuất Excel (.xlsx)</div>
            <div class="kpi-meta" style="margin-bottom:8px;">Xuất đầy đủ Tổng quan, Giao dịch, Chuyển quỹ, Các quỹ, Ngân sách và Danh mục.</div>
            <button type="button" class="btn btn-primary btn-sm" id="set-export-xlsx">${icon('download', 14)} Tải file Excel</button>
          </div>

          <div class="kpi-card">
            <div class="font-bold">Xuất báo cáo PDF</div>
            <div class="kpi-meta" style="margin-bottom:8px;">Tạo báo cáo A4 tiếng Việt rõ nét (Tổng quan, Nhận xét tự động &amp; Lịch sử giao dịch tháng này).</div>
            <button type="button" class="btn btn-outline btn-sm" id="set-export-pdf">${icon('printer', 14)} In / Lưu PDF</button>
          </div>

          <div class="kpi-card">
            <div class="font-bold">Nhập từ Excel (.xlsx)</div>
            <div class="kpi-meta" style="margin-bottom:8px;">Khôi phục hoặc nhập giao dịch từ tệp Excel đã xuất hoặc theo file mẫu.</div>
            <div class="row-wrap">
              <button type="button" class="btn btn-soft btn-sm" id="set-import-xlsx-btn">${icon('upload', 14)} Chọn file Excel</button>
              <button type="button" class="btn btn-ghost btn-sm" id="set-template-xlsx">Tải file mẫu</button>
            </div>
            <input type="file" id="set-import-xlsx-input" accept=".xlsx,.xls" class="hidden" />
          </div>
        </div>
      </div>

      <!-- JSON Backup & Restore -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${icon('shield', 18)} Sao lưu &amp; Khôi phục dữ liệu (JSON)</h3>
            <p class="card-subtitle">Khuyến nghị sao lưu trước khi cập nhật phiên bản mới hoặc chuyển thiết bị</p>
          </div>
          <span class="badge badge-neutral">Lần sao lưu gần nhất: ${escapeHTML(lastBackup)}</span>
        </div>

        <div class="insight-item info" style="margin-bottom:14px;">
          <strong>Quyền riêng tư &amp; Lưu trữ ngoại tuyến:</strong> Toàn bộ dữ liệu tài chính của bạn được lưu trữ cục bộ bền vững ngay trên thiết bị (IndexedDB) và <strong>không tự ý gửi lên bất kỳ máy chủ bên ngoài nào</strong>. Khi cập nhật mã nguồn ứng dụng, dữ liệu cũ trong trình duyệt sẽ không bị xóa.
        </div>

        <div class="row-wrap">
          <button type="button" class="btn btn-primary" id="set-backup-json">${icon('download', 15)} Sao lưu toàn bộ dữ liệu (.json)</button>
          <button type="button" class="btn btn-outline" id="set-restore-json-btn">${icon('upload', 15)} Khôi phục từ tệp sao lưu (.json)</button>
          <input type="file" id="set-restore-json-input" accept=".json" class="hidden" />
        </div>

        ${
          snapshots.length > 0
            ? `
              <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);">
                <div class="font-semibold" style="font-size:13.5px;margin-bottom:8px;">Bản chụp an toàn tự động trên thiết bị (khôi phục nhanh nếu nhập nhầm):</div>
                <div class="tx-list">
                  ${snapshots
                    .map(
                      (s) => `
                        <div class="tx-row" style="padding:9px 12px;">
                          <div>
                            <div class="font-semibold" style="font-size:13px;">${new Date(s.createdAt).toLocaleString('vi-VN')}</div>
                            <div class="kpi-meta">${s.summary.funds} quỹ • ${s.summary.transactions} giao dịch • ${s.summary.budgets} ngân sách</div>
                          </div>
                          <button type="button" class="btn btn-outline btn-sm" data-rollback-snap="${s.id}">Khôi phục bản này</button>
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

      <!-- System Info -->
      <div class="card">
        <div class="row-between">
          <div>
            <div class="font-bold">Sổ Tài Chính — Phiên bản ${APP_VERSION}</div>
            <div class="kpi-meta">
              Dữ liệu hiện tại: ${state.funds.length} quỹ • ${state.transactions.length} giao dịch • ${state.categories.length} danh mục • ${state.budgets.length} hạn mức ngân sách.
            </div>
          </div>
          <span class="badge badge-income">Hoạt động ngoại tuyến (Offline PWA)</span>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#set-toggle-theme')?.addEventListener('click', () => {
    setTheme(isDark ? 'light' : 'dark');
  });

  // Security actions
  root.querySelector('#sec-lock-now')?.addEventListener('click', () => lockAppNow());
  root.querySelector('#sec-enable-pin')?.addEventListener('click', () => openSetPinModal(false));
  root.querySelector('#sec-change-pin')?.addEventListener('click', () => openSetPinModal(true));
  root.querySelector('#sec-disable-pin')?.addEventListener('click', () => openDisablePinModal());

  // Excel & PDF
  root.querySelector('#set-export-xlsx')?.addEventListener('click', () => {
    try {
      exportToExcel(state);
      showToast('Đã xuất dữ liệu ra tệp Excel (.xlsx).', 'success');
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

  // JSON Backup & Restore
  root.querySelector('#set-backup-json')?.addEventListener('click', async () => {
    try {
      await exportJSONBackup();
      await markBackupCompleted();
      showToast('Đã tạo tệp sao lưu dữ liệu (.json) an toàn.', 'success');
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
        throw new Error('Tệp JSON không phải bản sao lưu hợp lệ của Sổ Tài Chính.');
      }
      openImportConfirmModal(payload, `bản sao lưu "${file.name}"`);
    } catch (err) {
      showToast(err.message || 'Không thể đọc tệp sao lưu JSON.', 'error');
    }
  });

  // Rollback internal safety snapshot
  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-rollback-snap]');
    if (!btn) return;
    const snap = snapshots.find((s) => s.id === btn.dataset.rollbackSnap);
    if (!snap) return;
    const ok = await confirmDialog({
      title: 'Khôi phục bản chụp an toàn',
      message: `Khôi phục dữ liệu về thời điểm ${new Date(snap.createdAt).toLocaleString('vi-VN')} (${snap.summary.funds} quỹ, ${snap.summary.transactions} giao dịch)?`,
      confirmText: 'Khôi phục ngay',
      danger: true
    });
    if (ok) {
      await restoreFromBackup(snap.payload, 'replace');
      showToast('Đã khôi phục dữ liệu từ bản chụp an toàn.', 'success');
    }
  });
}

function openImportConfirmModal(payload, sourceLabel) {
  const { funds = [], categories = [], transactions = [], budgets = [] } = payload.data;

  openModal({
    title: 'Xác nhận nhập / khôi phục dữ liệu',
    bodyHTML: `
      <div class="form-grid">
        <div class="insight-item info" style="margin:0;">
          Đã đọc thành công dữ liệu từ <strong>${escapeHTML(sourceLabel)}</strong>:
          <ul style="margin:6px 0 0;padding-left:18px;">
            <li><strong>${funds.length}</strong> quỹ tài chính</li>
            <li><strong>${transactions.length}</strong> giao dịch</li>
            <li><strong>${categories.length}</strong> danh mục</li>
            <li><strong>${budgets.length}</strong> hạn mức ngân sách</li>
          </ul>
        </div>
        <div class="kpi-meta">Hệ thống sẽ tự động lưu một bản chụp an toàn trước khi áp dụng thay đổi.</div>
      </div>
    `,
    footerHTML: `
      <button type="button" class="btn btn-outline" id="imp-cancel">Hủy</button>
      <button type="button" class="btn btn-soft" id="imp-merge">Gộp vào dữ liệu hiện có</button>
      <button type="button" class="btn btn-danger" id="imp-replace">Thay thế toàn bộ</button>
    `,
    onMount: (root) => {
      root.querySelector('#imp-cancel')?.addEventListener('click', closeModal);
      root.querySelector('#imp-merge')?.addEventListener('click', async () => {
        await restoreFromBackup(payload, 'merge');
        closeModal();
        showToast('Đã gộp dữ liệu mới và tính lại toàn bộ số dư.', 'success');
      });
      root.querySelector('#imp-replace')?.addEventListener('click', async () => {
        await restoreFromBackup(payload, 'replace');
        closeModal();
        showToast('Đã khôi phục toàn bộ dữ liệu thành công.', 'success');
      });
    }
  });
}

function openSetPinModal(isChange) {
  openModal({
    title: isChange ? 'Đổi mã khóa bảo mật' : 'Thiết lập mã khóa bảo mật',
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
      <button type="submit" form="pin-setup-form" class="btn btn-primary">Lưu mã khóa</button>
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
          showToast('Đã lưu mã khóa bảo mật thành công.', 'success');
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
    title: 'Tắt mã khóa bảo mật',
    bodyHTML: `
      <form id="pin-disable-form" class="form-grid" autocomplete="off">
        <div class="field">
          <label class="field-label" for="pin-verify-off">Nhập mã khóa hiện tại để xác nhận tắt *</label>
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
