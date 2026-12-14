/**
 * Utility helpers: strict integer VND math, date calculations, escaping.
 */

export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Parse user input into an exact integer VND value.
 * Strips separators (., space, comma, ₫, đ) to prevent floating-point drift.
 */
export function parseVND(input, allowNegative = false) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    const rounded = Math.round(input);
    return allowNegative ? rounded : Math.max(0, rounded);
  }
  const raw = String(input ?? '').trim();
  if (!raw) return 0;
  const isNeg = allowNegative && raw.startsWith('-');
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const val = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(val)) {
    throw new Error('Số tiền vượt quá giới hạn cho phép.');
  }
  return isNeg ? -val : val;
}

/**
 * Format integer VND with Vietnamese dot separators.
 */
export function formatVND(amount, { showSymbol = true, signed = false } = {}) {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString('vi-VN');
  const sign = n < 0 ? '-' : (signed && n > 0 ? '+' : '');
  return showSymbol ? `${sign}${formatted} ₫` : `${sign}${formatted}`;
}

/**
 * Compact VND formatter for chart axes & small calendar pills (e.g. 15tr, 250k).
 */
export function formatCompactVND(amount) {
  const n = Math.round(Number(amount) || 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const v = (abs / 1_000_000_000).toFixed(abs % 1_000_000_000 === 0 ? 0 : 1).replace('.', ',');
    return `${sign}${v}tỷ`;
  }
  if (abs >= 1_000_000) {
    const v = (abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 1).replace('.', ',');
    return `${sign}${v}tr`;
  }
  if (abs >= 1_000) {
    const v = (abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 0);
    return `${sign}${v}k`;
  }
  return `${sign}${abs}`;
}

export function formatInputDigits(raw) {
  const str = String(raw ?? '');
  const isNeg = str.trim().startsWith('-');
  const digits = str.replace(/[^\d]/g, '');
  if (!digits) return isNeg ? '-' : '';
  const num = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(num)) return digits;
  return `${isNeg ? '-' : ''}${num.toLocaleString('vi-VN')}`;
}

export function formatPercent(ratio, digits = 1) {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  return `${ratio.toFixed(digits).replace('.', ',')}%`;
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --- Date helpers (local timezone YYYY-MM-DD) ---

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toMonthStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function toTimeStr(date = new Date()) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function isValidDateStr(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseDateStr(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateVN(dateStr) {
  if (!isValidDateStr(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateLongVN(dateStr) {
  if (!isValidDateStr(dateStr)) return dateStr || '';
  const dt = parseDateStr(dateStr);
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${days[dt.getDay()]}, ngày ${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
}

export function formatMonthVN(monthStr) {
  const [y, m] = String(monthStr).split('-').map(Number);
  return `Tháng ${m}/${y}`;
}

export function getDaysInMonth(year, month1Based) {
  return new Date(year, month1Based, 0).getDate();
}

export function getMonthRange(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const lastDay = getDaysInMonth(y, m);
  return {
    start: `${y}-${pad2(m)}-01`,
    end: `${y}-${pad2(m)}-${pad2(lastDay)}`
  };
}

export function getPrevMonthStr(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 2, 1);
  return toMonthStr(dt);
}

export function getNextMonthStr(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m, 1);
  return toMonthStr(dt);
}

export function getWeekRange(refDateStr = toDateStr()) {
  const dt = parseDateStr(refDateStr);
  const day = dt.getDay(); // 0 Sun .. 6 Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return { start: toDateStr(mon), end: toDateStr(sun) };
}

export function getQuarterRange(year, quarter) {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = getDaysInMonth(year, endMonth);
  return {
    start: `${year}-${pad2(startMonth)}-01`,
    end: `${year}-${pad2(endMonth)}-${pad2(lastDay)}`
  };
}

export function getYearRange(year) {
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`
  };
}

export function daysBetweenInclusive(startStr, endStr) {
  const a = parseDateStr(startStr);
  const b = parseDateStr(endStr);
  const ms = b.getTime() - a.getTime();
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

export function debounce(fn, wait = 200) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 500);
}
