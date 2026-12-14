/**
 * Export & Import Module:
 * - Excel (.xlsx) multi-sheet export & smart import (powered by local SheetJS)
 * - Clean A4 PDF financial report (native UTF-8 Vietnamese print layout)
 * - Full JSON backup & restore
 */

import { APP_VERSION } from './constants.js';
import { exportFullData } from './db.js';
import {
  computeFundBalances,
  computePeriodSummary,
  sortTransactionsNewest
} from './financeEngine.js';
import { computeMonthlyAnalysis } from './analytics.js';
import {
  downloadBlob,
  escapeHTML,
  formatDateVN,
  formatMonthVN,
  formatPercent,
  formatVND,
  generateId,
  isValidDateStr,
  pad2,
  parseVND,
  toDateStr,
  toMonthStr
} from './utils.js';

function ensureXLSX() {
  if (typeof window.XLSX === 'undefined') {
    throw new Error('Thư viện Excel (SheetJS) chưa được tải.');
  }
  return window.XLSX;
}

/**
 * Export complete financial data to multi-sheet .xlsx workbook.
 */
export function exportToExcel(state) {
  const XLSX = ensureXLSX();
  const wb = XLSX.utils.book_new();
  const fundState = computeFundBalances(state.funds, state.transactions);
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  // Sheet 1: Tong_Quan
  const overviewRows = [
    ['BÁO CÁO QUẢN LÝ TÀI CHÍNH CÁ NHÂN — SỔ TÀI CHÍNH'],
    ['Ngày xuất báo cáo', formatDateVN(toDateStr())],
    ['Phiên bản ứng dụng', APP_VERSION],
    ['Tổng tài sản tất cả quỹ (VNĐ)', fundState.totalBalance],
    ['Số lượng quỹ', state.funds.length],
    ['Tổng số giao dịch', state.transactions.length],
    [],
    ['Tên quỹ', 'Phân loại', 'Số dư ban đầu (VNĐ)', 'Tổng thu (VNĐ)', 'Tổng chi (VNĐ)', 'Số dư hiện tại (VNĐ)']
  ];
  for (const item of fundState.list) {
    overviewRows.push([
      item.fund.name,
      item.fund.fundType,
      item.initialBalance,
      item.income,
      item.expense,
      item.currentBalance
    ]);
  }
  const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Tong_Quan');

  // Sheet 2: Giao_Dich (Income & Expense)
  const txRows = sortTransactionsNewest(
    state.transactions.filter((t) => t.type === 'income' || t.type === 'expense')
  ).map((tx) => ({
    'ID': tx.id,
    'Ngày': tx.date,
    'Giờ': tx.time || '',
    'Loại': tx.type === 'income' ? 'Thu' : 'Chi',
    'Số tiền (VNĐ)': tx.amount,
    'Nội dung': tx.title || '',
    'Danh mục': catMap.get(tx.categoryId)?.name || '',
    'Quỹ': fundMap.get(tx.fundId)?.name || '',
    'Lý do / Nguồn thu': tx.reason || '',
    'Ghi chú': tx.note || ''
  }));
  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length
      ? txRows
      : [{ 'ID': '', 'Ngày': '', 'Giờ': '', 'Loại': '', 'Số tiền (VNĐ)': '', 'Nội dung': '', 'Danh mục': '', 'Quỹ': '', 'Lý do / Nguồn thu': '', 'Ghi chú': '' }]
  );
  XLSX.utils.book_append_sheet(wb, wsTx, 'Giao_Dich');

  // Sheet 3: Chuyen_Quy_Dieu_Chinh
  const moveRows = sortTransactionsNewest(
    state.transactions.filter((t) => t.type === 'transfer' || t.type === 'adjustment')
  ).map((tx) => ({
    'ID': tx.id,
    'Ngày': tx.date,
    'Giờ': tx.time || '',
    'Loại': tx.type === 'transfer' ? 'Chuyển quỹ' : 'Điều chỉnh',
    'Số tiền (VNĐ)': tx.amount,
    'Từ quỹ': tx.type === 'transfer' ? (fundMap.get(tx.fromFundId)?.name || '') : (fundMap.get(tx.fundId)?.name || ''),
    'Đến quỹ': tx.type === 'transfer' ? (fundMap.get(tx.toFundId)?.name || '') : '',
    'Nội dung': tx.title || '',
    'Lý do': tx.reason || '',
    'Ghi chú': tx.note || ''
  }));
  const wsMoves = XLSX.utils.json_to_sheet(
    moveRows.length
      ? moveRows
      : [{ 'ID': '', 'Ngày': '', 'Giờ': '', 'Loại': '', 'Số tiền (VNĐ)': '', 'Từ quỹ': '', 'Đến quỹ': '', 'Nội dung': '', 'Lý do': '', 'Ghi chú': '' }]
  );
  XLSX.utils.book_append_sheet(wb, wsMoves, 'Chuyen_Quy_Dieu_Chinh');

  // Sheet 4: Quy_Tai_Chinh
  const fundRows = state.funds.map((f) => ({
    'ID': f.id,
    'Tên quỹ': f.name,
    'Phân loại': f.fundType || 'other',
    'Số tiền ban đầu (VNĐ)': f.initialBalance || 0,
    'Ngày bắt đầu': f.startDate || toDateStr(),
    'Mục đích': f.purpose || '',
    'Ghi chú': f.note || '',
    'Màu': f.color || '#0d9488',
    'Biểu tượng': f.icon || 'wallet'
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fundRows), 'Quy_Tai_Chinh');

  // Sheet 5: Ngan_Sach
  const budgetRows = state.budgets.map((b) => ({
    'ID': b.id,
    'Tháng': b.month,
    'Danh mục': catMap.get(b.categoryId)?.name || b.categoryId,
    'Hạn mức (VNĐ)': b.limit
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      budgetRows.length ? budgetRows : [{ 'ID': '', 'Tháng': '', 'Danh mục': '', 'Hạn mức (VNĐ)': '' }]
    ),
    'Ngan_Sach'
  );

  // Sheet 6: Danh_Muc
  const catRows = state.categories.map((c) => ({
    'ID': c.id,
    'Tên danh mục': c.name,
    'Loại': c.type === 'income' ? 'Thu' : 'Chi',
    'Màu': c.color,
    'Biểu tượng': c.icon
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(catRows), 'Danh_Muc');

  const filename = `SoTaiChinh_BaoCao_${toDateStr()}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Download a clean Excel import template.
 */
export function downloadExcelTemplate() {
  const XLSX = ensureXLSX();
  const wb = XLSX.utils.book_new();
  const sampleRows = [
    {
      'Ngày': toDateStr(),
      'Giờ': '08:30',
      'Loại': 'Thu',
      'Số tiền (VNĐ)': 15000000,
      'Nội dung': 'Nhận lương tháng',
      'Danh mục': 'Lương',
      'Quỹ': 'Quỹ lương',
      'Lý do / Nguồn thu': 'Công ty trả lương',
      'Ghi chú': 'Dòng mẫu — bạn có thể xóa và thay bằng dữ liệu thật'
    },
    {
      'Ngày': toDateStr(),
      'Giờ': '12:00',
      'Loại': 'Chi',
      'Số tiền (VNĐ)': 45000,
      'Nội dung': 'Ăn trưa',
      'Danh mục': 'Ăn uống',
      'Quỹ': 'Quỹ tiền mặt',
      'Lý do / Nguồn thu': 'Sinh hoạt hằng ngày',
      'Ghi chú': ''
    }
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sampleRows), 'Giao_Dich');
  XLSX.writeFile(wb, 'SoTaiChinh_Mau_Nhap_Excel.xlsx');
}

function normalizeExcelDate(val) {
  if (!val) return '';
  if (typeof val === 'number') {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  }
  const s = String(val).trim();
  if (isValidDateStr(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const candidate = `${dmy[3]}-${pad2(Number(dmy[2]))}-${pad2(Number(dmy[1]))}`;
    if (isValidDateStr(candidate)) return candidate;
  }
  return '';
}

/**
 * Parse an uploaded .xlsx file into a structured payload compatible with restoreFromBackup().
 */
export async function parseExcelImportFile(file, existingState) {
  const XLSX = ensureXLSX();
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const funds = [];
  const fundByName = new Map();
  const fundById = new Map();

  // Seed lookup maps from existing funds
  for (const f of existingState.funds) {
    fundById.set(f.id, f);
    fundByName.set(f.name.trim().toLowerCase(), f);
  }

  const ensureFund = (nameOrId, rawRow = null) => {
    const key = String(nameOrId || '').trim();
    if (!key) {
      if (existingState.funds[0]) return existingState.funds[0];
      if (funds[0]) return funds[0];
      return ensureFund('Quỹ tiền mặt');
    }
    if (fundById.has(key)) return fundById.get(key);
    const byName = fundByName.get(key.toLowerCase());
    if (byName) return byName;

    const created = {
      id: (rawRow && rawRow['ID']) || generateId('fund'),
      name: key,
      fundType: (rawRow && rawRow['Phân loại']) || 'other',
      initialBalance: parseVND(rawRow ? rawRow['Số tiền ban đầu (VNĐ)'] : 0, true),
      startDate: normalizeExcelDate(rawRow && rawRow['Ngày bắt đầu']) || toDateStr(),
      purpose: String((rawRow && rawRow['Mục đích']) || '').trim(),
      note: String((rawRow && rawRow['Ghi chú']) || '').trim(),
      color: (rawRow && rawRow['Màu']) || '#0d9488',
      icon: (rawRow && rawRow['Biểu tượng']) || 'wallet',
      createdAt: new Date().toISOString()
    };
    funds.push(created);
    fundById.set(created.id, created);
    fundByName.set(created.name.toLowerCase(), created);
    return created;
  };

  // Parse Quy_Tai_Chinh sheet if present
  if (wb.SheetNames.includes('Quy_Tai_Chinh')) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets['Quy_Tai_Chinh']);
    for (const r of rows) {
      if (!r['Tên quỹ']) continue;
      const created = {
        id: r['ID'] || generateId('fund'),
        name: String(r['Tên quỹ']).trim(),
        fundType: r['Phân loại'] || 'other',
        initialBalance: parseVND(r['Số tiền ban đầu (VNĐ)'] ?? 0, true),
        startDate: normalizeExcelDate(r['Ngày bắt đầu']) || toDateStr(),
        purpose: String(r['Mục đích'] || '').trim(),
        note: String(r['Ghi chú'] || '').trim(),
        color: r['Màu'] || '#0d9488',
        icon: r['Biểu tượng'] || 'wallet',
        createdAt: new Date().toISOString()
      };
      funds.push(created);
      fundById.set(created.id, created);
      fundByName.set(created.name.toLowerCase(), created);
    }
  }

  // Categories
  const categories = [...existingState.categories];
  const catByKey = new Map();
  for (const c of categories) {
    catByKey.set(`${c.type}:${c.name.trim().toLowerCase()}`, c);
  }

  if (wb.SheetNames.includes('Danh_Muc')) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets['Danh_Muc']);
    for (const r of rows) {
      if (!r['Tên danh mục']) continue;
      const type = String(r['Loại'] || '').toLowerCase().includes('thu') ? 'income' : 'expense';
      const name = String(r['Tên danh mục']).trim();
      const k = `${type}:${name.toLowerCase()}`;
      if (!catByKey.has(k)) {
        const c = {
          id: r['ID'] || generateId(type === 'income' ? 'cat_inc' : 'cat_exp'),
          name,
          type,
          color: r['Màu'] || '#0d9488',
          icon: r['Biểu tượng'] || 'tag',
          isDefault: false,
          sortOrder: categories.length + 1
        };
        categories.push(c);
        catByKey.set(k, c);
      }
    }
  }

  const ensureCategory = (name, type) => {
    const clean = String(name || '').trim();
    if (!clean) {
      return categories.find((c) => c.id === (type === 'income' ? 'cat_inc_other' : 'cat_exp_other')) || categories[0];
    }
    const k = `${type}:${clean.toLowerCase()}`;
    if (catByKey.has(k)) return catByKey.get(k);
    const c = {
      id: generateId(type === 'income' ? 'cat_inc' : 'cat_exp'),
      name: clean,
      type,
      color: type === 'income' ? '#10b981' : '#f97316',
      icon: type === 'income' ? 'coins' : 'tag',
      isDefault: false,
      sortOrder: categories.length + 1
    };
    categories.push(c);
    catByKey.set(k, c);
    return c;
  };

  // Transactions sheet
  const transactions = [];
  const txSheetName = wb.SheetNames.includes('Giao_Dich') ? 'Giao_Dich' : wb.SheetNames[0];
  if (txSheetName) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[txSheetName]);
    for (const r of rows) {
      const date = normalizeExcelDate(r['Ngày'] || r['Date'] || r['Ngay']);
      const rawType = String(r['Loại'] || r['Type'] || r['Loai'] || '').trim().toLowerCase();
      const amount = parseVND(r['Số tiền (VNĐ)'] ?? r['Số tiền'] ?? r['Amount'] ?? 0, false);
      if (!date || amount <= 0 || !rawType) continue;

      const type = rawType.includes('thu') || rawType === 'income' ? 'income' : 'expense';
      const fund = ensureFund(r['Quỹ'] || r['Quy'] || r['Fund']);
      const cat = ensureCategory(r['Danh mục'] || r['Danh muc'] || r['Category'], type);

      transactions.push({
        id: r['ID'] || generateId('tx'),
        type,
        date,
        time: String(r['Giờ'] || '').trim().slice(0, 5),
        amount,
        fundId: fund.id,
        fromFundId: null,
        toFundId: null,
        categoryId: cat.id,
        title: String(r['Nội dung'] || r['Noi dung'] || cat.name).trim(),
        reason: String(r['Lý do / Nguồn thu'] || r['Lý do'] || '').trim(),
        note: String(r['Ghi chú'] || '').trim(),
        createdAt: new Date().toISOString()
      });
    }
  }

  // Transfers & Adjustments sheet
  if (wb.SheetNames.includes('Chuyen_Quy_Dieu_Chinh')) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets['Chuyen_Quy_Dieu_Chinh']);
    for (const r of rows) {
      const date = normalizeExcelDate(r['Ngày']);
      const rawType = String(r['Loại'] || '').trim().toLowerCase();
      if (!date || !rawType) continue;

      if (rawType.includes('chuyển') || rawType === 'transfer') {
        const amt = parseVND(r['Số tiền (VNĐ)'] ?? 0, false);
        if (amt <= 0) continue;
        const fromF = ensureFund(r['Từ quỹ']);
        const toF = ensureFund(r['Đến quỹ']);
        if (fromF.id === toF.id) continue;
        transactions.push({
          id: r['ID'] || generateId('tx'),
          type: 'transfer',
          date,
          time: String(r['Giờ'] || '').trim().slice(0, 5),
          amount: amt,
          fundId: null,
          fromFundId: fromF.id,
          toFundId: toF.id,
          categoryId: null,
          title: String(r['Nội dung'] || `Chuyển từ ${fromF.name} sang ${toF.name}`).trim(),
          reason: String(r['Lý do'] || '').trim(),
          note: String(r['Ghi chú'] || '').trim(),
          createdAt: new Date().toISOString()
        });
      } else if (rawType.includes('điều') || rawType === 'adjustment') {
        const amt = parseVND(r['Số tiền (VNĐ)'] ?? 0, true);
        if (amt === 0) continue;
        const f = ensureFund(r['Từ quỹ']);
        transactions.push({
          id: r['ID'] || generateId('tx'),
          type: 'adjustment',
          date,
          time: String(r['Giờ'] || '').trim().slice(0, 5),
          amount: amt,
          fundId: f.id,
          fromFundId: null,
          toFundId: null,
          categoryId: null,
          title: String(r['Nội dung'] || `Điều chỉnh số dư ${f.name}`).trim(),
          reason: String(r['Lý do'] || '').trim(),
          note: String(r['Ghi chú'] || '').trim(),
          createdAt: new Date().toISOString()
        });
      }
    }
  }

  // Budgets sheet
  const budgets = [];
  if (wb.SheetNames.includes('Ngan_Sach')) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets['Ngan_Sach']);
    for (const r of rows) {
      const month = String(r['Tháng'] || '').trim();
      const limit = parseVND(r['Hạn mức (VNĐ)'] ?? 0, false);
      if (!/^\d{4}-\d{2}$/.test(month) || limit <= 0) continue;
      const cat = ensureCategory(r['Danh mục'], 'expense');
      budgets.push({
        id: r['ID'] || `budget_${month}_${cat.id}`,
        month,
        categoryId: cat.id,
        limit,
        updatedAt: new Date().toISOString()
      });
    }
  }

  const finalFunds = funds.length > 0 ? funds : existingState.funds;

  return {
    app: 'SoTaiChinh-QLCT',
    appVersion: APP_VERSION,
    importedFromExcel: true,
    data: {
      funds: finalFunds,
      categories,
      transactions,
      budgets
    }
  };
}

/**
 * Export lossless JSON backup file.
 */
export async function exportJSONBackup() {
  const payload = await exportFullData();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const filename = `SoTaiChinh_SaoLuu_${toDateStr()}.json`;
  downloadBlob(blob, filename);
  return payload;
}

/**
 * Clean A4 Vietnamese PDF Financial Report (via native browser Print -> Save as PDF).
 * Renders crisp UTF-8 Vietnamese diacritics, KPIs, funds, categories, insights, and ledger.
 */
export function exportPDFReport(state, { title, startDate, endDate, monthStr = toMonthStr() } = {}) {
  const container = document.getElementById('print-report-root');
  if (!container) return;

  const fundState = computeFundBalances(state.funds, state.transactions);
  const summary = computePeriodSummary(state.transactions, state.categories, startDate, endDate);
  const analysis = computeMonthlyAnalysis(state, monthStr);
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));

  const periodTxs = sortTransactionsNewest(
    state.transactions.filter((t) => t.date >= startDate && t.date <= endDate)
  );

  container.innerHTML = `
    <div class="print-header">
      <div>
        <h1>${escapeHTML(title || `Báo cáo tài chính ${formatMonthVN(monthStr)}`)}</h1>
        <div class="print-meta">Sổ Tài Chính — Ứng dụng Quản Lý Tài Chính Cá Nhân</div>
      </div>
      <div class="print-meta" style="text-align:right;">
        <div>Kỳ báo cáo: <strong>${formatDateVN(startDate)} – ${formatDateVN(endDate)}</strong></div>
        <div>Ngày xuất: ${formatDateVN(toDateStr())}</div>
      </div>
    </div>

    <div class="print-kpi-grid">
      <div class="print-kpi">
        <div class="print-kpi-label">Tổng tài sản các quỹ</div>
        <div class="print-kpi-value">${formatVND(fundState.totalBalance)}</div>
      </div>
      <div class="print-kpi">
        <div class="print-kpi-label">Tổng thu trong kỳ</div>
        <div class="print-kpi-value print-in">+${formatVND(summary.income)}</div>
      </div>
      <div class="print-kpi">
        <div class="print-kpi-label">Tổng chi trong kỳ</div>
        <div class="print-kpi-value print-out">-${formatVND(summary.expense)}</div>
      </div>
      <div class="print-kpi">
        <div class="print-kpi-label">Còn lại / Tỷ lệ tiết kiệm</div>
        <div class="print-kpi-value">${formatVND(summary.net, { signed: true })} (${summary.savingsRate !== null ? formatPercent(summary.savingsRate, 1) : '—'})</div>
      </div>
    </div>

    <div class="print-section">
      <h2>1. Nhận xét &amp; Đánh giá tự động</h2>
      <ul class="print-comment-list">
        ${analysis.comments.map((c) => `<li>${escapeHTML(c.text)}</li>`).join('')}
      </ul>
    </div>

    <div class="print-section">
      <h2>2. Tình trạng các quỹ tài chính</h2>
      <table class="print-table">
        <thead>
          <tr>
            <th>Tên quỹ</th>
            <th class="print-right">Số dư ban đầu</th>
            <th class="print-right">Tổng thu</th>
            <th class="print-right">Tổng chi</th>
            <th class="print-right">Số dư hiện tại</th>
          </tr>
        </thead>
        <tbody>
          ${fundState.list
            .map(
              (item) => `
                <tr>
                  <td>${escapeHTML(item.fund.name)}</td>
                  <td class="print-right">${formatVND(item.initialBalance)}</td>
                  <td class="print-right print-in">+${formatVND(item.income)}</td>
                  <td class="print-right print-out">-${formatVND(item.expense)}</td>
                  <td class="print-right"><strong>${formatVND(item.currentBalance)}</strong></td>
                </tr>
              `
            )
            .join('')}
        </tbody>
      </table>
    </div>

    ${
      summary.expenseBreakdown.length > 0
        ? `
          <div class="print-section">
            <h2>3. Phân bổ chi tiêu theo danh mục</h2>
            <table class="print-table">
              <thead>
                <tr>
                  <th>Danh mục</th>
                  <th class="print-right">Số tiền đã chi</th>
                  <th class="print-right">Tỷ trọng</th>
                </tr>
              </thead>
              <tbody>
                ${summary.expenseBreakdown
                  .map(
                    (b) => `
                      <tr>
                        <td>${escapeHTML(b.category.name)}</td>
                        <td class="print-right print-out">${formatVND(b.amount)}</td>
                        <td class="print-right">${formatPercent(b.percent, 1)}</td>
                      </tr>
                    `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        : ''
    }

    <div class="print-section">
      <h2>4. Chi tiết giao dịch trong kỳ (${periodTxs.length} giao dịch)</h2>
      ${
        periodTxs.length > 0
          ? `
            <table class="print-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Loại</th>
                  <th>Nội dung</th>
                  <th>Danh mục / Quỹ</th>
                  <th class="print-right">Số tiền</th>
                </tr>
              </thead>
              <tbody>
                ${periodTxs
                  .map((tx) => {
                    const typeLbl =
                      tx.type === 'income'
                        ? 'Thu'
                        : tx.type === 'expense'
                        ? 'Chi'
                        : tx.type === 'transfer'
                        ? 'Chuyển quỹ'
                        : 'Điều chỉnh';
                    const detail =
                      tx.type === 'transfer'
                        ? `${fundMap.get(tx.fromFundId)?.name || ''} → ${fundMap.get(tx.toFundId)?.name || ''}`
                        : `${catMap.get(tx.categoryId)?.name || 'Điều chỉnh'} (${fundMap.get(tx.fundId)?.name || ''})`;
                    const amtStr =
                      tx.type === 'income'
                        ? `+${formatVND(tx.amount)}`
                        : tx.type === 'expense'
                        ? `-${formatVND(tx.amount)}`
                        : formatVND(tx.amount, { signed: tx.type === 'adjustment' });
                    const cls = tx.type === 'income' ? 'print-in' : tx.type === 'expense' ? 'print-out' : '';
                    return `
                      <tr>
                        <td>${formatDateVN(tx.date)}</td>
                        <td>${typeLbl}</td>
                        <td>${escapeHTML(tx.title)}${tx.note ? ` — ${escapeHTML(tx.note)}` : ''}</td>
                        <td>${escapeHTML(detail)}</td>
                        <td class="print-right ${cls}">${amtStr}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          `
          : `<p style="font-size:9.5pt;color:#64748b;">Không có giao dịch phát sinh trong khoảng thời gian này.</p>`
      }
    </div>
  `;

  window.print();
}
