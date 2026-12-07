const STORAGE_KEY = 'moqt-otchet-v1';
const THEME_KEY = 'moqt-otchet-theme';
const MONTHS = ['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];
const DAYS_FULL = ['неделя','понеделник','вторник','сряда','четвъртък','петък','събота'];
const DAYS_SHORT = ['нд','пн','вт','ср','чт','пт','сб'];
const TX_LABELS = { income: 'Приход', expense: 'Разход', purchase: 'Покупка' };

/* --- Date helpers --- */
function ymd(d) {
  const y = d.getFullYear(), m = String(d.getMonth()+1).padStart(2,'0'), day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
function parseDate(s) { return new Date(s + 'T12:00:00'); }
function addDays(d, n) { const c = new Date(d); c.setDate(c.getDate()+n); return c; }
function mondayOf(d) {
  const c = new Date(d); c.setHours(12,0,0,0);
  const day = c.getDay();
  c.setDate(c.getDate() + (day === 0 ? -6 : 1 - day));
  return c;
}
function daysInMonth(y, m) { return new Date(y, m+1, 0).getDate(); }
function countMondays(y, m) {
  let c = 0;
  for (let i = 1; i <= daysInMonth(y,m); i++) if (new Date(y,m,i).getDay() === 1) c++;
  return c;
}
function monthKey(y, m) { return `${y}-${String(m+1).padStart(2,'0')}`; }
function fmtGBP(n) {
  const v = Math.round(n * 100) / 100;
  const sign = v < 0 ? '−' : '';
  return sign + '£' + Math.abs(v).toFixed(2);
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* --- Theme --- */
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(theme);
}
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
}

/* --- State --- */
let state = loadState();
let currentView = 'week';
let currentWeekStart = mondayOf(new Date());
let currentMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let currentReportType = 'week';
let currentLogType = 'all';
let modalState = { open: false, date: null, type: 'expense', editId: null };

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      s.bills = s.bills || [];
      s.transactions = s.transactions || [];
      s.recentCategories = s.recentCategories || {};
      s.recentCategories.income = s.recentCategories.income || [];
      s.recentCategories.expense = s.recentCategories.expense || [];
      s.recentCategories.purchase = s.recentCategories.purchase || [];
      return s;
    }
  } catch(e) {}
  return { version: 3, bills: [], transactions: [], recentCategories: { income: [], expense: [], purchase: [] } };
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

/* --- Helpers --- */
function txById(id) { return state.transactions.find(t => t.id === id); }
function updateRecentCategory(type, category) {
  if (!category) return;
  const arr = state.recentCategories[type] || [];
  state.recentCategories[type] = [category, ...arr.filter(c => c !== category)].slice(0, 5);
}

/* --- Bill calculations --- */
function billAmountForMonth(bill, y, m) {
  const key = monthKey(y, m);
  const actual = bill.actuals && bill.actuals[key];
  return (actual != null && !isNaN(actual)) ? Number(actual) : Number(bill.forecast || 0);
}
function billDailyShare(bill, y, m) {
  const work = daysInMonth(y, m) - countMondays(y, m);
  if (work === 0) return 0;
  const totalCents = Math.round(billAmountForMonth(bill, y, m) * 100);
  return Math.floor(totalCents / work) / 100;
}
function billShareForDate(bill, dateStr) {
  const d = parseDate(dateStr);
  if (d.getDay() === 1) return 0;
  const y = d.getFullYear(), m = d.getMonth();
  const work = daysInMonth(y, m) - countMondays(y, m);
  if (work === 0) return 0;
  const totalCents = Math.round(billAmountForMonth(bill, y, m) * 100);
  const base = Math.floor(totalCents / work);
  const remainder = totalCents - base * work;
  let workIdx = 0;
  for (let i = 1; i < d.getDate(); i++) {
    if (new Date(y, m, i).getDay() !== 1) workIdx++;
  }
  const cents = workIdx >= (work - remainder) ? base + 1 : base;
  return cents / 100;
}
function totalBillsForDate(dateStr) {
  return state.bills.reduce((s, b) => s + billShareForDate(b, dateStr), 0);
}

