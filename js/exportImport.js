/**
 * Export & Import Module:
 * - Excel (.xlsx) export & smart import organized by user-named Funds
 * - Clean A4 PDF financial report
 * - Full JSON backup & restore
 */

import { APP_VERSION, COLOR_PALETTE } from './constants.js';
import { exportFullData } from './db.js';
import {
  computeFundBalances,
  computePeriodSummary,
  getFundDisplayName,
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

export function exportToExcel(state) {
  const XLSX = ensureXLSX();
  const wb = XLSX.utils.book_new();
  const fundState = computeFundBalances(state.funds, state.transactions);
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));

  // Sheet 1: Tong_Quan
  const overviewRows = [
    ['BÁO CÁO TÀI CHÍNH CÁ NHÂN — SỔ TÀI CHÍNH'],
    ['Ngày xuất báo cáo', formatDateVN(toDateStr())],
    ['Phiên bản', APP_VERSION],
    ['Tổng số dư các quỹ (VNĐ)', fundState.totalBalance],
    ['Số lượng quỹ lớn', fundState.parentList.length],
    ['Tổng số giao dịch', state.transactions.length],
    [],
    ['Tên quỹ', 'Thuộc quỹ lớn', 'Số tiền ban đầu / phân bổ (VNĐ)', 'Tổng thu (VNĐ)', 'Tổng chi (VNĐ)', 'Số dư hiện tại (VNĐ)']
  ];
  for (const p of fundState.parentList) {
    overviewRows.push([
      p.fund.name,
      '(Quỹ lớn)',
      p.initialBalance,
      p.groupIncome,
      p.groupExpense,
      p.groupBalance
    ]);
    for (const c of p.children) {
      overviewRows.push([
        `  ↳ ${c.fund.name}`,
        p.fund.name,
        c.allocated,
        c.income,
        c.expense,
        c.currentBalance
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(overviewRows), 'Tong_Quan');

  // Sheet 2: Giao_Dich (Income & Expense)
  const txRows = sortTransactionsNewest(
    state.transactions.filter((t) => t.type === 'income' || t.type === 'expense')
  ).map((tx) => ({
    'ID': tx.id,
    'Ngày': tx.date,
    'Giờ': tx.time || '',
    'Loại': tx.type === 'income' ? 'Thu' : 'Chi',
    'Quỹ': getFundDisplayName(fundMap.get(tx.fundId), fundMap),
    'Số tiền (VNĐ)': tx.amount,
    'Nội dung': tx.title || '',
    'Ghi chú': tx.note || tx.reason || ''
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      txRows.length
        ? txRows
        : [{ 'ID': '', 'Ngày': '', 'Giờ': '', 'Loại': '', 'Quỹ': '', 'Số tiền (VNĐ)': '', 'Nội dung': '', 'Ghi chú': '' }]
    ),
    'Giao_Dich'
  );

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
    'Ghi chú': tx.note || tx.reason || ''
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      moveRows.length
        ? moveRows
        : [{ 'ID': '', 'Ngày': '', 'Giờ': '', 'Loại': '', 'Số tiền (VNĐ)': '', 'Từ quỹ': '', 'Đến quỹ': '', 'Nội dung': '', 'Ghi chú': '' }]
    ),
    'Chuyen_Quy_Dieu_Chinh'
  );

  // Sheet 4: Quy_Tai_Chinh
  const fundRows = state.funds.map((f) => ({
    'ID': f.id,
    'ParentID': f.parentId || '',
    'Quỹ lớn': f.parentId ? (fundMap.get(f.parentId)?.name || '') : '',
    'Tên quỹ': f.name,
    'Số tiền ban đầu (VNĐ)': f.initialBalance || 0,
    'Hạn mức chi/tháng (VNĐ)': f.monthlyLimit || 0,
    'Ngày bắt đầu': f.startDate || toDateStr(),
    'Ghi chú': f.note || f.purpose || '',
    'Màu': f.color || '#0f766e'
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      fundRows.length
        ? fundRows
        : [{ 'ID': '', 'ParentID': '', 'Quỹ lớn': '', 'Tên quỹ': '', 'Số tiền ban đầu (VNĐ)': '', 'Hạn mức chi/tháng (VNĐ)': '', 'Ngày bắt đầu': '', 'Ghi chú': '', 'Màu': '' }]
    ),
    'Quy_Tai_Chinh'
  );

  XLSX.writeFile(wb, `SoTaiChinh_BaoCao_${toDateStr()}.xlsx`);
}

export function downloadExcelTemplate() {
  const XLSX = ensureXLSX();
  const wb = XLSX.utils.book_new();
  const sampleRows = [
    {
      'Ngày': toDateStr(),
      'Giờ': '08:30',
      'Loại': 'Thu',
      'Quỹ': 'Tên quỹ của bạn 1',
      'Số tiền (VNĐ)': 15000000,
      'Nội dung': 'Nhận lương tháng',
      'Ghi chú': 'Dòng mẫu — bạn có thể đổi tên quỹ tùy ý'
    },
    {
      'Ngày': toDateStr(),
      'Giờ': '12:00',
      'Loại': 'Chi',
      'Quỹ': 'Tên quỹ của bạn 2',
      'Số tiền (VNĐ)': 50000,
      'Nội dung': 'Ăn trưa',
      'Ghi chú': ''
    }
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sampleRows), 'Giao_Dich');
  XLSX.writeFile(wb, 'SoTaiChinh_Mau_Nhap_Excel.xlsx');
}

function normalizeExcelDate(val) {
  if (!val) return '';
  if (typeof val === 'number') {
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

export async function parseExcelImportFile(file, existingState) {
  const XLSX = ensureXLSX();
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const funds = [];
  const fundByName = new Map();
  const fundById = new Map();

  for (const f of existingState.funds) {
    fundById.set(f.id, f);
    fundByName.set(f.name.trim().toLowerCase(), f);
  }

  const ensureFund = (nameOrId, rawRow = null) => {
    const key = String(nameOrId || '').trim();
    if (!key) {
      if (existingState.funds[0]) return existingState.funds[0];
      if (funds[0]) return funds[0];
      return ensureFund('Quỹ chính');
    }
    if (fundById.has(key)) return fundById.get(key);
    const byName = fundByName.get(key.toLowerCase());
    if (byName) return byName;

    const colorIdx = (existingState.funds.length + funds.length) % COLOR_PALETTE.length;
    const created = {
      id: (rawRow && rawRow['ID']) || generateId('fund'),
      parentId: (rawRow && rawRow['ParentID']) || null,
      name: key,
      initialBalance: parseVND(rawRow ? rawRow['Số tiền ban đầu (VNĐ)'] : 0, true),
      monthlyLimit: Math.max(0, parseVND(rawRow ? rawRow['Hạn mức chi/tháng (VNĐ)'] : 0, false)),
      startDate: normalizeExcelDate(rawRow && rawRow['Ngày bắt đầu']) || toDateStr(),
      note: String((rawRow && (rawRow['Ghi chú'] || rawRow['Mục đích'])) || '').trim(),
      color: (rawRow && rawRow['Màu']) || COLOR_PALETTE[colorIdx],
      icon: 'wallet',
      createdAt: new Date().toISOString()
    };
    funds.push(created);
    fundById.set(created.id, created);
    fundByName.set(created.name.toLowerCase(), created);
    return created;
  };

  if (wb.SheetNames.includes('Quy_Tai_Chinh')) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets['Quy_Tai_Chinh']);
    for (const r of rows) {
      if (!r['Tên quỹ']) continue;
      const colorIdx = (existingState.funds.length + funds.length) % COLOR_PALETTE.length;
      const created = {
        id: r['ID'] || generateId(r['ParentID'] ? 'subfund' : 'fund'),
        parentId: r['ParentID'] || null,
        name: String(r['Tên quỹ']).trim(),
        initialBalance: parseVND(r['Số tiền ban đầu (VNĐ)'] ?? 0, true),
        monthlyLimit: Math.max(0, parseVND(r['Hạn mức chi/tháng (VNĐ)'] ?? 0, false)),
        startDate: normalizeExcelDate(r['Ngày bắt đầu']) || toDateStr(),
        note: String(r['Ghi chú'] || r['Mục đích'] || '').trim(),
        color: r['Màu'] || COLOR_PALETTE[colorIdx],
        icon: 'wallet',
        createdAt: new Date().toISOString()
      };
      funds.push(created);
      fundById.set(created.id, created);
      fundByName.set(created.name.toLowerCase(), created);
    }
    // Also map "Parent › Sub" display names for easy lookup when parsing transactions
    for (const f of funds) {
      if (f.parentId && fundById.has(f.parentId)) {
        const p = fundById.get(f.parentId);
        fundByName.set(`${p.name} › ${f.name}`.toLowerCase(), f);
      }
    }
  }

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
      const fund = ensureFund(r['Quỹ'] || r['Quy'] || r['Fund'] || r['Danh mục']);

      transactions.push({
        id: r['ID'] || generateId('tx'),
        type,
        date,
        time: String(r['Giờ'] || '').trim().slice(0, 5),
        amount,
        fundId: fund.id,
        fromFundId: null,
        toFundId: null,
        categoryId: null,
        title: String(r['Nội dung'] || r['Noi dung'] || fund.name).trim(),
        note: String(r['Ghi chú'] || r['Lý do / Nguồn thu'] || '').trim(),
        createdAt: new Date().toISOString()
      });
    }
  }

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
          title: String(r['Nội dung'] || `Chuyển ${fromF.name} → ${toF.name}`).trim(),
          note: String(r['Ghi chú'] || r['Lý do'] || '').trim(),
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
          note: String(r['Ghi chú'] || r['Lý do'] || '').trim(),
          createdAt: new Date().toISOString()
        });
      }
    }
  }

  const finalFunds = funds.length > 0 ? funds : existingState.funds;

  return {
    app: 'SoTaiChinh-QLCT',
    appVersion: APP_VERSION,
    importedFromExcel: true,
    data: {
      funds: finalFunds,
      categories: [],
      transactions,
      budgets: []
    }
  };
}

