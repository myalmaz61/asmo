/* ============================================================
   app-charts.js — V45

   Съдържа:
   - Топ 5 категории (V23)
   - Бюджет секция (месечен Z) — V39: винаги рендерира бар + hint
   - Графики (SVG): седмична, месечна, по дни
   - Текстови отчети: седмичен, месечен, TSV таблица

   Зарежда се ПРЕДИ app.js в index.html.

   V45: A1 — net === 0 → сив бар в седмичната графика.
   ============================================================ */

/* --- V23: Топ 5 категории --- */
function topCategoriesForMonth(y, m) {
  const totals = {};
  let grandTotal = 0;
  state.transactions.forEach(t => {
    if (t.type !== 'expense') return;
    const d = parseDate(t.date);
    if (d.getFullYear() !== y || d.getMonth() !== m) return;
    const cat = (t.category || '').trim() || 'Без категория';
    totals[cat] = (totals[cat] || 0) + t.amount;
    grandTotal += t.amount;
  });
  const arr = Object.entries(totals)
    .map(([category, amount]) => ({
      category,
      amount,
      pct: grandTotal > 0 ? (amount / grandTotal) * 100 : 0
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
  return { items: arr, total: grandTotal };
}

function renderTopCategories(y, m) {
  const { items, total } = topCategoriesForMonth(y, m);
  if (!items.length) {
    return `<div class="chart-wrap"><div class="chart-title">Топ 5 категории (разходи)</div><div class="empty">Няма разходи за този месец</div></div>`;
  }
  const rows = items.map((it, i) => {
    const pctStr = Math.round(it.pct) + '%';
    const width = Math.min(100, Math.max(0, it.pct));
    return `<div class="top-cat-row">
      <div class="top-cat-num">${i + 1}</div>
      <div class="top-cat-name">${escapeHtml(it.category)}</div>
      <div class="top-cat-amount">${fmtGBP(it.amount)}</div>
      <div class="top-cat-bar"><div class="top-cat-fill" style="width:${width.toFixed(1)}%"></div></div>
      <div class="top-cat-pct">${pctStr}</div>
    </div>`;
  }).join('');
  return `<div class="chart-wrap">
    <div class="chart-title">Топ 5 категории (разходи)</div>
    <div class="top-cat-list">${rows}</div>
    <div class="top-cat-total">Общо: <strong>${fmtGBP(total)}</strong></div>
  </div>`;
}

/* --- Budget section (V39: винаги рендерира бар + hint, за inline update) --- */
function renderBudgetSection(y, m, s) {
  const expBudget = getBudget(y, m, 'expense');
  const hasAny = expBudget > 0;

  let pct = 0, color = '', text = '';
  if (hasAny) {
    pct = Math.min(100, (s.expense / expBudget) * 100);
    const over = s.expense > expBudget;
    const warn = !over && s.expense > expBudget * 0.8;
    color = over ? 'var(--expense,#dc2626)' : warn ? '#d97706' : 'var(--income,#16a34a)';
    text = over ? `Над бюджет с ${fmtGBP(s.expense - expBudget)}` : `Остават ${fmtGBP(expBudget - s.expense)}`;
  }

  function budgetInput(type, val, label) {
    return `<label style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:4px">
      <span>${label}</span>
      <span style="display:flex;align-items:center">£<input type="number" step="0.01" min="0" inputmode="decimal" data-budget="${type}" data-y="${y}" data-m="${m}" value="${val || ''}" placeholder="0" style="width:90px;margin-left:4px;padding:4px 8px;border-radius:6px;border:1px solid var(--border,#d0d7de);background:var(--input-bg,#fafafa);color:inherit;font-size:13px;text-align:right"></span>
    </label>`;
  }

  return `<div class="budget-section">
    <h3>Бюджет за ${MONTHS[m]} ${y}</h3>
    <div style="display:grid;gap:10px">
      <div>
        ${budgetInput('expense', expBudget, 'Разходи')}
        <div style="margin-top:6px">
          <div style="height:8px;background:var(--border,#e5e7eb);border-radius:4px;overflow:hidden">
            <div class="budget-bar-fill" style="height:100%;width:${pct}%;background:${color};transition:width 0.2s"></div>
          </div>
          <div class="budget-bar-text" style="font-size:11px;margin-top:2px;color:${color};font-weight:600">${text}</div>
        </div>
      </div>
    </div>
    <div class="report-note budget-empty-hint" style="margin-top:8px;${hasAny ? 'display:none' : ''}">Задай бюджет, за да видиш колко остава до края на месеца. Сравнява се с реалните разходи (вкл. сметки) и разпределените ръчни разходи.</div>
  </div>`;
}

/* --- Text report generators --- */
function generateWeekReportText(start) {
  const end = addDays(start, 6);
  const s = weekSummary(start);
  const lines = [];
  lines.push(`📊 Седмичен отчет · ${formatWeekLabel(start, end)}`);
  lines.push('');
  lines.push(`💵 Приходи: ${fmtGBP(s.income)}`);
  lines.push(`💸 Разходи: −${fmtGBP(s.expense)}`);
  lines.push('━━━━━━━━━━━━━━━');
  lines.push(`📈 Резултат: ${s.net >= 0 ? '+' : ''}${fmtGBP(s.net)}`);

  const daysWithData = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    const ds = ymd(d);
    const sum = daySummary(ds);
    const isMonday = d.getDay() === 1;
    const hasData = sum.income > 0.005 || sum.expense > 0.005 || sum.rawExpense > 0.005;
    if (!hasData && !isMonday) continue;
    daysWithData.push({ d, sum, isMonday, hasData });
  }

  if (daysWithData.length) {
    lines.push('');
    lines.push('По дни:');
    daysWithData.forEach(({ d, sum, isMonday, hasData }) => {
      const dayName = DAYS_SHORT[d.getDay()];
      const dateStr = `${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`;
      if (!hasData && isMonday) {
        lines.push(`  ${dayName} ${dateStr} — почивка`);
        return;
      }
      const parts = [];
      if (sum.income > 0.005) parts.push(`+${fmtGBP(sum.income)}`);
      if (sum.expense > 0.005) parts.push(`−${fmtGBP(sum.expense)}`);
      if (isMonday && sum.rawExpense > 0.005) {
        parts.push(`(въведени: ${fmtGBP(sum.rawExpense)} → вт–нд)`);
      }
      if (sum.income > 0.005 || sum.expense > 0.005) {
        parts.push(`=${fmtGBP(sum.net)}`);
      }
      lines.push(`  ${dayName} ${dateStr}  ${parts.join('  ')}`);
    });
  }

  return lines.join('\n');
}

function generateMonthReportText(y, m) {
  const s = monthSummary(y, m);
  const lines = [];
  lines.push(`📊 Месечен отчет · ${MONTHS[m]} ${y}`);
  lines.push('');
  lines.push(`💵 Приходи: ${fmtGBP(s.income)}`);
  lines.push(`💸 Разходи: −${fmtGBP(s.expense)}`);
  lines.push('━━━━━━━━━━━━━━━');
  lines.push(`📈 Резултат: ${s.net >= 0 ? '+' : ''}${fmtGBP(s.net)}`);

  const activeBills = state.bills.filter(b => billAmountForMonth(b, y, m) > 0);
  if (activeBills.length) {
    lines.push('');
    lines.push('Сметки:');
    activeBills.forEach(b => {
      lines.push(`  • ${b.name}: ${fmtGBP(billAmountForMonth(b, y, m))}`);
    });
  }

  const expBudget = getBudget(y, m, 'expense');
  if (expBudget > 0) {
    lines.push('');
    lines.push('Бюджет:');
    const over = s.expense > expBudget;
    const pct = Math.round((s.expense / expBudget) * 100);
    const status = over
      ? `над бюджет с ${fmtGBP(s.expense - expBudget)}`
      : `остават ${fmtGBP(expBudget - s.expense)}`;
    lines.push(`  • Разходи: ${fmtGBP(s.expense)} / ${fmtGBP(expBudget)} (${pct}%) — ${status}`);
  }

  return lines.join('\n');
}

/* --- V25: TSV таблица „По дни" --- */
function generateMonthTableTsv(y, m) {
  const lines = [];
  lines.push(['Ден', 'Приходи', 'Разходи', 'Резултат'].join('\t'));
  const days = daysInMonth(y, m);
  let totalIncome = 0, totalExpense = 0, totalNet = 0;
  for (let i = 1; i <= days; i++) {
    const d = new Date(y, m, i);
    const ds = ymd(d);
    const s = daySummary(ds);
    if (!s.income && !s.expense && !s.rawExpense) continue;
    totalIncome += s.income;
    totalExpense += s.expense;
    totalNet += s.net;
    lines.push([
      ds,
      s.income.toFixed(2),
      s.expense.toFixed(2),
      s.net.toFixed(2)
    ].join('\t'));
  }
  lines.push(['ОБЩО', totalIncome.toFixed(2), totalExpense.toFixed(2), totalNet.toFixed(2)].join('\t'));
  return lines.join('\n');
}

/* --- Charts (SVG) --- */
function svgBars(items) {
  const W = 320, H = 200;
  const pad = { top: 24, right: 12, bottom: 40, left: 12 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const values = items.map(i => i.value);
  const maxV = Math.max(0, ...values);
  const minV = Math.min(0, ...values);
  const range = (maxV - minV) || 1;
  const yFor = v => pad.top + (maxV - v) / range * innerH;
  const zeroY = yFor(0);
  const n = items.length;
  const step = innerW / n;
  const barW = step * 0.6;

  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" preserveAspectRatio="xMidYMid meet" role="img">`;
  if (minV < 0) {
    svg += `<line x1="${pad.left}" y1="${zeroY}" x2="${W-pad.right}" y2="${zeroY}" stroke="currentColor" stroke-opacity="0.25" stroke-width="1"/>`;
  }
  items.forEach((it, i) => {
    const x = pad.left + i * step + (step - barW) / 2;
    const y1 = yFor(it.value);
    const y = Math.min(y1, zeroY);
    const h = Math.max(Math.abs(y1 - zeroY), 1);
    svg += `<rect x="${x}" y="${y}" width="${barW}" height="${h}" fill="${it.color}" rx="3"/>`;
    if (Math.abs(it.value) > 0.005) {
      const valY = it.value >= 0 ? y - 4 : y + h + 12;
      svg += `<text x="${x + barW/2}" y="${valY}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.8" font-weight="600">${fmtGBPShort(it.value)}</text>`;
    }
    svg += `<text x="${x + barW/2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">${it.label}</text>`;
  });
  svg += `</svg>`;
  return svg;
}

function svgGroupedBars(groups, series) {
  const W = 340, H = 220;
  const pad = { top: 24, right: 12, bottom: 40, left: 12 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const allVals = groups.flatMap(g => g.values);
  const maxV = Math.max(0, ...allVals);
  const minV = Math.min(0, ...allVals);
  const range = (maxV - minV) || 1;
  const yFor = v => pad.top + (maxV - v) / range * innerH;
  const zeroY = yFor(0);
  const nG = groups.length;
  const nS = series.length;
  const groupStep = innerW / nG;
  const barW = (groupStep * 0.78) / nS;

  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" preserveAspectRatio="xMidYMid meet" role="img">`;
  if (minV < 0) {
    svg += `<line x1="${pad.left}" y1="${zeroY}" x2="${W-pad.right}" y2="${zeroY}" stroke="currentColor" stroke-opacity="0.25" stroke-width="1"/>`;
  }
  groups.forEach((g, gi) => {
    const gx = pad.left + gi * groupStep + (groupStep - barW * nS) / 2;
    g.values.forEach((val, si) => {
      const x = gx + si * barW;
      const y1 = yFor(val);
      const y = Math.min(y1, zeroY);
      const h = Math.max(Math.abs(y1 - zeroY), 1);
      svg += `<rect x="${x}" y="${y}" width="${barW - 1}" height="${h}" fill="${series[si].color}" rx="2"/>`;
    });
    svg += `<text x="${pad.left + gi * groupStep + groupStep/2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">${g.label}</text>`;
  });
  svg += `</svg>`;
  return svg;
}

/* V22: графика по дни --- */
function svgDailyBars(items) {
  const W = 360, H = 200;
  const pad = { top: 24, right: 12, bottom: 40, left: 12 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const maxV = Math.max(0, ...items.map(i => i.value));
  const range = maxV || 1;
  const yFor = v => pad.top + (maxV - v) / range * innerH;
  const zeroY = pad.top + innerH;
  const n = items.length;
  const step = innerW / n;
  const barW = step * 0.8;

  let svg = `<svg viewBox="0 0 ${W} ${H}" class="chart-svg" preserveAspectRatio="xMidYMid meet" role="img">`;
  items.forEach((it, i) => {
    const x = pad.left + i * step + (step - barW) / 2;
    const y1 = yFor(it.value);
    const h = Math.max(zeroY - y1, 1);
    if (it.value > 0.005) {
      svg += `<rect x="${x}" y="${y1}" width="${barW}" height="${h}" fill="${it.color}" rx="2"/>`;
    }
    if (it.label) {
      svg += `<text x="${x + barW/2}" y="${H - 8}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.7">${it.label}</text>`;
    }
  });
  svg += `</svg>`;
  return svg;
}

function renderDailyChart(y, m) {
  const days = daysInMonth(y, m);
  const items = [];
  let hasAny = false;
  for (let i = 1; i <= days; i++) {
    const d = new Date(y, m, i);
    const ds = ymd(d);
    const raw = sumTx(ds, 'expense');
    if (raw > 0.005) hasAny = true;
    const label = (i === 1 || i % 5 === 0) ? String(i) : '';
    items.push({ label, value: raw, color: 'var(--expense)' });
  }
  if (!hasAny) {
    return `<div class="chart-wrap"><div class="chart-title">Графика по дни (въведени разходи)</div><div class="empty">Няма данни</div></div>`;
  }
  return `<div class="chart-wrap"><div class="chart-title">Графика по дни (въведени разходи)</div>${svgDailyBars(items)}</div>`;
}

/* V45: A1 — net === 0 → сив бар (вместо зелен) */
function renderWeeklyChart(s) {
  const netColor = s.net > 0.005 ? 'var(--income)' : (s.net < -0.005 ? 'var(--expense)' : '#9ca3af');
  const items = [
    { label: 'Прих.', value: s.income, color: 'var(--income)' },
    { label: 'Разх.', value: s.expense, color: 'var(--expense)' },
    { label: 'Рез.', value: s.net, color: netColor }
  ];
  const hasData = items.some(it => Math.abs(it.value) > 0.005);
  if (!hasData) {
    return `<div class="chart-wrap"><div class="chart-title">Графика за седмицата</div><div class="empty">Няма данни</div></div>`;
  }
  return `<div class="chart-wrap"><div class="chart-title">Графика за седмицата</div>${svgBars(items)}</div>`;
}

function renderMonthlyChart(y, m) {
  const days = daysInMonth(y, m);
  const firstDay = new Date(y, m, 1);
  const lastDay = new Date(y, m, days);
  const firstMonday = mondayOf(firstDay);
  const weeks = [];
  let ws = new Date(firstMonday);
  while (ws <= lastDay) {
    weeks.push(new Date(ws));
    ws = addDays(ws, 7);
  }

  const groups = weeks.map((w, idx) => {
    let income = 0, expense = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i);
      if (d.getFullYear() !== y || d.getMonth() !== m) continue;
      const ds = ymd(d);
      const s = daySummary(ds);
      income += s.income;
      expense += s.expense;
    }
    return { label: 'С' + (idx + 1), values: [income, expense] };
  });

  const series = [
    { name: 'Приходи', color: 'var(--income)' },
    { name: 'Разходи', color: 'var(--expense)' }
  ];
  const hasData = groups.some(g => g.values.some(v => Math.abs(v) > 0.005));
  if (!hasData) {
    return `<div class="chart-wrap"><div class="chart-title">Графика по седмици</div><div class="empty">Няма данни</div></div>`;
  }
  const legend = series.map(s => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
  return `<div class="chart-wrap">
    <div class="chart-title">Графика по седмици</div>
    ${svgGroupedBars(groups, series)}
    <div class="chart-legend">${legend}</div>
  </div>`;
}