/* --- Transaction calculations --- */
function txForDate(dateStr) { return state.transactions.filter(t => t.date === dateStr); }
function sumTx(dateStr, type) { return txForDate(dateStr).filter(t => t.type === type).reduce((s,t) => s + t.amount, 0); }

function weeklyPurchasesTotal(weekStart) {
  let total = 0;
  for (let i = 0; i < 7; i++) total += sumTx(ymd(addDays(weekStart, i)), 'purchase');
  return total;
}
function distributedPurchaseForDate(dateStr) {
  const d = parseDate(dateStr);
  const dow = d.getDay();
  if (dow === 1) return 0;
  const weekStart = mondayOf(d);
  const totalCents = Math.round(weeklyPurchasesTotal(weekStart) * 100);
  const base = Math.floor(totalCents / 6);
  const remainder = totalCents - base * 6;
  const idx = dow === 0 ? 5 : dow - 2;
  const cents = idx >= (6 - remainder) ? base + 1 : base;
  return cents / 100;
}

function daySummary(dateStr) {
  const income = sumTx(dateStr, 'income');
  const rawExpense = sumTx(dateStr, 'expense');
  const bills = totalBillsForDate(dateStr);
  const expense = rawExpense + bills;
  const purchase = distributedPurchaseForDate(dateStr);
  return { income, rawExpense, bills, expense, purchase, net: income - expense - purchase };
}
function weekSummary(start) {
  let income = 0, rawExpense = 0, bills = 0, expense = 0, purchase = 0;
  for (let i = 0; i < 7; i++) {
    const s = daySummary(ymd(addDays(start, i)));
    income += s.income; rawExpense += s.rawExpense; bills += s.bills;
    expense += s.expense; purchase += s.purchase;
  }
  return { income, rawExpense, bills, expense, purchase, net: income - expense - purchase };
}
function monthSummary(y, m) {
  let income = 0, rawExpense = 0, bills = 0, expense = 0, purchase = 0;
  const days = daysInMonth(y, m);
  for (let i = 1; i <= days; i++) {
    const s = daySummary(ymd(new Date(y, m, i)));
    income += s.income; rawExpense += s.rawExpense; bills += s.bills;
    expense += s.expense; purchase += s.purchase;
  }
  return { income, rawExpense, bills, expense, purchase, net: income - expense - purchase };
}

/* --- Formatting --- */
function formatWeekLabel(start, end) {
  const sD = start.getDate(), eD = end.getDate();
  const sM = MONTHS[start.getMonth()].slice(0,3), eM = MONTHS[end.getMonth()].slice(0,3);
  const sY = start.getFullYear(), eY = end.getFullYear();
  if (start.getMonth() === end.getMonth() && sY === eY) return `${sD}–${eD} ${sM} ${sY}`;
  if (sY === eY) return `${sD} ${sM} – ${eD} ${eM} ${sY}`;
  return `${sD} ${sM} ${sY} – ${eD} ${eM} ${eY}`;
}
function billMetaHtml(bill, y, m) {
  const key = monthKey(y, m);
  const confirmed = bill.actuals && bill.actuals[key] != null;
  const work = daysInMonth(y, m) - countMondays(y, m);
  const totalCents = Math.round(billAmountForMonth(bill, y, m) * 100);
  const base = work > 0 ? Math.floor(totalCents / work) : 0;
  const remainder = work > 0 ? totalCents - base * work : 0;
  const dailyText = remainder > 0
    ? `${fmtGBP(base/100)} <span class="badge-info">(+1p за ${remainder} дни)</span>`
    : fmtGBP(base/100);
  return `Активна за ${MONTHS[m]}: <strong>${fmtGBP(billAmountForMonth(bill, y, m))}</strong> ` +
    (confirmed ? '<span class="badge-ok">✓ потвърдено</span>' : '<span class="badge-info">прогноза</span>') +
    ` · Дневна част: <strong>${dailyText}</strong> · Дни без пн: ${work}/${daysInMonth(y,m)}`;
}

