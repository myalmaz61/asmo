const STORAGE_KEY = 'aroma-app-v2';
const MONTHS = ['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];
const DAYS_FULL = ['неделя','понеделник','вторник','сряда','четвъртък','петък','събота'];

/* Helpers */
function ymd(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function parseDate(s) { return new Date(s + 'T12:00:00'); }
function addDays(d, n) { const c = new Date(d); c.setDate(c.getDate()+n); return c; }
function mondayOf(d) { const c = new Date(d); c.setHours(12,0,0,0); const day = c.getDay(); c.setDate(c.getDate() + (day === 0 ? -6 : 1 - day)); return c; }
function daysInMonth(y, m) { return new Date(y, m+1, 0).getDate(); }
function countMondays(y, m) { let c = 0; for (let i = 1; i <= daysInMonth(y,m); i++) if (new Date(y,m,i).getDay() === 1) c++; return c; }
function monthKey(y, m) { return `${y}-${String(m+1).padStart(2,'0')}`; }
function fmtGBP(n) { const v = Math.round(n * 100) / 100; return (v < 0 ? '−' : '') + '£' + Math.abs(v).toFixed(2); }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* State */
let state = JSON.parse(localStorage.getItem(STORAGE_KEY)) || { bills: [], transactions: [], recentCategories: [] };
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

let currentView = 'week';
let currentWeekStart = mondayOf(new Date());
let currentMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let showDetails = false;
let modalState = { open: false, date: null, type: 'expense', editId: null };

/* Calc */
function billAmountForMonth(bill, y, m) {
  const actual = bill.actuals && bill.actuals[monthKey(y, m)];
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
function totalBillsForDate(dateStr) { return state.bills.reduce((s, b) => s + billShareForDate(b, dateStr), 0); }
function txForDate(dateStr) { return state.transactions.filter(t => t.date === dateStr); }
function sumTx(dateStr, type) { return txForDate(dateStr).filter(t => t.type === type).reduce((s,t) => s + t.amount, 0); }
function daySummary(dateStr) {
  const income = sumTx(dateStr, 'income'), expense = sumTx(dateStr, 'expense'), bills = totalBillsForDate(dateStr);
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

/* Views */
function render() {
  const app = document.getElementById('app');
  if (currentView === 'week') app.innerHTML = renderWeekView();
  else if (currentView === 'bills') app.innerHTML = renderBillsView();
  else if (currentView === 'records') app.innerHTML = renderRecordsView();
  else if (currentView === 'reports') app.innerHTML = renderReportsView();
  else app.innerHTML = '<div class="empty">Още настройки (в процес на разработка)</div>';
  
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.toggle('active', b.dataset.view === currentView));
}

function renderWeekView() {
  const start = currentWeekStart, end = addDays(start, 6), s = weekSummary(start);
  const dateStr = `${start.getDate()}.${start.getMonth()+1} – ${end.getDate()}.${end.getMonth()+1}.${end.getFullYear()} г.`;
  
  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), ds = ymd(d), sum = daySummary(ds);
    const isMonday = d.getDay() === 1;
    const isToday = ds === ymd(new Date());
    
    daysHtml += `
      <div class="day-item">
        <div class="day-header">
          <span>${DAYS_FULL[d.getDay()].charAt(0).toUpperCase() + DAYS_FULL[d.getDay()].slice(1)}</span>
          <span>${fmtGBP(sum.net)}</span>
        </div>
        <div class="day-meta">
          <span>${d.getDate()}.${d.getMonth()+1} ${isToday ? '· Днес' : ''} ${isMonday ? '· Затворено' : ''}</span>
          <span>Разходи ${fmtGBP(sum.expense)}</span>
        </div>
        <div class="day-details">
          ${sum.income ? `Приходи: ${fmtGBP(sum.income)}<br>` : ''}
          ${!isMonday && sum.bills ? `Дял сметки: ${fmtGBP(sum.bills)}` : ''}
          ${!sum.income && !sum.expense && !sum.bills ? 'Няма въведени данни' : ''}
        </div>
        <div class="day-buttons">
          <button class="btn-day" data-action="open-day" data-date="${ds}" data-type="income">+ Приход</button>
          <button class="btn-day outline" data-action="open-day" data-date="${ds}" data-type="expense">+ Разход</button>
          <button class="btn-day outline" data-action="open-day" data-date="${ds}" data-type="view">Записи</button>
        </div>
      </div>`;
  }

  return `
    <div class="section-title">ФИНАНСОВ ПРЕГЛЕД</div>
    <div class="page-title">Седмицата <span>Тази седмица</span></div>

    <div class="week-nav">
      <button data-action="prev-week">‹</button>
      <div class="week-label">${dateStr}<span class="week-sub">Понеделник – неделя</span></div>
      <button data-action="next-week">›</button>
    </div>

    <div class="summary-row">
      <div class="sum-card"><div class="label">Приходи</div><div class="value in">${fmtGBP(s.income)}</div></div>
      <div class="sum-card"><div class="label">Разходи</div><div class="value out">${fmtGBP(s.expense)}</div></div>
    </div>

    <div class="result-card">
      <div class="label">Резултат за седмицата</div>
      <div class="value">${fmtGBP(s.net)}</div>
      <div class="desc">Приходи минус разходи, включително месечния дял</div>
      <div class="result-icon">↗</div>
    </div>

    <div class="quick-actions">
      <button class="btn-quick primary" data-action="open-day" data-date="${ymd(new Date())}" data-type="income">Cash + Card</button>
      <button class="btn-quick secondary" data-action="open-day" data-date="${ymd(new Date())}" data-type="expense">+ Разход</button>
    </div>

    <div class="details-toggle" data-action="toggle-details">
      Виж подробности <span>${showDetails ? '▲' : '▼'}</span>
    </div>
    <div class="details-content ${showDetails ? 'open' : ''}">
      <h3 style="margin-top:0; margin-bottom:12px; font-size:16px;">Разбивка</h3>
      <div class="breakdown-row"><span>Други приходи</span><strong>${fmtGBP(s.income)}</strong></div>
      <div class="breakdown-row"><span>Разходи</span><strong>${fmtGBP(s.expense)}</strong></div>
      <div class="breakdown-row"><span>Дял от месечните сметки</span><strong>${fmtGBP(s.bills)}</strong></div>
      
      <h3 style="margin-top:24px; margin-bottom:16px; font-size:16px;">Дни от седмицата</h3>
      ${daysHtml}
    </div>`;
}

function renderBillsView() {
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
  let options = '';
  for (let i = -3; i <= 3; i++) {
    const d = new Date(y, m + i, 1);
    options += `<option value="${monthKey(d.getFullYear(), d.getMonth())}" ${d.getMonth()===m ? 'selected' : ''}>${MONTHS[d.getMonth()].charAt(0).toUpperCase() + MONTHS[d.getMonth()].slice(1)} ${d.getFullYear()}</option>`;
  }

  let listHtml = '';
  if (!state.bills.length) listHtml = '<div class="empty">Няма добавени сметки</div>';
  else {
    state.bills.forEach(b => {
      const isActual = b.actuals && b.actuals[monthKey(y, m)] != null;
      listHtml += `
        <div class="bill-card">
          <div class="bill-top">
            <span>${escapeHtml(b.name)}</span>
            <span>${fmtGBP(billAmountForMonth(b, y, m))}</span>
          </div>
          <div class="bill-sub">
            ${isActual ? 'Реална сума' : 'Прогноза'} · от ${monthKey(y, m)}
          </div>
          <div class="bill-actions">
            <button class="btn-bill primary" data-action="edit-bill" data-id="${b.id}">Реална сума</button>
            <button class="btn-bill" data-action="edit-bill" data-id="${b.id}">Редакция</button>
            <button class="btn-bill danger" data-action="delete-bill" data-id="${b.id}">Изтрий</button>
          </div>
        </div>`;
    });
  }
  const total = state.bills.reduce((s, b) => s + billAmountForMonth(b, y, m), 0);

  return `
    <div class="section-title">РАЗПРЕДЕЛЕНИ РАЗХОДИ</div>
    <div class="page-title">Месечни сметки</div>
    <p style="color:var(--muted); font-size:13px; line-height:1.5; margin-bottom:20px;">
      Наем, ток, вода, счетоводство, заплати и HMRC се разпределят по календарни дни. Понеделник е неработен.
    </p>

    <select class="month-select" data-action="change-month">
      ${options}
    </select>

    <div class="bills-header">
      <h3 style="margin:0; font-size:16px;">Сметки за месеца</h3>
      <button class="btn-add" data-action="add-bill">+ Добави сметка</button>
    </div>

    <div class="bills-total">
      <span>Общо за ${MONTHS[m]} ${y} г.</span>
      <span>${fmtGBP(total)}</span>
    </div>

    ${listHtml}`;
}

function renderRecordsView() {
  return `<div class="page-title">Записи</div><div class="empty">Всички транзакции ще бъдат тук (в следваща версия).</div>`;
}

function renderReportsView() {
  return `<div class="page-title">Отчети</div><div class="empty">Z-отчетите ще бъдат тук (в следваща версия).</div>`;
}

/* Modal */
function openDay(dateStr, type, editId = null) {
  modalState = { open: true, date: dateStr, type: type === 'view' ? 'expense' : type, editId };
  renderModal();
}

function renderModal() {
  const m = document.getElementById('modal');
  m.classList.remove('hidden');
  const d = parseDate(modalState.date);
  const dateLabel = `${DAYS_FULL[d.getDay()].toUpperCase()}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  
  const txs = txForDate(modalState.date).filter(t => t.type === modalState.type);
  let txHtml = txs.length 
    ? txs.map(t => `
        <div class="tx-item">
          <div class="tx-item-info">
            <span class="tx-item-cat">${escapeHtml(t.category)}</span>
            <span class="tx-item-amt ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
          </div>
          <button class="btn-del" data-action="delete-tx" data-id="${t.id}">Изтрий</button>
        </div>`).join('')
    : '<div class="empty">Няма записи за този ден</div>';

  let editTx = modalState.editId ? state.transactions.find(t => t.id === modalState.editId) : null;

  m.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${dateLabel}</h2>
        <button class="btn-close" data-action="close-modal">✕</button>
      </div>
      <div class="modal-tabs">
        <button data-modal-type="income" class="${modalState.type==='income'?'active':''}">Приходи</button>
        <button data-modal-type="expense" class="${modalState.type==='expense'?'active':''}">Разходи</button>
      </div>
      
      <div class="tx-list">${txHtml}</div>

      <form id="add-tx-form" class="tx-form">
        <input type="number" step="0.01" min="0.01" name="amount" placeholder="Сума £" required value="${editTx ? editTx.amount : ''}">
        <input type="text" name="category" placeholder="Категория (напр. храна, транспорт)" autocomplete="off" value="${editTx ? escapeHtml(editTx.category) : ''}">
        <button type="submit" class="btn-submit">
          ${editTx ? 'Запази промените' : (modalState.type === 'income' ? 'Добави приход' : 'Добави разход')}
        </button>
      </form>
    </div>`;
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
  modalState = { open: false, date: null, type: 'expense', editId: null };
}

/* Events */
document.addEventListener('click', e => {
  const nav = e.target.closest('.bottom-nav button');
  if (nav) { currentView = nav.dataset.view; render(); return; }

  const mt = e.target.closest('[data-modal-type]');
  if (mt) { modalState.type = mt.dataset.modalType; modalState.editId = null; renderModal(); return; }

  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'prev-week') { currentWeekStart = addDays(currentWeekStart, -7); render(); }
  else if (action === 'next-week') { currentWeekStart = addDays(currentWeekStart, 7); render(); }
  else if (action === 'open-day') { openDay(btn.dataset.date, btn.dataset.type); }
  else if (action === 'close-modal') { closeModal(); }
  else if (action === 'toggle-details') { showDetails = !showDetails; render(); }
  else if (action === 'add-bill') {
    state.bills.push({ id: Date.now().toString(), name: 'Нова сметка', forecast: 0, actuals: {} });
    saveState(); render();
  }
  else if (action === 'delete-bill') {
    if (confirm('Изтрий сметката?')) {
      state.bills = state.bills.filter(b => b.id !== btn.dataset.id);
      saveState(); render();
    }
  }
  else if (action === 'delete-tx') {
    if (confirm('Изтрий записа?')) {
      state.transactions = state.transactions.filter(t => t.id !== btn.dataset.id);
      saveState(); renderModal(); render();
    }
  }
});

document.addEventListener('change', e => {
  if (e.target.dataset.action === 'change-month') {
    const [y, m] = e.target.value.split('-');
    currentMonthStart = new Date(parseInt(y), parseInt(m)-1, 1);
    render();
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
    const tx = state.transactions.find(t => t.id === modalState.editId);
    if (tx) { tx.amount = amount; tx.category = category || 'Без име'; }
  } else {
    state.transactions.push({
      id: Date.now().toString() + Math.random(),
      date: modalState.date,
      type: modalState.type,
      amount,
      category: category || (modalState.type === 'income' ? 'Приход' : 'Разход')
    });
  }
  saveState();
  renderModal();
  render();
});

/* Init */
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
