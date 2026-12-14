import { state } from '../store.js';
import { renderCalendarWidget } from '../components/calendarWidget.js';
import { openDayDetailModal } from '../components/dayDetailModal.js';
import { icon } from '../icons.js';
import { toDateStr, toMonthStr } from '../utils.js';

export function renderCalendarView(root) {
  const monthStr = state.ui.calendarMonth || toMonthStr();
  const fundId = state.ui.calendarFundId || 'all';

  root.innerHTML = `
    <div class="section-stack">
      <div class="row-between">
        <div class="text-muted" style="font-size:13.5px;">Nhấn vào từng ngày để xem hoặc ghi thu – chi</div>
        <button type="button" class="btn btn-primary btn-sm" id="cal-open-today-card">
          ${icon('plus', 15)} Hôm nay
        </button>
      </div>

      <div id="main-calendar-slot"></div>
    </div>
  `;

  renderCalendarWidget({
    container: root.querySelector('#main-calendar-slot'),
    funds: state.funds,
    transactions: state.transactions,
    monthStr,
    fundId,
    showFundFilter: true,
    onChangeMonth: (nextMonth) => {
      state.ui.calendarMonth = nextMonth;
      renderCalendarView(root);
    },
    onChangeFund: (nextFundId) => {
      state.ui.calendarFundId = nextFundId;
      renderCalendarView(root);
    }
  });

  root.querySelector('#cal-open-today-card')?.addEventListener('click', () => {
    openDayDetailModal(toDateStr(), fundId);
  });
}