/* --- Views --- */
function render() {
  const app = document.getElementById('app');
  if (currentView === 'week') app.innerHTML = renderWeekView();
  else if (currentView === 'bills') app.innerHTML = renderBillsView();
  else if (currentView === 'report') app.innerHTML = renderReportView();
  else if (currentView === 'log') app.innerHTML = renderLogView();
  document.querySelectorAll('.bottom-nav button').forEach(b => {
    b.classList.toggle('active', b.dataset.view === currentView);
  });
}

function renderWeekView() {
  const start = currentWeekStart, end = addDays(start, 6);
  const s = weekSummary(start);
  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), ds = ymd(d), sum = daySummary(ds);
    const isMonday = d.getDay() === 1, isToday = ds === ymd(new Date());
    const hasAny = sum.income || sum.expense || sum.purchase;
    daysHtml += `
      <button class="day-card ${isToday?'today':''} ${isMonday?'monday':''}" data-action="open-day" data-date="${ds}">
        <div class="day-header">
          <span class="day-name">${DAYS_FULL[d.getDay()]}</span>
          <span class="day-date">${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}</span>
        </div>
        <div class="day-totals">
          ${sum.income ? `<span class="t-in">+${fmtGBP(sum.income)}</span>` : ''}
          ${sum.expense ? `<span class="t-out">−${fmtGBP(sum.expense)}</span>` : ''}
          ${sum.purchase ? `<span class="t-pur">🛒 ${fmtGBP(sum.purchase)}</span>` : ''}
          ${!hasAny ? '<span style="color:var(--muted);font-size:12px">няма записи</span>' : ''}
        </div>
      </button>`;
  }
  return `
    <div class="week-nav">
      <button data-action="prev-week">◀</button>
      <span class="week-label">${formatWeekLabel(start, end)}</span>
      <button data-action="next-week">▶</button>
    </div>
    <div class="summary-grid">
      <div class="sum-card"><div class="label">Приходи</div><div class="value in">${fmtGBP(s.income)}</div></div>
      <div class="sum-card"><div class="label">Разходи</div><div class="value out">${fmtGBP(s.expense)}</div></div>
      <div class="sum-card"><div class="label">Резултат</div><div class="value net ${s.net<0?'neg':''}">${fmtGBP(s.net)}</div></div>
      <div class="sum-card"><div class="label">🛒 Покупки</div><div class="value pur">${fmtGBP(s.purchase)}</div></div>
    </div>
    <div class="days-list">${daysHtml}</div>`;
}

function renderBillsView() {
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
  const key = monthKey(y, m);
  let listHtml = '';
  if (!state.bills.length) {
    listHtml = '<div class="empty">Все още няма сметки. Добави първата.</div>';
  } else {
    state.bills.forEach(b => {
      const actualVal = b.actuals && b.actuals[key] != null ? b.actuals[key] : '';
      const confirmed = b.actuals && b.actuals[key] != null;
      listHtml += `
        <div class="bill-card" data-bill-id="${b.id}">
          <div class="bill-header">
            <input type="text" class="bill-name" value="${escapeHtml(b.name)}" data-field="name">
            <button class="btn-icon danger" data-action="delete-bill" data-id="${b.id}">✕</button>
          </div>
          <div class="bill-inputs">
            <label>Прогноза £<input type="number" step="0.01" min="0" inputmode="decimal" data-field="forecast" value="${b.forecast ?? ''}"></label>
            <label>Реално за месеца £<input type="number" step="0.01" min="0" inputmode="decimal" data-field="actual" value="${actualVal}" placeholder="не е потвърдено"></label>
          </div>
          <div class="bill-meta">${billMetaHtml(b, y, m)}</div>
          ${confirmed ? `<div class="bill-actions"><button class="btn-small" data-action="copy-actual-forecast" data-id="${b.id}">📋 Копирай реалното като прогноза</button></div>` : ''}
        </div>`;
    });
  }
  const total = state.bills.reduce((s, b) => s + billAmountForMonth(b, y, m), 0);
  return `
    <div class="month-nav">
      <button data-action="prev-month">◀</button>
      <span class="month-label">${MONTHS[m]} ${y}</span>
      <button data-action="next-month">▶</button>
    </div>
    <div class="bill-list">${listHtml}</div>
    <button class="btn-primary" data-action="add-bill">+ Добави сметка</button>
    <div class="month-total">Общо сметки за ${MONTHS[m]}: <strong>${fmtGBP(total)}</strong></div>`;
}

