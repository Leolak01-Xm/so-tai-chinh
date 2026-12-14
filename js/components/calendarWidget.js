import { computeMonthCalendarData } from '../financeEngine.js';
import { icon } from '../icons.js';
import {
  escapeHTML,
  formatCompactVND,
  formatVND,
  formatMonthVN,
  getNextMonthStr,
  getPrevMonthStr,
  toDateStr,
  toMonthStr
} from '../utils.js';
import { openDayDetailModal } from './dayDetailModal.js';

/**
 * Reusable Monthly Calendar Widget (works globally for All Funds or scoped to one Fund).
 */
export function renderCalendarWidget({
  container,
  funds,
  transactions,
  monthStr,
  fundId = 'all',
  showFundFilter = true,
  onChangeMonth,
  onChangeFund
}) {
  const [year, month] = monthStr.split('-').map(Number);
  const cal = computeMonthCalendarData(funds, transactions, year, month, fundId);
  const todayStr = toDateStr();

  // Monday-first weekday offset (0 = Mon .. 6 = Sun)
  const firstDow = new Date(year, month - 1, 1).getDay();
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;

  const blankCells = Array.from({ length: leadingBlanks }, () => `<div class="cal-cell cal-cell-empty"></div>`).join('');

  const dayCells = cal.days
    .map((d) => {
      const isToday = d.date === todayStr;
      const hasIn = d.income > 0;
      const hasOut = d.expense > 0;
      const hasOther = d.transferIn > 0 || d.transferOut > 0 || d.adjustment !== 0;

      let stateClass = '';
      if (isToday) stateClass = 'cal-cell-today';
      else if (hasIn && hasOut) stateClass = 'cal-cell-has-both';
      else if (hasIn) stateClass = 'cal-cell-has-income';
      else if (hasOut) stateClass = 'cal-cell-has-expense';

      const dots = [
        hasIn ? '<span class="cal-dot" style="background:var(--income)"></span>' : '',
        hasOut ? '<span class="cal-dot" style="background:var(--expense)"></span>' : '',
        hasOther ? '<span class="cal-dot" style="background:var(--transfer)"></span>' : ''
      ].join('');

      return `
        <button type="button" class="cal-cell ${stateClass}" data-cal-date="${d.date}" title="Ngày ${d.day}/${month}/${year} — Nhấn để xem hoặc ghi thu chi">
          <div class="cal-cell-top">
            <span class="cal-day-num">${d.day}</span>
            <span class="cal-dot-row">${dots}</span>
          </div>
          <div class="cal-cell-amounts tabular-nums">
            ${hasIn ? `<span class="cal-amt-in">+${formatCompactVND(d.income)}</span>` : ''}
            ${hasOut ? `<span class="cal-amt-out">-${formatCompactVND(d.expense)}</span>` : ''}
            ${d.count > 0 ? `<span class="cal-amt-bal">Dư ${formatCompactVND(d.endingBalance)}</span>` : ''}
          </div>
        </button>
      `;
    })
    .join('');

  const parents = funds.filter((f) => !f.parentId);
  const groupedOptionsHTML = parents
    .map((p) => {
      const subs = funds.filter((f) => f.parentId === p.id);
      if (subs.length === 0) {
        return `<option value="${p.id}" ${fundId === p.id ? 'selected' : ''}>${escapeHTML(p.name)}</option>`;
      }
      return `
        <optgroup label="${escapeHTML(p.name)}">
          <option value="${p.id}" ${fundId === p.id ? 'selected' : ''}>${escapeHTML(p.name)} (cả nhóm)</option>
          ${subs.map((s) => `<option value="${s.id}" ${fundId === s.id ? 'selected' : ''}>↳ ${escapeHTML(s.name)}</option>`).join('')}
        </optgroup>
      `;
    })
    .join('');

  const fundFilterHTML = showFundFilter
    ? `
      <select class="select" id="cal-fund-select" style="width:auto;min-width:180px;">
        <option value="all" ${fundId === 'all' ? 'selected' : ''}>Tất cả các quỹ</option>
        ${groupedOptionsHTML}
      </select>
    `
    : '';

  container.innerHTML = `
    <div class="card">
      <div class="calendar-header">
        <div class="calendar-nav">
          <button type="button" class="icon-btn" id="cal-prev-btn" title="Tháng trước">${icon('chevronLeft', 18)}</button>
          <input type="month" class="input" id="cal-month-input" value="${monthStr}" style="width:auto;font-weight:700;" aria-label="Chọn tháng và năm" />
          <button type="button" class="icon-btn" id="cal-next-btn" title="Tháng sau">${icon('chevronRight', 18)}</button>
          <button type="button" class="btn btn-outline btn-sm" id="cal-today-btn">Hôm nay</button>
        </div>
        <div class="row-wrap">
          ${fundFilterHTML}
        </div>
      </div>

      <div class="grid grid-4 grid-2-mobile" style="margin-bottom:14px;gap:8px;">
        <div class="kpi-card" style="padding:11px 13px;">
          <span class="kpi-label">Tổng thu ${formatMonthVN(monthStr)}</span>
          <span class="font-bold tabular-nums text-income" style="font-size:16px;">+${formatVND(cal.monthIncome)}</span>
        </div>
        <div class="kpi-card" style="padding:11px 13px;">
          <span class="kpi-label">Tổng chi ${formatMonthVN(monthStr)}</span>
          <span class="font-bold tabular-nums text-expense" style="font-size:16px;">-${formatVND(cal.monthExpense)}</span>
        </div>
        <div class="kpi-card" style="padding:11px 13px;">
          <span class="kpi-label">Chênh lệch tháng</span>
          <span class="font-bold tabular-nums ${cal.monthNet >= 0 ? 'text-income' : 'text-expense'}" style="font-size:16px;">${formatVND(cal.monthNet, { signed: true })}</span>
        </div>
        <div class="kpi-card" style="padding:11px 13px;">
          <span class="kpi-label">Số dư cuối tháng</span>
          <span class="font-bold tabular-nums text-primary" style="font-size:16px;">${formatVND(cal.endingBalance)}</span>
        </div>
      </div>

      <div class="calendar-weekdays">
        <div class="calendar-weekday">T2</div>
        <div class="calendar-weekday">T3</div>
        <div class="calendar-weekday">T4</div>
        <div class="calendar-weekday">T5</div>
        <div class="calendar-weekday">T6</div>
        <div class="calendar-weekday">T7</div>
        <div class="calendar-weekday">CN</div>
      </div>

      <div class="calendar-grid">
        ${blankCells}
        ${dayCells}
      </div>

      <div class="row-wrap" style="margin-top:12px;font-size:12px;color:var(--text-muted);justify-content:space-between;">
        <div class="row-wrap" style="gap:14px;">
          <span class="row-wrap" style="gap:5px;"><span class="cal-dot" style="background:var(--income)"></span> Có thu nhập</span>
          <span class="row-wrap" style="gap:5px;"><span class="cal-dot" style="background:var(--expense)"></span> Có chi tiêu</span>
          <span class="row-wrap" style="gap:5px;"><span class="cal-dot" style="background:var(--transfer)"></span> Chuyển quỹ / Điều chỉnh</span>
        </div>
        <span>Nhấn vào từng thẻ ngày để ghi hoặc xem chi tiết thu – chi</span>
      </div>
    </div>
  `;

  container.querySelector('#cal-prev-btn')?.addEventListener('click', () => onChangeMonth(getPrevMonthStr(monthStr)));
  container.querySelector('#cal-next-btn')?.addEventListener('click', () => onChangeMonth(getNextMonthStr(monthStr)));
  container.querySelector('#cal-today-btn')?.addEventListener('click', () => onChangeMonth(toMonthStr()));
  container.querySelector('#cal-month-input')?.addEventListener('change', (e) => {
    if (e.target.value) onChangeMonth(e.target.value);
  });
  container.querySelector('#cal-fund-select')?.addEventListener('change', (e) => {
    if (onChangeFund) onChangeFund(e.target.value);
  });

  container.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openDayDetailModal(btn.dataset.calDate, fundId);
    });
  });
}
