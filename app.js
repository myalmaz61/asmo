const STORAGE_KEY = 'aroma-app-v5';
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
let modalState = { open: false, date: null, type: 'expense', editId: null, view: 'tx', billId: null };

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
function monthSummary(y, m) {
  let income = 0, expense = 0, bills = 0;
  for (let i = 1; i <= daysInMonth(y,m); i++) {
    const s = daySummary(ymd(new Date(y, m, i)));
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
  else app.innerHTML = renderMoreView();
  
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.toggle('active', b.dataset.view === currentView));
}

function renderWeekView() {
  const start = currentWeekStart, end = addDays(start, 6), s = weekSummary(start);
  const dateStr = `${start.getDate()}.${start.getMonth()+1} – ${end.getDate()}.${end.getMonth()+1}.${end.getFullYear()} г.`;
  
  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), ds = ymd(d), sum = daySummary(ds);
    const isMonday = d.getDay() === 1;
    daysHtml += `
      <div class="day-item">
        <div class="day-header"><span>${DAYS_FULL[d.getDay()].charAt(0).toUpperCase() + DAYS_FULL[d.getDay()].slice(1)}</span><span>${fmtGBP(sum.net)}</span></div>
        <div class="day-meta"><span>${d.getDate()}.${d.getMonth()+1} ${isMonday?'· Затворено':''}</span></div>
        <div class="day-buttons">
          <button class="btn-day" data-action="open-day" data-date="${ds}" data-type="income">+ Приход</button>
          <button class="btn-day" data-action="open-day" data-date="${ds}" data-type="expense">+ Разход</button>
        </div>
      </div>`;
  }

  return `
    <div class="section-title">ФИНАНСОВ ПРЕГЛЕД</div>
    <div class="page-title">Седмицата</div>
    <div class="week-nav">
      <button data-action="prev-week">‹</button>
      <div class="week-label">${dateStr}</div>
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
    </div>
    <div class="quick-actions">
      <button class="btn-quick primary" data-action="open-day" data-date="${ymd(new Date())}" data-type="income">+ Приход</button>
      <button class="btn-quick secondary" data-action="open-day" data-date="${ymd(new Date())}" data-type="expense">+ Разход</button>
    </div>
    <div class="details-toggle" data-action="toggle-details">Виж подробности <span>${showDetails ? '▲' : '▼'}</span></div>
    <div class="details-content ${showDetails ? 'open' : ''}">
      <h3 style="margin-top:0;">Разбивка по дни</h3>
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
      const amountToShow = billAmountForMonth(b, y, m);
      listHtml += `
        <div class="bill-card">
          <div class="bill-top">
            <span>${escapeHtml(b.name)}</span>
            <span>${fmtGBP(amountToShow)}</span>
          </div>
          <div class="bill-sub">
            ${isActual ? '<strong style="color:var(--primary);">Реална сума</strong>' : 'Прогноза (за всички месеци)'}
          </div>
          <div class="bill-actions">
            <button class="btn-bill" data-action="edit-bill-forecast" data-id="${b.id}">Прогноза</button>
            <button class="btn-bill primary" data-action="edit-bill-actual" data-id="${b.id}">Потвърди</button>
            <button class="btn-bill danger" data-action="delete-bill" data-id="${b.id}">Изтрий</button>
          </div>
        </div>`;
    });
  }
  const total = state.bills.reduce((s, b) => s + billAmountForMonth(b, y, m), 0);

  return `
    <div class="section-title">РАЗПРЕДЕЛЕНИ РАЗХОДИ</div>
    <div class="page-title">Месечни сметки</div>
    <p class="sub-desc">
      Въведи първоначална прогноза. Когато дойде фактурата, натисни "Потвърди", за да въведеш реалната сума за месеца.
    </p>

    <select class="month-select" data-action="change-month">
      ${options}
    </select>

    <div class="bills-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
      <h3 style="margin:0; font-size:16px;">Сметки за месеца</h3>
      <button style="background:var(--card); border:1px solid var(--border); padding:8px 16px; border-radius:20px; font-weight:600; font-size:13px; color:var(--primary);" data-action="add-bill">+ Добави сметка</button>
    </div>

    <div class="bills-total">
      <span>Общо за ${MONTHS[m]} ${y} г.</span>
      <span>${fmtGBP(total)}</span>
    </div>

    ${listHtml}`;
}

function renderRecordsView() {
  const start = currentWeekStart, end = addDays(start, 6);
  const dateStr = `${start.getDate()}.${start.getMonth()+1} – ${end.getDate()}.${end.getMonth()+1}.${end.getFullYear()} г.`;
  
  const txs = state.transactions
    .filter(t => parseDate(t.date) >= start && parseDate(t.date) <= end)
    .sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  let txHtml = txs.length ? txs.map(t => `
    <div class="tx-card">
      <div class="tx-header">
        <span>${escapeHtml(t.category)}</span>
        <span class="tx-amt ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
      </div>
      <div class="tx-meta">${t.date} · ${t.type === 'income' ? 'Приход' : 'Разход'} ${t.isTurnover ? '· Дневен оборот' : ''}</div>
      <div class="tx-actions">
        <button class="btn-sm edit" data-action="edit-tx" data-id="${t.id}">Редактирай</button>
        <button class="btn-sm del" data-action="delete-tx" data-id="${t.id}">Изтрий</button>
      </div>
    </div>`).join('') : '<div class="empty">Няма записи за тази седмица</div>';

  return `
    <div class="section-title">ВСЯКА ОПЕРАЦИЯ</div>
    <div class="page-title">Записи</div>
    <div class="week-nav">
      <button data-action="prev-week">‹</button>
      <div class="week-label">${dateStr}</div>
      <button data-action="next-week">›</button>
    </div>
    <div class="quick-actions">
      <button class="btn-quick primary" data-action="open-day" data-date="${ymd(new Date())}" data-type="income">+ Приход</button>
      <button class="btn-quick secondary" data-action="open-day" data-date="${ymd(new Date())}" data-type="expense">+ Разход</button>
    </div>
    <button class="btn-full-green" data-action="open-turnover" data-date="${ymd(new Date())}">
      Въведи дневен оборот (Cash + Card) <span>›</span>
    </button>
    ${txHtml}`;
}

function renderReportsView() {
  const start = currentWeekStart, sWeek = weekSummary(start);
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth(), sMonth = monthSummary(y, m);
  
  return `
    <div class="page-title">Отчети</div>
    <h3 style="margin-top:20px; font-size:16px;">Седмичен отчет</h3>
    <div class="sum-card" style="margin-bottom:16px;">
      <div class="tx-meta">${start.getDate()}.${start.getMonth()+1} – ${addDays(start,6).getDate()}.${addDays(start,6).getMonth()+1}</div>
      <div class="summary-row">
        <div><div class="label">Приходи</div><div class="value in">${fmtGBP(sWeek.income)}</div></div>
        <div><div class="label">Разходи</div><div class="value out">${fmtGBP(sWeek.expense)}</div></div>
      </div>
      <div style="display:flex; justify-content:space-between; margin-top:12px; border-top:1px solid var(--border); padding-top:12px;">
        <span class="label">Резултат</span>
        <span class="tx-amt ${sWeek.net < 0 ? 'out' : 'in'}">${fmtGBP(sWeek.net)}</span>
      </div>
    </div>

    <h3 style="margin-top:24px; font-size:16px;">Месечен отчет</h3>
    <div class="sum-card">
      <div class="tx-meta">${MONTHS[m]} ${y} г.</div>
      <div class="summary-row">
        <div><div class="label">Приходи</div><div class="value in">${fmtGBP(sMonth.income)}</div></div>
        <div><div class="label">Разходи</div><div class="value out">${fmtGBP(sMonth.expense)}</div></div>
      </div>
      <div style="display:flex; justify-content:space-between; margin-top:12px; border-top:1px solid var(--border); padding-top:12px;">
        <span class="label">Резултат</span>
        <span class="tx-amt ${sMonth.net < 0 ? 'out' : 'in'}">${fmtGBP(sMonth.net)}</span>
      </div>
    </div>
    
    <button class="btn-quick secondary" style="width:100%; margin-top:20px;" onclick="alert('Функцията за CSV експорт ще бъде добавена скоро!')">Изтегли седмичен CSV</button>
  `;
}

function renderMoreView() {
  return `
    <div class="section-title">НАСТРОЙКИ И ЗАЩИТА</div>
    <div class="page-title">Още</div>
    
    <div class="bill-card">
      <div class="bill-top">Архив и възстановяване</div>
      <div class="bill-sub">Данните се пазят само на телефона. Направи си архив преди да преинсталираш приложението.</div>
      <button class="btn-quick primary" style="width:100%; margin-bottom:12px;" onclick="exportData()">Изтегли пълен JSON архив</button>
      <div style="text-align:center; color:var(--muted); font-size:12px;">Версия 5.0 · Aroma</div>
    </div>
  `;
}

window.exportData = function() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
  const dlAnchorElem = document.createElement('a');
  dlAnchorElem.setAttribute("href", dataStr);
  dlAnchorElem.setAttribute("download", "aroma_backup_" + ymd(new Date()) + ".json");
  dlAnchorElem.click();
};

/* Modals */
function openDay(dateStr, type, editId = null) {
  modalState = { open: true, date: dateStr, type: type === 'view' ? 'expense' : type, editId, view: 'tx', billId: null };
  renderModal();
}

function openTurnover(dateStr) {
  modalState = { open: true, date: dateStr, view: 'turnover', billId: null };
  renderModal();
}

function openBillModal(id, isActual) {
  const bill = state.bills.find(b => b.id === id);
  if (!bill) return;
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
  
  modalState = { open: true, view: isActual ? 'bill-actual' : 'bill-forecast', billId: id };
  const mEl = document.getElementById('modal');
  mEl.classList.remove('hidden');
  
  let content = '';
  if (isActual) {
    const currentActual = (bill.actuals && bill.actuals[monthKey(y, m)] != null) ? bill.actuals[monthKey(y, m)] : '';
    content = `
      <label style="font-size:13px; font-weight:600;">Реална сума за ${MONTHS[m]} ${y} г. (£)</label>
      <input type="number" step="0.01" min="0" name="actual" value="${currentActual}" placeholder="Въведи реалната сума..." required>
    `;
  } else {
    content = `
      <label style="font-size:13px; font-weight:600;">Прогнозна сума за всеки месец (£)</label>
      <input type="number" step="0.01" min="0" name="forecast" value="${bill.forecast || 0}" required>
    `;
  }

  mEl.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${isActual ? 'Потвърждаване' : 'Прогноза'}: ${escapeHtml(bill.name)}</h2>
        <button class="btn-close" data-action="close-modal">✕</button>
      </div>
      <form id="edit-bill-form" class="tx-form" data-id="${id}" data-mode="${isActual ? 'actual' : 'forecast'}">
        ${content}
        <button type="submit" class="btn-submit">Запази</button>
      </form>
    </div>`;
}