function updateBillsView() {
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
  state.bills.forEach(b => {
    const card = document.querySelector(`.bill-card[data-bill-id="${b.id}"]`);
    if (card) {
      const meta = card.querySelector('.bill-meta');
      if (meta) meta.innerHTML = billMetaHtml(b, y, m);
    }
  });
  const total = state.bills.reduce((s, b) => s + billAmountForMonth(b, y, m), 0);
  const totalEl = document.querySelector('.month-total');
  if (totalEl) totalEl.innerHTML = `Общо сметки за ${MONTHS[m]}: <strong>${fmtGBP(total)}</strong>`;
}

function renderReportView() {
  const isWeek = currentReportType === 'week';
  let body;
  if (isWeek) {
    const start = currentWeekStart, end = addDays(start, 6), s = weekSummary(start);
    let rows = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i), ds = ymd(d), sum = daySummary(ds);
      rows += `<tr>
        <td>${DAYS_SHORT[d.getDay()]} ${d.getDate()}</td>
        <td class="r in">${sum.income ? fmtGBP(sum.income) : '—'}</td>
        <td class="r out">${sum.expense ? fmtGBP(sum.expense) : '—'}</td>
        <td class="r pur">${sum.purchase ? fmtGBP(sum.purchase) : '—'}</td>
        <td class="r net">${fmtGBP(sum.net)}</td>
      </tr>`;
    }
    body = `
      <div class="week-nav">
        <button data-action="prev-week">◀</button>
        <span class="week-label">${formatWeekLabel(start, end)}</span>
        <button data-action="next-week">▶</button>
      </div>
      <table class="report-table">
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Покуп.</th><th class="r">Рез.</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <th>Общо</th>
          <th class="r in">${fmtGBP(s.income)}</th>
          <th class="r out">${fmtGBP(s.expense)}</th>
          <th class="r pur">${fmtGBP(s.purchase)}</th>
          <th class="r net">${fmtGBP(s.net)}</th>
        </tr></tfoot>
      </table>
      <div class="report-note">Разх. = ръчни разходи + сметки (разпределени без пн). Покуп. = разпределени по вт–нд на седмицата (с точно разпределени стотинки, за да съвпада сборът).</div>`;
  } else {
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth(), s = monthSummary(y, m);
    let billRows = state.bills.map(b => `<tr><td>${escapeHtml(b.name)}</td><td class="r">${fmtGBP(billAmountForMonth(b, y, m))}</td></tr>`).join('');
    if (!billRows) billRows = '<tr><td colspan="2" class="empty">няма сметки</td></tr>';
    let dayRows = '';
    const days = daysInMonth(y, m);
    for (let i = 1; i <= days; i++) {
      const d = new Date(y, m, i), ds = ymd(d), sum = daySummary(ds);
      if (!sum.income && !sum.expense && !sum.purchase) continue;
      dayRows += `<tr>
        <td>${d.getDate()} ${DAYS_SHORT[d.getDay()]}</td>
        <td class="r in">${sum.income ? fmtGBP(sum.income) : '—'}</td>
        <td class="r out">${sum.expense ? fmtGBP(sum.expense) : '—'}</td>
        <td class="r pur">${sum.purchase ? fmtGBP(sum.purchase) : '—'}</td>
        <td class="r net">${fmtGBP(sum.net)}</td>
      </tr>`;
    }
    if (!dayRows) dayRows = '<tr><td colspan="5" class="empty">няма данни</td></tr>';
    body = `
      <div class="month-nav">
        <button data-action="prev-month">◀</button>
        <span class="month-label">${MONTHS[m]} ${y}</span>
        <button data-action="next-month">▶</button>
      </div>
      <h3>Обобщение</h3>
      <div class="summary-grid">
        <div class="sum-card"><div class="label">Приходи</div><div class="value in">${fmtGBP(s.income)}</div></div>
        <div class="sum-card"><div class="label">Разходи</div><div class="value out">${fmtGBP(s.expense)}</div></div>
        <div class="sum-card"><div class="label">Резултат</div><div class="value net ${s.net<0?'neg':''}">${fmtGBP(s.net)}</div></div>
        <div class="sum-card"><div class="label">🛒 Покупки</div><div class="value pur">${fmtGBP(s.purchase)}</div></div>
      </div>
      <h3>Сметки за месеца</h3>
      <table class="report-table">
        <thead><tr><th>Сметка</th><th class="r">Сума</th></tr></thead>
        <tbody>${billRows}</tbody>
      </table>
      <h3>По дни</h3>
      <table class="report-table">
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Покуп.</th><th class="r">Рез.</th></tr></thead>
        <tbody>${dayRows}</tbody>
      </table>
      <div class="report-note">Покупките се разпределят по вт–нд на съответната седмица. Стотинките се разпределят точно, за да съвпадат сборовете.</div>`;
  }
  return `
    <div class="report-tabs">
      <button data-report-type="week" class="${isWeek?'active':''}">Седмичен Z</button>
      <button data-report-type="month" class="${!isWeek?'active':''}">Месечен Z</button>
    </div>
    ${body}
    <div class="backup-bar">
      <button class="btn-small" data-action="export-json">💾 Експорт</button>
      <button class="btn-small" data-action="import-json">📥 Импорт</button>
    </div>
    <input type="file" id="import-file" accept="application/json" style="display:none">`;
}

