const STORAGE_KEY = 'moqt-otchet-v1';
const MONTHS = ['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];
const DAYS_FULL = ['неделя','понеделник','вторник','сряда','четвъртък','петък','събота'];
const DAYS_SHORT = ['нд','пн','вт','ср','чт','пт','сб'];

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
      s.recentCategories = s.recentCategories || [];
      return s;
    }
  } catch(e) {}
  return { version: 1, bills: [], transactions: [], recentCategories: [] };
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
  const income = sumTx(dateStr, 'income'), expense = sumTx(dateStr, 'expense');
  const bills = totalBillsForDate(dateStr);
  return { income, expense, bills, net: income - expense - bills };
}
function weekSummary(start) {
  let income = 0, expense = 0, bills = 0;
  for (let i = 0; i < 7; i++) {
    const s = daySummary(ymd(addDays(start, i)));
    income += s.income; expense += s.expense; bills += s.bills;
  }
  return { income, expense, bills, net: income - expense - bills };
}
function monthSummary(y, m) {
  let income = 0, expense = 0, bills = 0;
  const days = daysInMonth(y, m);
  for (let i = 1; i <= days; i++) {
    const s = daySummary(ymd(new Date(y, m, i)));
    income += s.income; expense += s.expense; bills += s.bills;
  }
  return { income, expense, bills, net: income - expense - bills };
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
          ${!isMonday && sum.bills ? `<span class="t-bills">🧾 ${fmtGBP(sum.bills)}</span>` : ''}
          ${!sum.income && !sum.expense && !sum.bills ? '<span style="color:var(--muted);font-size:12px">няма записи</span>' : ''}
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
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Сметки</th><th class="r">Резултат</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <th>Общо</th>
          <th class="r in">${fmtGBP(s.income)}</th>
          <th class="r out">${fmtGBP(s.expense)}</th>
          <th class="r bills">${fmtGBP(s.bills)}</th>
          <th class="r net">${fmtGBP(s.net)}</th>
        </tr></tfoot>
      </table>
      <div class="report-note">Z отчет от понеделник до неделя. Понеделник е неработен – месечните сметки не се разпределят на него.</div>`;
  } else {
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth(), s = monthSummary(y, m);
    let billRows = state.bills.map(b => `<tr><td>${escapeHtml(b.name)}</td><td class="r">${fmtGBP(billAmountForMonth(b, y, m))}</td></tr>`).join('');
    if (!billRows) billRows = '<tr><td colspan="2" class="empty">няма сметки</td></tr>';
    let dayRows = '';
    const days = daysInMonth(y, m);
    for (let i = 1; i <= days; i++) {
      const d = new Date(y, m, i), ds = ymd(d), sum = daySummary(ds);
      if (!sum.income && !sum.expense && !sum.bills) continue;
      dayRows += `<tr>
        <td>${d.getDate()} ${DAYS_SHORT[d.getDay()]}</td>
        <td class="r in">${sum.income ? fmtGBP(sum.income) : '—'}</td>
        <td class="r out">${sum.expense ? fmtGBP(sum.expense) : '—'}</td>
        <td class="r bills">${sum.bills ? fmtGBP(sum.bills) : '—'}</td>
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
        <div class="sum-card"><div class="label">Сметки</div><div class="value bills">${fmtGBP(s.bills)}</div></div>
        <div class="sum-card"><div class="label">Резултат</div><div class="value net ${s.net<0?'neg':''}">${fmtGBP(s.net)}</div></div>
      </div>
      <h3>Сметки за месеца</h3>
      <table class="report-table">
        <thead><tr><th>Сметка</th><th class="r">Сума</th></tr></thead>
        <tbody>${billRows}</tbody>
      </table>
      <h3>По дни</h3>
      <table class="report-table">
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Сметки</th><th class="r">Рез.</th></tr></thead>
        <tbody>${dayRows}</tbody>
      </table>`;
  }
  return `
    <div class="report-tabs">
      <button data-report-type="week" class="${isWeek?'active':''}">Седмичен Z</button>
      <button data-report-type="month" class="${!isWeek?'active':''}">Месечен Z</button>
    </div>
    ${body}`;
}

/* --- Modal --- */
function openDay(dateStr) {
  modalState = { open: true, date: dateStr, type: 'expense' };
  renderModal();
}
function closeModal() {
  modalState.open = false;
  const m = document.getElementById('modal');
  m.classList.add('hidden');
  m.innerHTML = '';
}
function renderModal() {
  const m = document.getElementById('modal');
  m.classList.remove('hidden');
  const d = parseDate(modalState.date);
  const dateLabel = `${DAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const filtered = txForDate(modalState.date).filter(t => t.type === modalState.type);
  let txHtml = filtered.length
    ? filtered.map(t => `<div class="tx-row">
        <span class="tx-cat">${escapeHtml(t.category)}</span>
        <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
        <button class="btn-icon danger" data-action="delete-tx" data-id="${t.id}">✕</button>
      </div>`).join('')
    : '<div class="empty">Няма записи</div>';
  const catList = state.recentCategories.map(c => `<option value="${escapeHtml(c)}">`).join('');
  m.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${dateLabel}</h2>
        <button class="btn-icon" data-action="close-modal">✕</button>
      </div>
      <div class="modal-tabs">
        <button data-modal-type="expense" class="${modalState.type==='expense'?'active':''}">Разход</button>
        <button data-modal-type="income" class="${modalState.type==='income'?'active':''}">Приход</button>
      </div>
      <div class="tx-list">${txHtml}</div>
      <form id="add-tx-form" class="tx-form">
        <input type="number" step="0.01" min="0.01" name="amount" placeholder="Сума £" required inputmode="decimal">
        <input type="text" name="category" placeholder="Категория (напр. храна, транспорт)" list="cat-list" autocomplete="off">
        <datalist id="cat-list">${catList}</datalist>
        <button type="submit" class="btn-primary">Добави ${modalState.type==='expense'?'разход':'приход'}</button>
      </form>
    </div>`;
}

/* --- Helpers --- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* --- Event delegation --- */
document.addEventListener('click', e => {
  const nav = e.target.closest('.bottom-nav button');
  if (nav) { currentView = nav.dataset.view; render(); return; }

  const rt = e.target.closest('[data-report-type]');
  if (rt) { currentReportType = rt.dataset.reportType; render(); return; }

  const mt = e.target.closest('[data-modal-type]');
  if (mt) { modalState.type = mt.dataset.modalType; renderModal(); return; }

  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'prev-week') { currentWeekStart = addDays(currentWeekStart, -7); render(); }
  else if (action === 'next-week') { currentWeekStart = addDays(currentWeekStart, 7); render(); }
  else if (action === 'prev-month') { currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 1); render(); }
  else if (action === 'next-month') { currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() + 1, 1); render(); }
  else if (action === 'open-day') { openDay(btn.dataset.date); }
  else if (action === 'close-modal') { closeModal(); }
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
    saveState(); renderModal(); render();
  }
});

document.addEventListener('change', e => {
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
    saveState(); updateBillsView();
  }
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'add-tx-form') return;
  e.preventDefault();
  const fd = new FormData(e.target);
  const amount = parseFloat(fd.get('amount'));
  const category = (fd.get('category') || '').trim();
  if (!amount || amount <= 0) return;
  state.transactions.push({
    id: uid(),
    date: modalState.date,
    type: modalState.type,
    amount,
    category: category || (modalState.type === 'income' ? 'Приход' : 'Разход')
  });
  if (category) {
    state.recentCategories = [category, ...state.recentCategories.filter(c => c !== category)].slice(0, 5);
  }
  saveState();
  e.target.querySelector('[name="amount"]').value = '';
  e.target.querySelector('[name="category"]').value = '';
  renderModal();
  render();
});

/* --- Init --- */
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