function renderModal() {
  const mEl = document.getElementById('modal');
  mEl.classList.remove('hidden');
  const d = parseDate(modalState.date);
  
  if (modalState.view === 'turnover') {
    const dateStr = modalState.date;
    const cashTx = state.transactions.find(t => t.date === dateStr && t.isTurnover && t.category === 'В брой');
    const cardTx = state.transactions.find(t => t.date === dateStr && t.isTurnover && t.category === 'Карта');
    
    mEl.innerHTML = `
      <div class="modal-backdrop" data-action="close-modal"></div>
      <div class="modal-sheet">
        <div class="modal-header">
          <h2>Дневен оборот</h2>
          <button class="btn-close" data-action="close-modal">✕</button>
        </div>
        <form id="turnover-form" class="tx-form">
          <p style="margin:0 0 10px 0; font-size:13px; color:var(--muted);">Въведи сумите от Z отчета за ${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}</p>
          <label style="font-size:13px; font-weight:600;">В брой · Cash (£)</label>
          <input type="number" step="0.01" min="0" name="cash" value="${cashTx ? cashTx.amount : ''}" placeholder="0.00">
          <label style="font-size:13px; font-weight:600;">С карта · Card (£)</label>
          <input type="number" step="0.01" min="0" name="card" value="${cardTx ? cardTx.amount : ''}" placeholder="0.00">
          <button type="submit" class="btn-submit">Запази оборота</button>
        </form>
      </div>`;
    return;
  }

  const dateLabel = `${DAYS_FULL[d.getDay()].toUpperCase()}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  let editTx = modalState.editId ? state.transactions.find(t => t.id === modalState.editId) : null;
  if (editTx) modalState.type = editTx.type;

  mEl.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${dateLabel}</h2>
        <button class="btn-close" data-action="close-modal">✕</button>
      </div>
      ${!editTx ? `
      <div class="modal-tabs">
        <button data-modal-type="income" class="${modalState.type==='income'?'active':''}">Приходи</button>
        <button data-modal-type="expense" class="${modalState.type==='expense'?'active':''}">Разходи</button>
      </div>` : ''}
      <form id="add-tx-form" class="tx-form">
        <input type="number" step="0.01" min="0.01" name="amount" placeholder="Сума £" required value="${editTx ? editTx.amount : ''}">
        <input type="text" name="category" placeholder="Категория (напр. храна)" autocomplete="off" value="${editTx ? escapeHtml(editTx.category) : ''}">
        <button type="submit" class="btn-submit">
          ${editTx ? 'Запази промените' : (modalState.type === 'income' ? 'Добави приход' : 'Добави разход')}
        </button>
      </form>
    </div>`;
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
  modalState.open = false;
}