function renderLogView() {
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
  const filtered = state.transactions.filter(t => {
    const d = parseDate(t.date);
    if (d.getFullYear() !== y || d.getMonth() !== m) return false;
    if (currentLogType !== 'all' && t.type !== currentLogType) return false;
    return true;
  });

  const weeks = {};
  filtered.forEach(t => {
    const d = parseDate(t.date);
    const ws = ymd(mondayOf(d));
    if (!weeks[ws]) weeks[ws] = {};
    if (!weeks[ws][t.date]) weeks[ws][t.date] = [];
    weeks[ws][t.date].push(t);
  });
  const weekStarts = Object.keys(weeks).sort();

  let html = '';
  weekStarts.forEach(ws => {
    const wsDate = parseDate(ws), weDate = addDays(wsDate, 6);
    html += `<div class="log-week">
      <div class="log-week-header">${formatWeekLabel(wsDate, weDate)}</div>`;
    for (let i = 0; i < 7; i++) {
      const d = addDays(wsDate, i), ds = ymd(d);
      const txs = weeks[ws][ds];
      if (!txs || !txs.length) continue;
      html += `<div class="log-day">
        <div class="log-day-header">${DAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}</div>
        <div class="tx-list">`;
      txs.forEach(t => {
        html += `<div class="tx-row">
          <span class="tx-cat">${escapeHtml(t.category)}</span>
          <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
          <button class="btn-icon" data-action="edit-tx" data-id="${t.id}" title="Редакция">✏️</button>
          <button class="btn-icon danger" data-action="delete-tx" data-id="${t.id}" title="Изтрий">✕</button>
        </div>`;
      });
      html += `</div></div>`;
    }
    html += `</div>`;
  });

  if (!weekStarts.length) {
    html = '<div class="empty">Няма записи за този месец.</div>';
  }

  return `
    <div class="month-nav">
      <button data-action="prev-month">◀</button>
      <span class="month-label">${MONTHS[m]} ${y}</span>
      <button data-action="next-month">▶</button>
    </div>
    <div class="report-tabs">
      <button data-log-type="all" class="${currentLogType==='all'?'active':''}">Всички</button>
      <button data-log-type="income" class="${currentLogType==='income'?'active':''}">Приходи</button>
      <button data-log-type="expense" class="${currentLogType==='expense'?'active':''}">Разходи</button>
      <button data-log-type="purchase" class="${currentLogType==='purchase'?'active':''}">Покупки</button>
    </div>
    ${html}`;
}