export async function exportJSONBackup() {
  const payload = await exportFullData();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, `SoTaiChinh_SaoLuu_${toDateStr()}.json`);
  return payload;
}

export function exportPDFReport(state, { title, startDate, endDate, monthStr = toMonthStr() } = {}) {
  const container = document.getElementById('print-report-root');
  if (!container) return;

  const fundState = computeFundBalances(state.funds, state.transactions);
  const summary = computePeriodSummary(state.transactions, state.funds, startDate, endDate);
  const analysis = computeMonthlyAnalysis(state, monthStr);
  const fundMap = new Map(state.funds.map((f) => [f.id, f]));

  const periodTxs = sortTransactionsNewest(
    state.transactions.filter((t) => t.date >= startDate && t.date <= endDate)
  );

  container.innerHTML = `
    <div class="print-header">
      <div>
        <h1>${escapeHTML(title || `Báo cáo tài chính ${formatMonthVN(monthStr)}`)}</h1>
        <div class="print-meta">Sổ Tài Chính — Quản lý theo quỹ cá nhân</div>
      </div>
      <div class="print-meta" style="text-align:right;">
        <div>Kỳ: <strong>${formatDateVN(startDate)} – ${formatDateVN(endDate)}</strong></div>
        <div>Ngày xuất: ${formatDateVN(toDateStr())}</div>
      </div>
    </div>

    <div class="print-kpi-grid">
      <div class="print-kpi">
        <div class="print-kpi-label">Tổng số dư các quỹ</div>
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
        <div class="print-kpi-label">Chênh lệch</div>
        <div class="print-kpi-value">${formatVND(summary.net, { signed: true })}</div>
      </div>
    </div>

    <div class="print-section">
      <h2>1. Tóm tắt đánh giá</h2>
      <ul class="print-comment-list">
        ${analysis.comments.map((c) => `<li>${escapeHTML(c.text)}</li>`).join('')}
      </ul>
    </div>

    <div class="print-section">
      <h2>2. Tình trạng các quỹ</h2>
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
          ${fundState.parentList
            .map(
              (p) => `
                <tr>
                  <td><strong>${escapeHTML(p.fund.name)}</strong></td>
                  <td class="print-right">${formatVND(p.initialBalance)}</td>
                  <td class="print-right print-in">+${formatVND(p.groupIncome)}</td>
                  <td class="print-right print-out">-${formatVND(p.groupExpense)}</td>
                  <td class="print-right"><strong>${formatVND(p.groupBalance)}</strong></td>
                </tr>
                ${p.children
                  .map(
                    (c) => `
                      <tr>
                        <td style="padding-left:20px;">↳ ${escapeHTML(c.fund.name)}</td>
                        <td class="print-right">${formatVND(c.allocated)}</td>
                        <td class="print-right print-in">+${formatVND(c.income)}</td>
                        <td class="print-right print-out">-${formatVND(c.expense)}</td>
                        <td class="print-right">${formatVND(c.currentBalance)}</td>
                      </tr>
                    `
                  )
                  .join('')}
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
            <h2>3. Phân bổ chi tiêu theo quỹ</h2>
            <table class="print-table">
              <thead>
                <tr>
                  <th>Quỹ</th>
                  <th class="print-right">Đã chi</th>
                  <th class="print-right">Tỷ trọng</th>
                </tr>
              </thead>
              <tbody>
                ${summary.expenseBreakdown
                  .map(
                    (b) => `
                      <tr>
                        <td>${escapeHTML(b.fund.displayName || b.fund.name)}</td>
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
      <h2>4. Chi tiết giao dịch (${periodTxs.length} giao dịch)</h2>
      ${
        periodTxs.length > 0
          ? `
            <table class="print-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Loại</th>
                  <th>Nội dung</th>
                  <th>Quỹ</th>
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
                        ? `${getFundDisplayName(fundMap.get(tx.fromFundId), fundMap)} → ${getFundDisplayName(fundMap.get(tx.toFundId), fundMap)}`
                        : getFundDisplayName(fundMap.get(tx.fundId), fundMap);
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
          : `<p style="font-size:9.5pt;color:#64748b;">Không có giao dịch phát sinh trong kỳ này.</p>`
      }
    </div>
  `;

  window.print();
}
