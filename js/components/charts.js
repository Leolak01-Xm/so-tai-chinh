/**
 * Chart.js wrappers with full Light/Dark theme awareness and Vietnamese VND formatting.
 */

import { formatVND, formatCompactVND, formatDateVN } from '../utils.js';

const chartRegistry = new Map();

export function destroyAllCharts() {
  for (const ch of chartRegistry.values()) {
    try { ch.destroy(); } catch {}
  }
  chartRegistry.clear();
}

function getThemeColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    text: isDark ? '#cbd5e1' : '#475569',
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(148, 163, 184, 0.22)',
    tooltipBg: isDark ? '#1e293b' : '#0f172a',
    income: isDark ? '#34d399' : '#059669',
    expense: isDark ? '#fb7185' : '#e11d48',
    primary: isDark ? '#14b8a6' : '#0f766e',
    primaryFill: isDark ? 'rgba(20, 184, 166, 0.16)' : 'rgba(15, 118, 110, 0.12)',
    budget: isDark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(148, 163, 184, 0.45)',
    warning: isDark ? '#fbbf24' : '#d97706'
  };
}

function registerChart(canvasId, config) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || typeof window.Chart === 'undefined') return null;

  if (chartRegistry.has(canvasId)) {
    try { chartRegistry.get(canvasId).destroy(); } catch {}
    chartRegistry.delete(canvasId);
  }
  const instance = new window.Chart(canvas, config);
  chartRegistry.set(canvasId, instance);
  return instance;
}

/**
 * 1. Doughnut Chart: Expense Share by User-Named Fund
 */
export function renderExpenseDoughnut(canvasId, breakdown) {
  const theme = getThemeColors();
  const top = breakdown.slice(0, 7);
  const rest = breakdown.slice(7);
  const labels = top.map((b) => b.fund.displayName || b.fund.name);
  const data = top.map((b) => b.amount);
  const colors = top.map((b) => b.fund.color || '#64748b');

  if (rest.length > 0) {
    labels.push('Quỹ khác');
    data.push(rest.reduce((s, r) => s + r.amount, 0));
    colors.push('#94a3b8');
  }

  const total = data.reduce((s, v) => s + v, 0);

  return registerChart(canvasId, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: document.documentElement.getAttribute('data-theme') === 'dark' ? '#111827' : '#ffffff',
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: theme.text, boxWidth: 11, padding: 12, font: { size: 12 } }
        },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          callbacks: {
            label: (ctx) => {
              const val = ctx.parsed || 0;
              const pct = total > 0 ? ((val / total) * 100).toFixed(1).replace('.', ',') : '0';
              return ` ${ctx.label}: ${formatVND(val)} (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

/**
 * 2. Bar Chart: Income vs Expense comparison (Monthly / Quarterly / Yearly)
 */
export function renderIncomeExpenseBar(canvasId, series, labelKey = 'label') {
  const theme = getThemeColors();
  return registerChart(canvasId, {
    type: 'bar',
    data: {
      labels: series.map((s) => s[labelKey]),
      datasets: [
        {
          label: 'Thu nhập',
          data: series.map((s) => s.income),
          backgroundColor: theme.income,
          borderRadius: 6,
          maxBarThickness: 28
        },
        {
          label: 'Chi tiêu',
          data: series.map((s) => s.expense),
          backgroundColor: theme.expense,
          borderRadius: 6,
          maxBarThickness: 28
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: theme.text, font: { size: 11.5 } }
        },
        y: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: {
            color: theme.text,
            font: { size: 11 },
            callback: (v) => formatCompactVND(v)
          }
        }
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { color: theme.text, boxWidth: 11, font: { size: 12 } }
        },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatVND(ctx.parsed.y)}`
          }
        }
      }
    }
  });
}

/**
 * 3. Line Chart: Balance evolution over time
 */
export function renderBalanceLine(canvasId, points) {
  const theme = getThemeColors();
  return registerChart(canvasId, {
    type: 'line',
    data: {
      labels: points.map((p) => formatDateVN(p.date).slice(0, 5)),
      datasets: [{
        label: 'Số dư',
        data: points.map((p) => p.balance),
        borderColor: theme.primary,
        backgroundColor: theme.primaryFill,
        fill: true,
        tension: 0.25,
        pointRadius: points.length > 25 ? 2 : 3.5,
        pointHoverRadius: 5,
        borderWidth: 2.5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: theme.text, maxTicksLimit: 8, font: { size: 11 } }
        },
        y: {
          grid: { color: theme.grid },
          ticks: {
            color: theme.text,
            font: { size: 11 },
            callback: (v) => formatCompactVND(v)
          }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          callbacks: {
            title: (items) => {
              const idx = items[0]?.dataIndex ?? 0;
              return points[idx] ? `Ngày ${formatDateVN(points[idx].date)}` : '';
            },
            label: (ctx) => ` Số dư: ${formatVND(ctx.parsed.y)}`
          }
        }
      }
    }
  });
}

/**
 * 4. Horizontal Bar Chart: Spending Comparison across User-Named Funds
 */
export function renderFundComparisonBar(canvasId, breakdown) {
  const theme = getThemeColors();
  const top = breakdown.slice(0, 8);
  return registerChart(canvasId, {
    type: 'bar',
    data: {
      labels: top.map((b) => b.fund.displayName || b.fund.name),
      datasets: [{
        label: 'Đã chi',
        data: top.map((b) => b.amount),
        backgroundColor: top.map((b) => b.fund.color || theme.primary),
        borderRadius: 6,
        maxBarThickness: 24
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: {
            color: theme.text,
            font: { size: 11 },
            callback: (v) => formatCompactVND(v)
          }
        },
        y: {
          grid: { display: false },
          ticks: { color: theme.text, font: { size: 12 } }
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          callbacks: {
            label: (ctx) => ` Chi tiêu: ${formatVND(ctx.parsed.x)}`
          }
        }
      }
    }
  });
}

/**
 * 5. Grouped Bar Chart: Actual Spending vs Monthly Limit per Fund
 */
export function renderFundLimitBar(canvasId, limitItems) {
  const theme = getThemeColors();
  return registerChart(canvasId, {
    type: 'bar',
    data: {
      labels: limitItems.map((i) => i.fund.displayName || i.fund.name),
      datasets: [
        {
          label: 'Hạn mức tháng',
          data: limitItems.map((i) => i.limit),
          backgroundColor: theme.budget,
          borderRadius: 6,
          maxBarThickness: 26
        },
        {
          label: 'Thực chi',
          data: limitItems.map((i) => i.spent),
          backgroundColor: limitItems.map((i) =>
            i.status === 'exceeded' ? theme.expense :
            i.status === 'warning' ? theme.warning : theme.primary
          ),
          borderRadius: 6,
          maxBarThickness: 26
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: theme.text, font: { size: 11.5 } }
        },
        y: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: {
            color: theme.text,
            font: { size: 11 },
            callback: (v) => formatCompactVND(v)
          }
        }
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { color: theme.text, boxWidth: 11, font: { size: 12 } }
        },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatVND(ctx.parsed.y)}`
          }
        }
      }
    }
  });
}