/* --- Modal --- */
function openDay(dateStr) {
  modalState = { open: true, date: dateStr, type: 'expense', editId: null };
  renderModal();
}
function closeModal() {
  modalState.open = false;
  modalState.editId = null;
  const m = document.getElementById('modal');
  m.classList.add('hidden');
  m.innerHTML = '';
}
function startEdit(id) {
  const tx = txById(id);
  if (!tx) return;
  modalState.open = true;
  modalState.date = tx.date;
  modalState.type = tx.type;
  modalState.editId = id;
  renderModal();
}
function renderModal() {
  const m = document.getElementById('modal');
  m.classList.remove('hidden');
  const d = parseDate(modalState.date);
  const dateLabel = `${DAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const editingTx = modalState.editId ? txById(modalState.editId) : null;
  const filtered = txForDate(modalState.date).filter(t => t.type === modalState.type);
  let txHtml = filtered.length
    ? filtered.map(t => `<div class="tx-row ${editingTx && editingTx.id === t.id ? 'editing' : ''}">
        <span class="tx-cat">${escapeHtml(t.category)}</span>
        <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
        <button class="btn-icon" data-action="edit-tx" data-id="${t.id}" title="Редакция">✏️</button>
        <button class="btn-icon danger" data-action="delete-tx" data-id="${t.id}" title="Изтрий">✕</button>
      </div>`).join('')
    : '<div class="empty">Няма записи</div>';
  const recents = state.recentCategories[modalState.type] || [];
  const catList = recents.map(c => `<option value="${escapeHtml(c)}">`).join('');
  const activeTabClass = modalState.type === 'purchase' ? 'active tab-purchase' : 'active';
  const placeholder = modalState.type === 'purchase' ? 'напр. храна, домакински' : (modalState.type === 'income' ? 'напр. заплата' : 'напр. транспорт');

  const s = daySummary(modalState.date);
  const rawPurchaseToday = sumTx(modalState.date, 'purchase');
  const isMonday = d.getDay() === 1;
  const mondayNote = (isMonday && rawPurchaseToday > 0)
    ? `<div class="report-note" style="margin-top:8px">ℹ️ Днес има покупка за <strong>${fmtGBP(rawPurchaseToday)}</strong>, която е записана тук, но се разпределя по вторник–неделя на същата седмица.</div>`
    : '';
  const breakdownHtml = `
    <div class="day-breakdown">
      <h3>Обобщение за деня</h3>
      <table class="report-table" style="margin:0">
        <tbody>
          <tr><td>Приходи</td><td class="r in">+${fmtGBP(s.income)}</td></tr>
          <tr><td>Ръчни разходи</td><td class="r out">−${fmtGBP(s.rawExpense)}</td></tr>
          ${s.bills > 0.001 ? `<tr><td>Сметки (разпределени)</td><td class="r bills">−${fmtGBP(s.bills)}</td></tr>` : ''}
          ${s.purchase > 0.001 ? `<tr><td>🛒 Покупки (разпределени)</td><td class="r pur">−${fmtGBP(s.purchase)}</td></tr>` : ''}
          <tr style="font-weight:700;border-top:2px solid var(--border)"><td>Резултат</td><td class="r net">${fmtGBP(s.net)}</td></tr>
        </tbody>
      </table>
      ${mondayNote}
    </div>`;

  const formAmount = editingTx ? editingTx.amount : '';
  const formCategory = editingTx ? escapeHtml(editingTx.category) : '';
  const dateField = editingTx
    ? `<input type="date" name="edit-date" class="tx-date-input" value="${editingTx.date}">`
    : '';
  const submitText = editingTx ? '💾 Запази' : `Добави ${TX_LABELS[modalState.type].toLowerCase()}`;
  const cancelBtn = editingTx
    ? `<button type="button" class="btn-small" data-action="cancel-edit" style="margin-top:6px">Отказ</button>`
    : '';
  const editHint = editingTx
    ? `<div class="report-note" style="margin-top:4px">Редактираш запис. Смени датата, ако искаш да го преместиш (покупките се преизчисляват по новата седмица).</div>`
    : '';

  m.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${dateLabel}</h2>
        <button class="btn-icon" data-action="close-modal">✕</button>
      </div>
      <div class="modal-tabs">
        <button data-modal-type="income" class="${modalState.type==='income'?'active':''}">Приход</button>
        <button data-modal-type="expense" class="${modalState.type==='expense'?'active':''}">Разход</button>
        <button data-modal-type="purchase" class="${modalState.type==='purchase'?activeTabClass:''}">🛒 Покупка</button>
      </div>
      <div class="tx-list">${txHtml}</div>
      <form id="add-tx-form" class="tx-form">
        ${dateField}
        <input type="number" step="0.01" min="0.01" name="amount" placeholder="Сума £" required inputmode="decimal" value="${formAmount}">
        <input type="text" name="category" placeholder="${placeholder}" list="cat-list" autocomplete="off" value="${formCategory}">
        <datalist id="cat-list">${catList}</datalist>
        <button type="submit" class="btn-primary">${submitText}</button>
        ${cancelBtn}
      </form>
      ${editHint}
      ${breakdownHtml}
    </div>`;
}

