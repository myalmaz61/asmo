const STORAGE_KEY = 'moqt-otchet-v1';
const THEME_KEY = 'moqt-otchet-theme';
const MONTHS = ['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];
const DAYS_FULL = ['неделя','понеделник','вторник','сряда','четвъртък','петък','събота'];
const DAYS_SHORT = ['нд','пн','вт','ср','чт','пт','сб'];
const TX_LABELS = { income: 'Приход', expense: 'Разход', purchase: 'Покупка' };
const TX_LABELS_PLURAL = { income: 'Приходи', expense: 'Разходи', purchase: 'Покупки' };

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
let modalState = { open: false, date: null, type: 'expense' };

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
  return { version: 2, bills: [], transactions: [], recentCategories: { income: [], expense: [], purchase: [] } };
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

/* --- Bill calculations --- */
function billAmountForMonth(bill, y, m) {
  const key = monthKey(y, m);
  const actual = bill.actuals && bill.actuals[key];
  return (actual != null && !isNaN(actual)) ? Number(actual) : Number(bill.forecast || 0);
}
function billDailyShare(bill, y, m) {
  const total = billAmountForMonth(bill, y, m);
  const work = daysInMonth(y, m) - countMondays(y, m);
  return work > 0 ? total / work : 0;
}
function billShareForDate(bill, dateStr) {
  const d = parseDate(dateStr);
  if (d.getDay() === 1) return 0;
  return billDailyShare(bill, d.getFullYear(), d.getMonth());
}
function totalBillsForDate(dateStr) {
  return state.bills.reduce((s, b) => s + billShareForDate(b, dateStr), 0);
}

/* --- Transaction calculations --- */
function txForDate(dateStr) { return state.transactions.filter(t => t.date === dateStr); }
function sumTx(dateStr, type) { return txForDate(dateStr).filter(t => t.type === type).reduce((s,t) => s + t.amount, 0); }
function daySummary(dateStr) {
  const income = sumTx(dateStr, 'income');
  const expense = sumTx(dateStr, 'expense');
  const purchase = sumTx(dateStr, 'purchase');
  const bills = totalBillsForDate(dateStr);
  return { income, expense, purchase, bills, net: income - expense - purchase - bills };
}
function weekSummary(start) {
  let income = 0, expense = 0, purchase = 0, bills = 0;
  for (let i = 0; i < 7; i++) {
    const s = daySummary(ymd(addDays(start, i)));
    income += s.income; expense += s.expense; purchase += s.purchase; bills += s.bills;
  }
  return { income, expense, purchase, bills, net: income - expense - purchase - bills };
}
function monthSummary(y, m) {
  let income = 0, expense = 0, purchase = 0, bills = 0;
  const days = daysInMonth(y, m);
  for (let i = 1; i <= days; i++) {
    const s = daySummary(ymd(new Date(y, m, i)));
    income += s.income; expense += s.expense; purchase += s.purchase; bills += s.bills;
  }
  return { income, expense, purchase, bills, net: income - expense - purchase - bills };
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
  return `Активна за ${MONTHS[m]}: <strong>${fmtGBP(billAmountForMonth(bill, y, m))}</strong> ` +
    (confirmed ? '<span class="badge-ok">✓ потвърдено</span>' : '<span class="badge-info">прогноза</span>') +
    ` · Дневна част: <strong>${fmtGBP(billDailyShare(bill, y, m))}</strong> · Дни без пн: ${work}/${daysInMonth(y,m)}`;
}

/* --- Views --- */
function render() {
  const app = document.getElementById('app');
  if (currentView === 'week') app.innerHTML = renderWeekView();
  else if (currentView === 'bills') app.innerHTML = renderBillsView();
  else if (currentView === 'report') app.innerHTML = renderReportView();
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
          ${!isMonday && sum.bills ? `<span class="t-bills">🧾 ${fmtGBP(sum.bills)}</span>` : ''}
          ${!sum.income && !sum.expense && !sum.purchase && !sum.bills ? '<span style="color:var(--muted);font-size:12px">няма записи</span>' : ''}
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
      <div class="sum-card"><div class="label">Сметки</div><div class="value bills">${fmtGBP(s.bills)}</div></div>
      <div class="sum-card"><div class="label">Резултат</div><div class="value net ${s.net<0?'neg':''}">${fmtGBP(s.net)}</div></div>
      <div class="sum-card wide"><div class="label">🛒 Покупки</div><div class="value pur">${fmtGBP(s.purchase)}</div></div>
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
        <td class="r bills">${sum.bills ? fmtGBP(sum.bills) : '—'}</td>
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
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Покуп.</th><th class="r">Сметки</th><th class="r">Рез.</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <th>Общо</th>
          <th class="r in">${fmtGBP(s.income)}</th>
          <th class="r out">${fmtGBP(s.expense)}</th>
          <th class="r pur">${fmtGBP(s.purchase)}</th>
          <th class="r bills">${fmtGBP(s.bills)}</th>
          <th class="r net">${fmtGBP(s.net)}</th>
        </tr></tfoot>
      </table>
      <div class="report-note">Z отчет от понеделник до неделя. Понеделник е неработен – месечните сметки не се разпределят на него.</div>`;
  } else {
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth(), s = monthSummary(y, m);
    let billRows = state.bills.map(b => `<tr><td>${escapeHtml(b.name)}</td><td class="r">${fmtGBP(billAmountForMonth(b, y