/* Events */
document.addEventListener('click', e => {
  const nav = e.target.closest('.bottom-nav button');
  if (nav) { currentView = nav.dataset.view; render(); return; }

  const mt = e.target.closest('[data-modal-type]');
  if (mt) { modalState.type = mt.dataset.modalType; renderModal(); return; }

  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'prev-week') { currentWeekStart = addDays(currentWeekStart, -7); render(); }
  else if (action === 'next-week') { currentWeekStart = addDays(currentWeekStart, 7); render(); }
  else if (action === 'open-day') { openDay(btn.dataset.date, btn.dataset.type); }
  else if (action === 'open-turnover') { openTurnover(btn.dataset.date); }
  else if (action === 'edit-tx') { 
    const tx = state.transactions.find(t => t.id === btn.dataset.id);
    if(tx) openDay(tx.date, tx.type, tx.id);
  }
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
  else if (action === 'edit-bill-forecast') { openBillModal(btn.dataset.id, false); }
  else if (action === 'edit-bill-actual') { openBillModal(btn.dataset.id, true); }
  else if (action === 'delete-tx') {
    if (confirm('Изтрий записа?')) {
      state.transactions = state.transactions.filter(t => t.id !== btn.dataset.id);
      saveState(); render();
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
  e.preventDefault();
  
  if (e.target.id === 'edit-bill-form') {
    const fd = new FormData(e.target);
    const id = e.target.dataset.id;
    const mode = e.target.dataset.mode;
    const bill = state.bills.find(b => b.id === id);
    if (!bill) return;

    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
    if (!bill.actuals) bill.actuals = {};

    if (mode === 'forecast') {
      bill.forecast = parseFloat(fd.get('forecast')) || 0;
    } else {
      const actualVal = fd.get('actual');
      if (actualVal === '' || isNaN(parseFloat(actualVal))) {
        delete bill.actuals[monthKey(y, m)];
      } else {
        bill.actuals[monthKey(y, m)] = parseFloat(actualVal);
      }
    }
    
    saveState();
    closeModal();
    render();
    return;
  }

  if (e.target.id === 'turnover-form') {
    const fd = new FormData(e.target);
    const cash = parseFloat(fd.get('cash')) || 0;
    const card = parseFloat(fd.get('card')) || 0;
    const dateStr = modalState.date;

    state.transactions = state.transactions.filter(t => !(t.date === dateStr && t.isTurnover));

    if (cash > 0) state.transactions.push({ id: Date.now().toString()+'c', date: dateStr, type: 'income', amount: cash, category: 'В брой', isTurnover: true });
    if (card > 0) state.transactions.push({ id: Date.now().toString()+'k', date: dateStr, type: 'income', amount: card, category: 'Карта', isTurnover: true });
    
    saveState();
    closeModal();
    render();
    return;
  }
  
  if (e.target.id === 'add-tx-form') {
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
    closeModal();
    render();
  }
});

/* Init */
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