/* --- Export / Import --- */
function exportJson() {
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = ymd(new Date());
  a.href = url;
  a.download = `moqt-otchet-${today}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importJson(file) {
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data || typeof data !== 'object' || !Array.isArray(data.transactions) || !Array.isArray(data.bills)) {
        alert('Невалиден файл.'); return;
      }
      if (!confirm('Това ще замени всички текущи данни. Продължи?')) return;
      data.recentCategories = data.recentCategories || { income: [], expense: [], purchase: [] };
      data.recentCategories.income = data.recentCategories.income || [];
      data.recentCategories.expense = data.recentCategories.expense || [];
      data.recentCategories.purchase = data.recentCategories.purchase || [];
      state = data;
      saveState(); render();
      alert('Готово! Данните са импортирани.');
    } catch (err) {
      alert('Грешка при четене на файла: ' + err.message);
    }
  };
  reader.readAsText(file);
}

/* --- Event delegation --- */
document.addEventListener('click', e => {
  if (e.target.id === 'theme-toggle') { toggleTheme(); return; }

  const nav = e.target.closest('.bottom-nav button');
  if (nav) { currentView = nav.dataset.view; render(); return; }

  const rt = e.target.closest('[data-report-type]');
  if (rt) { currentReportType = rt.dataset.reportType; render(); return; }

  const lt = e.target.closest('[data-log-type]');
  if (lt) { currentLogType = lt.dataset.logType; render(); return; }

  const mt = e.target.closest('[data-modal-type]');
  if (mt) {
    modalState.type = mt.dataset.modalType;
    modalState.editId = null; // смяна на таб отменя редакцията
    renderModal();
    return;
  }

  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'prev-week') { currentWeekStart = addDays(currentWeekStart, -7); render(); }
  else if (action === 'next-week') { currentWeekStart = addDays(currentWeekStart, 7); render(); }
  else if (action === 'prev-month') { currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 1); render(); }
  else if (action === 'next-month') { currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() + 1, 1); render(); }
  else if (action === 'open-day') { openDay(btn.dataset.date); }
  else if (action === 'close-modal') { closeModal(); }
  else if (action === 'edit-tx') { startEdit(btn.dataset.id); }
  else if (action === 'cancel-edit') { modalState.editId = null; renderModal(); }
  else if (action === 'add-bill') {
    state.bills.push({ id: uid(), name: 'Нова сметка', forecast: 0, actuals: {} });
    saveState(); render();
  }
  else if (action === 'delete-bill') {
    if (confirm('Изтрий тази сметка?')) {
      state.bills = state.bills.filter(b => b.id !== btn.dataset.id);
      saveState(); render();
    }
  }
  else if (action === 'delete-tx') {
    state.transactions = state.transactions.filter(t => t.id !== btn.dataset.id);
    saveState();
    if (modalState.open) renderModal();
    render();
  }
  else if (action === 'copy-actual-forecast') {
    const b = state.bills.find(x => x.id === btn.dataset.id);
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
    const key = monthKey(y, m);
    if (b && b.actuals && b.actuals[key] != null) {
      b.forecast = Number(b.actuals[key]);
      saveState(); render();
      alert(`Прогнозата за „${b.name}“ е обновена на ${fmtGBP(b.forecast)}.`);
    }
  }
  else if (action === 'export-json') { exportJson(); }
  else if (action === 'import-json') { document.getElementById('import-file').click(); }
});

document.addEventListener('change', e => {
  if (e.target.id === 'import-file' && e.target.files && e.target.files[0]) {
    importJson(e.target.files[0]);
    e.target.value = '';
    return;
  }
  const card = e.target.closest('.bill-card');
  if (!card) return;
  const bill = state.bills.find(b => b.id === card.dataset.billId);
  if (!bill) return;
  const field = e.target.dataset.field;
  if (field === 'name') {
    bill.name = e.target.value.trim() || 'Без име';
    saveState();
  } else if (field === 'forecast') {
    bill.forecast = parseFloat(e.target.value) || 0;
    saveState(); updateBillsView();
  } else if (field === 'actual') {
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
    if (!bill.actuals) bill.actuals = {};
    const v = e.target.value;
    if (v === '' || isNaN(parseFloat(v))) delete bill.actuals[monthKey(y, m)];
    else bill.actuals[monthKey(y, m)] = parseFloat(v);
    saveState(); render();
  }
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'add-tx-form') return;
  e.preventDefault();
  const fd = new FormData(e.target);
  const amount = parseFloat(fd.get('amount'));
  const category = (fd.get('category') || '').trim();
  if (!amount || amount <= 0) return;

  if (modalState.editId) {
    const tx = txById(modalState.editId);
    if (!tx) { modalState.editId = null; renderModal(); return; }
    const oldDate = tx.date;
    const newDate = fd.get('edit-date') || oldDate;
    tx.amount = amount;
    tx.category = category || TX_LABELS[tx.type];
    tx.date = newDate;
    if (category) updateRecentCategory(tx.type, category);
    saveState();
    modalState.editId = null;
    if (newDate !== oldDate) {
      closeModal();
    } else {
      renderModal();
    }
    render();
    return;
  }

  state.transactions.push({
    id: uid(),
    date: modalState.date,
    type: modalState.type,
    amount,
    category: category || TX_LABELS[modalState.type]
  });
  if (category) updateRecentCategory(modalState.type, category);
  saveState();
  e.target.querySelector('[name="amount"]').value = '';
  e.target.querySelector('[name="category"]').value = '';
  renderModal();
  render();
});

/* --- Small extra styles за редакция (без да пипаме style.css) --- */
(function ensureEditStyles() {
  if (document.getElementById('edit-extra-styles')) return;
  const s = document.createElement('style');
  s.id = 'edit-extra-styles';
  s.textContent = `
    .tx-date-input { padding:10px; border-radius:8px; border:1px solid var(--border, #444);
      background:transparent; color:inherit; font-size:14px; width:100%; box-sizing:border-box; }
    .tx-row.editing { background: rgba(255,193,7,.12); border-radius:6px; }
  `;
  document.head.appendChild(s);
})();

/* --- Init --- */
initTheme();
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
