const STORAGE_KEY = 'moqt-otchet-v1';
const THEME_KEY = 'moqt-otchet-theme';
const HAPTICS_KEY = 'moqt-otchet-haptics';
const MONTHS = ['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];
const DAYS_FULL = ['неделя','понеделник','вторник','сряда','четвъртък','петък','събота'];
const DAYS_SHORT = ['нд','пн','вт','ср','чт','пт','сб'];
const TX_LABELS = { income: 'Приход', expense: 'Разход' };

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
function fmtDateShort(iso) {
  if (!iso) return '';
  const p = iso.split('-');
  if (p.length !== 3) return iso;
  return `${p[2]}.${p[1]}`;
}
function fmtGBP(n) {
  const v = Math.round(n * 100) / 100;
  const sign = v < 0 ? '−' : '';
  return sign + '£' + Math.abs(v).toFixed(2);
}
function fmtGBPShort(n) {
  const v = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (v < 10) return sign + '£' + v.toFixed(1);
  if (v < 1000) return sign + '£' + Math.round(v);
  if (v < 10000) return sign + '£' + (v/1000).toFixed(1) + 'к';
  return sign + '£' + Math.round(v/1000) + 'к';
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function csvEscape(s) {
  if (s == null) return '';
  const str = String(s);
  if (str.includes(',') || str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/* --- V27: съвпадение на сума с текстова заявка --- */
function amountMatchesQuery(amount, rawQuery) {
  if (typeof amount !== 'number' || !isFinite(amount)) return false;
  if (!rawQuery) return false;
  const norm = String(rawQuery).replace(/[\s£]/g, '').replace(/,/g, '.');
  if (!/^\d+(\.\d*)?$/.test(norm)) return false;
  return amount.toFixed(2).includes(norm);
}

/* --- V28: транслитерация BG → Latin --- */
function transliterate(str) {
  if (str == null) return '';
  const map = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'sht','ъ':'a','ь':'y','ю':'yu','я':'ya',
    'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Е':'E','Ж':'Zh','З':'Z','И':'I','Й':'Y','К':'K','Л':'L','М':'M','Н':'N','О':'O','П':'P','Р':'R','С':'S','Т':'T','У':'U','Ф':'F','Х':'H','Ц':'Ts','Ч':'Ch','Ш':'Sh','Щ':'Sht','Ъ':'A','Ь':'Y','Ю':'Yu','Я':'Ya'
  };
  return String(str).replace(/[\u0400-\u04FF]/g, ch => map[ch] || ch);
}

/* --- V31: Theme (3-state: auto / light / dark) --- */
function getSavedTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
  return null;
}
function getEffectiveTheme() {
  const saved = getSavedTheme();
  if (saved === 'light' || saved === 'dark') return saved;
  return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}
function applyTheme() {
  const effective = getEffectiveTheme();
  const saved = getSavedTheme() || 'auto';
  document.documentElement.setAttribute('data-theme', effective);
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    if (saved === 'auto') {
      btn.textContent = '🌗';
      btn.title = 'Тема: Авто (следва системата)';
      btn.setAttribute('aria-label', 'Тема: Авто. Натисни за светла');
    } else if (saved === 'light') {
      btn.textContent = '☀️';
      btn.title = 'Тема: Светла';
      btn.setAttribute('aria-label', 'Тема: Светла. Натисни за тъмна');
    } else {
      btn.textContent = '🌙';
      btn.title = 'Тема: Тъмна';
      btn.setAttribute('aria-label', 'Тема: Тъмна. Натисни за авто');
    }
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effective === 'dark' ? '#4b90f7' : '#2563eb');
  }
}
function toggleTheme() {
  const cur = getSavedTheme() || 'auto';
  let next;
  if (cur === 'auto') next = 'light';
  else if (cur === 'light') next = 'dark';
  else next = 'auto';
  localStorage.setItem(THEME_KEY, next);
  applyTheme();
}
function initTheme() {
  applyTheme();
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if ((getSavedTheme() || 'auto') === 'auto') {
        applyTheme();
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', handler);
    else if (mq.addListener) mq.addListener(handler);
  }
}

/* --- V33: Haptic feedback --- */
function getHapticsEnabled() {
  const v = localStorage.getItem(HAPTICS_KEY);
  if (v === '1') return true;
  if (v === '0') return false;
  return true;
}
function haptic(pattern) {
  if (!getHapticsEnabled()) return;
  if (typeof navigator.vibrate !== 'function') return;
  try { navigator.vibrate(pattern); } catch(e) {}
}
function applyHapticsUi() {
  const btn = document.getElementById('haptics-toggle');
  if (!btn) return;
  const on = getHapticsEnabled();
  btn.textContent = on ? '📳' : '🔕';
  btn.title = on ? 'Вибрация: Вкл' : 'Вибрация: Изкл';
  btn.setAttribute('aria-label', on ? 'Изключи вибрацията' : 'Включи вибрацията');
}
function toggleHaptics() {
  const cur = getHapticsEnabled();
  localStorage.setItem(HAPTICS_KEY, cur ? '0' : '1');
  applyHapticsUi();
  haptic(15);
}
function initHaptics() {
  applyHapticsUi();
}

/* --- V34: PWA install banner --- */
let deferredInstallPrompt = null;

function getInstallDismissedUntil() {
  const v = localStorage.getItem('moqt-otchet-install-dismiss');
  if (!v) return 0;
  const t = parseInt(v, 10);
  return isNaN(t) ? 0 : t;
}
function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
         window.navigator.standalone === true;
}
function canShowInstallBanner() {
  if (!deferredInstallPrompt) return false;
  if (isStandalone()) return false;
  if (Date.now() < getInstallDismissedUntil()) return false;
  return true;
}
function showInstallBanner() {
  if (!canShowInstallBanner()) return;
  const banner = document.getElementById('install-banner');
  if (!banner) return;
  banner.classList.add('show');
  document.body.classList.add('install-banner-visible');
}
function hideInstallBanner() {
  const banner = document.getElementById('install-banner');
  if (banner) banner.classList.remove('show');
  document.body.classList.remove('install-banner-visible');
}
function dismissInstallBanner(days) {
  const until = Date.now() + (days || 30) * 24 * 60 * 60 * 1000;
  localStorage.setItem('moqt-otchet-install-dismiss', String(until));
  hideInstallBanner();
}
async function triggerInstall() {
  if (!deferredInstallPrompt) return;
  haptic(10);
  hideInstallBanner();
  try {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice && choice.outcome === 'accepted') {
      haptic(20);
    } else {
      dismissInstallBanner(7);
    }
  } catch(e) {
    deferredInstallPrompt = null;
  }
}
function initInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (canShowInstallBanner()) {
      setTimeout(showInstallBanner, 1200);
    }
  });
  window.addEventListener('appinstalled', () => {
    hideInstallBanner();
    deferredInstallPrompt = null;
    haptic(20);
  });
  if (isStandalone()) {
    hideInstallBanner();
  }
}

/* --- State --- */
let state = loadState();
let currentView = 'week';
let currentWeekStart = mondayOf(new Date());
let currentMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let currentReportType = 'week';
let currentLogType = 'all';
let currentLogSearch = '';
let currentLogDateFrom = '';
let currentLogDateTo = '';
let logDateFilterOpen = false;
let modalState = { open: false, date: null, type: 'expense', editId: null, pendingFill: null };
let textExportState = { open: false, text: '', title: '' };
let lastDeleted = null;
let toastTimer = null;
let pendingAnim = null;

function migrateState(s) {
  s.bills = s.bills || [];
  s.transactions = s.transactions || [];
  s.budgets = s.budgets || {};
  s.templates = s.templates || [];
  s.recentCategories = s.recentCategories || {};
  s.recentCategories.income = s.recentCategories.income || [];
  s.recentCategories.expense = s.recentCategories.expense || [];
  delete s.recentCategories.purchase;

  let migrated = false;
  s.transactions.forEach(t => {
    if (t.type === 'purchase') { t.type = 'expense'; migrated = true; }
  });
  s.templates.forEach(t => {
    if (t.type === 'purchase') { t.type = 'expense'; migrated = true; }
  });
  if (s.budgets) {
    Object.keys(s.budgets).forEach(k => {
      if (s.budgets[k] && s.budgets[k].purchase != null) {
        delete s.budgets[k].purchase;
        migrated = true;
      }
    });
  }
  s.version = 5;
  return migrated;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const migrated = migrateState(s);
      if (migrated) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch(e) {}
      }
      return s;
    }
  } catch(e) {}
  return { version: 5, bills: [], transactions: [], budgets: {}, templates: [], recentCategories: { income: [], expense: [] } };
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

/* --- Helpers --- */
function txById(id) { return state.transactions.find(t => t.id === id); }
function updateRecentCategory(type, category) {
  if (!category) return;
  const arr = state.recentCategories[type] || [];
  state.recentCategories[type] = [category, ...arr.filter(c => c !== category)].slice(0, 5);
}
function getBudget(y, m, type) {
  const key = monthKey(y, m);
  const b = state.budgets && state.budgets[key];
  return b && b[type] != null ? Number(b[type]) : 0;
}
function setBudget(y, m, type, val) {
  const key = monthKey(y, m);
  if (!state.budgets) state.budgets = {};
  if (!state.budgets[key]) state.budgets[key] = {};
  if (val == null || isNaN(val) || val <= 0) delete state.budgets[key][type];
  else state.budgets[key][type] = Math.round(Number(val) * 100) / 100;
  if (Object.keys(state.budgets[key]).length === 0) delete state.budgets[key];
  saveState();
}

/* --- Date comparison helpers --- */
function isThisWeek() {
  return ymd(currentWeekStart) === ymd(mondayOf(new Date()));
}
function isThisMonth() {
  const now = new Date();
  return currentMonthStart.getFullYear() === now.getFullYear() &&
         currentMonthStart.getMonth() === now.getMonth();
}
function todayBtnHtml(isCurrent) {
  return `<button class="btn-small" data-action="go-today" ${isCurrent ? 'disabled' : ''} style="margin-left:6px;${isCurrent ? 'opacity:0.4' : ''}">Днес</button>`;
}

/* --- V30: Плаващ бутон „Днес" --- */
function updateFabToday() {
  const fab = document.getElementById('fab-today');
  if (!fab) return;
  let shouldShow = false;
  if (currentView === 'week') {
    shouldShow = !isThisWeek();
  } else if (currentView === 'bills') {
    shouldShow = !isThisMonth();
  } else if (currentView === 'report') {
    if (currentReportType === 'week') shouldShow = !isThisWeek();
    else if (currentReportType === 'month') shouldShow = !isThisMonth();
  } else if (currentView === 'log') {
    const isGlobal = !!(currentLogSearch.trim() || currentLogDateFrom || currentLogDateTo);
    if (!isGlobal) shouldShow = !isThisMonth();
  }
  fab.classList.toggle('show', shouldShow);
}

/* --- Bill calculations --- */
function billAmountForMonth(bill, y, m) {
  const key = monthKey(y, m);
  const actual = bill.actuals && bill.actuals[key];
  return (actual != null && !isNaN(actual)) ? Number(actual) : Number(bill.forecast || 0);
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

function weeklyExpensesTotal(weekStart) {
  let total = 0;
  for (let i = 0; i < 7; i++) total += sumTx(ymd(addDays(weekStart, i)), 'expense');
  return total;
}
function distributedExpenseForDate(dateStr) {
  const d = parseDate(dateStr);
  const dow = d.getDay();
  if (dow === 1) return 0;
  const weekStart = mondayOf(d);
  const totalCents = Math.round(weeklyExpensesTotal(weekStart) * 100);
  const base = Math.floor(totalCents / 6);
  const remainder = totalCents - base * 6;
  const idx = dow === 0 ? 5 : dow - 2;
  const cents = idx >= (6 - remainder) ? base + 1 : base;
  return cents / 100;
}

function daySummary(dateStr) {
  const income = sumTx(dateStr, 'income');
  const rawExpense = sumTx(dateStr, 'expense');
  const distributedExpense = distributedExpenseForDate(dateStr);
  const bills = totalBillsForDate(dateStr);
  const expense = distributedExpense + bills;
  return { income, rawExpense, distributedExpense, bills, expense, net: income - expense };
}
function weekSummary(start) {
  let income = 0, rawExpense = 0, bills = 0, expense = 0;
  for (let i = 0; i < 7; i++) {
    const s = daySummary(ymd(addDays(start, i)));
    income += s.income; rawExpense += s.rawExpense; bills += s.bills;
    expense += s.expense;
  }
  return { income, rawExpense, bills, expense, net: income - expense };
}
function monthSummary(y, m) {
  let income = 0, rawExpense = 0, bills = 0, expense = 0;
  const days = daysInMonth(y, m);
  for (let i = 1; i <= days; i++) {
    const s = daySummary(ymd(new Date(y, m, i)));
    income += s.income; rawExpense += s.rawExpense; bills += s.bills;
    expense += s.expense;
  }
  return { income, rawExpense, bills, expense, net: income - expense };
}

/* --- V21: Прогноза до края на месеца --- */
function forecastMonthExpense(y, m) {
  const now = new Date();
  if (now.getFullYear() !== y || now.getMonth() !== m) return null;
  const today = now.getDate();
  let spent = 0, elapsedWork = 0;
  for (let i = 1; i <= today; i++) {
    const d = new Date(y, m, i);
    spent += daySummary(ymd(d)).expense;
    if (d.getDay() !== 1) elapsedWork++;
  }
  const totalWork = daysInMonth(y, m) - countMondays(y, m);
  if (elapsedWork === 0 || totalWork === 0) return null;
  return { forecast: (spent / elapsedWork) * totalWork, spent, elapsedWork, totalWork };
}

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

/* --- Comparison helpers --- */
function deltaHtml(current, previous, invert = false) {
  const prevAbs = Math.abs(previous);
  const currAbs = Math.abs(current);
  if (prevAbs < 0.005 && currAbs < 0.005) return '';
  if (prevAbs < 0.005) {
    return `<div style="font-size:11px;font-weight:600;margin-top:2px;color:var(--muted,#6b7280)" title="Няма данни за предходния период">ново</div>`;
  }
  const diff = current - previous;
  if (Math.abs(diff) < 0.005) {
    return `<div style="font-size:11px;font-weight:600;margin-top:2px;color:var(--muted,#6b7280)" title="Без промяна">= 0%</div>`;
  }
  const pct = (diff / prevAbs) * 100;
  const isUp = diff > 0;
  const isGood = invert ? !isUp : isUp;
  const arrow = isUp ? '↑' : '↓';
  const color = isGood ? 'var(--income,#16a34a)' : 'var(--expense,#dc2626)';
  let pctStr;
  if (Math.abs(pct) > 999) pctStr = '>999%';
  else if (Math.abs(pct) < 0.05) pctStr = '≈0%';
  else pctStr = Math.abs(pct).toFixed(1) + '%';
  const absSign = isUp ? '+' : '−';
  return `<div style="font-size:11px;font-weight:600;margin-top:2px;color:${color}" title="${absSign}${fmtGBP(Math.abs(diff))}">${arrow} ${pctStr}</div>`;
}

function sumCardHtml(label, valueHtml, valueClass, deltaHtmlStr) {
  return `<div class="sum-card">
    <div class="label">${label}</div>
    <div class="value ${valueClass}">${valueHtml}</div>
    ${deltaHtmlStr}
  </div>`;
}

/* --- Budget section --- */
function renderBudgetSection(y, m, s) {
  const expBudget = getBudget(y, m, 'expense');
  const hasAny = expBudget > 0;

  function bar(actual, budget) {
    if (budget <= 0) return '';
    const pct = Math.min(100, (actual / budget) * 100);
    const over = actual > budget;
    const warn = !over && actual > budget * 0.8;
    const color = over ? 'var(--expense,#dc2626)' : warn ? '#d97706' : 'var(--income,#16a34a)';
    return `<div style="margin-top:6px">
      <div style="height:8px;background:var(--border,#e5e7eb);border-radius:4px;overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${color};transition:width 0.2s"></div>
      </div>
      <div style="font-size:11px;margin-top:2px;color:${color};font-weight:600">
        ${over ? `Над бюджет с ${fmtGBP(actual - budget)}` : `Остават ${fmtGBP(budget - actual)}`}
      </div>
    </div>`;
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
        ${bar(s.expense, expBudget)}
      </div>
    </div>
    ${!hasAny ? '<div class="report-note" style="margin-top:8px">Задай бюджет, за да видиш колко остава до края на месеца. Сравнява се с реалните разходи (вкл. сметки) и разпределените ръчни разходи.</div>' : ''}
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

/* --- Text export modal --- */
function openTextExport(text, title) {
  if (modalState.open) closeModal();
  textExportState = { open: true, text, title: title || '📋 Текст за копиране' };
  renderTextExportModal();
}
function closeTextExport() {
  textExportState = { open: false, text: '', title: '' };
  const m = document.getElementById('modal');
  if (!m) return;
  m.classList.add('hidden');
  m.innerHTML = '';
}
function renderTextExportModal() {
  const m = document.getElementById('modal');
  m.classList.remove('hidden');
  const title = textExportState.title || '📋 Текст за копиране';
  m.innerHTML = `
    <div class="modal-backdrop" data-action="close-text-export"></div>
    <div class="modal-sheet">
      <div class="modal-header">
        <h2>${escapeHtml(title)}</h2>
        <button class="btn-icon" data-action="close-text-export">✕</button>
      </div>
      <p style="font-size:13px;color:var(--muted,#6b7280);margin:0 0 8px">
        Маркирай текста и го копирай, или натисни бутона по-долу.
      </p>
      <textarea id="text-export-area" readonly style="width:100%;min-height:300px;max-height:60vh;padding:10px;border-radius:8px;border:1px solid var(--border,#d0d7de);background:var(--card,#fff);color:inherit;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.5;box-sizing:border-box;resize:vertical">${escapeHtml(textExportState.text)}</textarea>
      <button class="btn-primary" data-action="try-copy" style="margin-top:10px">📋 Копирай</button>
      <div id="copy-status" style="font-size:13px;margin-top:8px;font-weight:600;min-height:18px"></div>
    </div>`;
  const ta = document.getElementById('text-export-area');
  if (ta) {
    ta.focus();
    try { ta.select(); } catch(_) {}
  }
}
async function tryCopyText() {
  const status = document.getElementById('copy-status');
  const setStatus = (msg, ok) => {
    if (status) {
      status.textContent = msg;
      status.style.color = ok ? 'var(--income,#16a34a)' : 'var(--expense,#dc2626)';
    }
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(textExportState.text);
      setStatus('✅ Копирано в клипборда!', true);
      haptic(15);
      return;
    }
    throw new Error('no clipboard api');
  } catch(e) {
    const ta = document.getElementById('text-export-area');
    if (!ta) { setStatus('Не може да се копира.', false); return; }
    ta.focus();
    try { ta.select(); } catch(_) {}
    try {
      const ok = document.execCommand('copy');
      if (ok) { setStatus('✅ Копирано в клипборда!', true); haptic(15); }
      else setStatus('Маркирай текста и го копирай ръчно.', false);
    } catch(e2) {
      setStatus('Маркирай текста и го копирай ръчно.', false);
    }
  }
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

function renderWeeklyChart(s) {
  const items = [
    { label: 'Прих.', value: s.income, color: 'var(--income)' },
    { label: 'Разх.', value: s.expense, color: 'var(--expense)' },
    /* V37: зелен за положителен резултат (беше лилав) */
    { label: 'Рез.', value: s.net, color: s.net < 0 ? 'var(--expense)' : 'var(--income)' }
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
  if (pendingAnim) {
    app.classList.remove('anim-slide-in-left', 'anim-slide-in-right', 'anim-fade');
    void app.offsetWidth;
    app.classList.add('anim-' + pendingAnim);
    pendingAnim = null;
  }
  updateFabToday();
}

function renderWeekView() {
  const start = currentWeekStart, end = addDays(start, 6);
  const s = weekSummary(start);
  const prevS = weekSummary(addDays(start, -7));
  /* V37: sign-базиран клас за резултата */
  const netClass = s.net > 0.005 ? 'pos' : (s.net < -0.005 ? 'neg' : 'zero');
  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i), ds = ymd(d), sum = daySummary(ds);
    const isMonday = d.getDay() === 1, isToday = ds === ymd(new Date());
    const hasAny = sum.income > 0.005 || sum.expense > 0.005;
    const txCount = txForDate(ds).length;
    const txCountLabel = txCount > 0 ? ` · ${txCount} ${txCount === 1 ? 'запис' : 'записа'}` : '';
    let totalsHtml = '';
    if (sum.income > 0.005) totalsHtml += `<span class="t-in">+${fmtGBP(sum.income)}</span>`;
    if (sum.expense > 0.005) totalsHtml += `<span class="t-out">−${fmtGBP(sum.expense)}</span>`;
    if (hasAny) {
      const dayNetClass = sum.net > 0.005 ? 'pos' : (sum.net < -0.005 ? 'neg' : 'zero');
      const netStr = `= ${sum.net > 0.005 ? '+' : ''}${fmtGBP(sum.net)}`;
      totalsHtml += `<span class="t-net ${dayNetClass}">${netStr}</span>`;
    } else if (sum.rawExpense > 0.005) {
      totalsHtml += `<span class="t-raw-note">въведени: ${fmtGBP(sum.rawExpense)} → разпределени по вт–нд</span>`;
    } else {
      totalsHtml += '<span style="color:var(--muted);font-size:12px">няма записи</span>';
    }
    daysHtml += `
      <button class="day-card ${isToday?'today':''} ${isMonday?'monday':''}" data-action="open-day" data-date="${ds}">
        <div class="day-header">
          <span class="day-name">${DAYS_FULL[d.getDay()]}</span>
          <span class="day-date">${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}${txCountLabel}</span>
        </div>
        <div class="day-totals">${totalsHtml}</div>
      </button>`;
  }
  return `
    <div class="week-nav">
      <button data-action="prev-week">◀</button>
      <span class="week-label">${formatWeekLabel(start, end)}</span>
      <button data-action="next-week">▶</button>
      ${todayBtnHtml(isThisWeek())}
    </div>
    <div class="summary-grid">
      ${sumCardHtml('Приходи', fmtGBP(s.income), 'in', deltaHtml(s.income, prevS.income, false))}
      ${sumCardHtml('Разходи', fmtGBP(s.expense), 'out', deltaHtml(s.expense, prevS.expense, true))}
      ${sumCardHtml('Резултат', fmtGBP(s.net), 'net ' + netClass, deltaHtml(s.net, prevS.net, false))}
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
          <input type="text" class="bill-note" data-field="note" value="${escapeHtml(b.note || '')}" placeholder="Бележка (по избор)" maxlength="200" autocomplete="off" style="width:100%;margin-top:6px;padding:6px 8px;border-radius:6px;border:1px solid var(--border,#d0d7de);background:var(--input-bg,#fafafa);color:inherit;font-size:12px;box-sizing:border-box">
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
      ${todayBtnHtml(isThisMonth())}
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
  const isMonth = currentReportType === 'month';
  const isArchive = currentReportType === 'archive';
  let body;
  if (isWeek) {
    const start = currentWeekStart, end = addDays(start, 6), s = weekSummary(start);
    let rows = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i), ds = ymd(d), sum = daySummary(ds);
      const isMonday = d.getDay() === 1;
      const expCell = sum.expense > 0.005
        ? fmtGBP(sum.expense)
        : (isMonday && sum.rawExpense > 0.005 ? `*${fmtGBP(sum.rawExpense)}` : '—');
      rows += `<tr>
        <td>${DAYS_SHORT[d.getDay()]} ${d.getDate()}</td>
        <td class="r in">${sum.income ? fmtGBP(sum.income) : '—'}</td>
        <td class="r out">${expCell}</td>
        <td class="r net">${fmtGBP(sum.net)}</td>
      </tr>`;
    }
    body = `
      <div class="week-nav">
        <button data-action="prev-week">◀</button>
        <span class="week-label">${formatWeekLabel(start, end)}</span>
        <button data-action="next-week">▶</button>
        ${todayBtnHtml(isThisWeek())}
      </div>
      <div style="text-align:right;margin-bottom:8px;display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">
        <button class="btn-small" data-action="copy-week-text">📋 Копирай текст</button>
        <button class="btn-small" data-action="print-report">🖨️ Принтирай</button>
      </div>
      <table class="report-table">
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Рез.</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <th>Общо</th>
          <th class="r in">${fmtGBP(s.income)}</th>
          <th class="r out">${fmtGBP(s.expense)}</th>
          <th class="r net">${fmtGBP(s.net)}</th>
        </tr></tfoot>
      </table>
      ${renderWeeklyChart(s)}
      <div class="report-note">Разх. = ръчни разходи (разпределени по вт–нд на седмицата) + сметки (разпределени по всички дни без пн). * = въведени в понеделник, разпределени по вт–нд.</div>`;
  } else if (isMonth) {
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth(), s = monthSummary(y, m);
    const workDays = daysInMonth(y, m) - countMondays(y, m);
    const netClass = s.net > 0.005 ? 'pos' : (s.net < -0.005 ? 'neg' : 'zero');
    let pm = m - 1, py = y;
    if (pm < 0) { pm = 11; py--; }
    const prevS = monthSummary(py, pm);
    let billRows = state.bills.map(b => `<tr><td>${escapeHtml(b.name)}${b.note ? `<div style="font-size:11px;color:var(--muted,#6b7280);font-weight:400">${escapeHtml(b.note)}</div>` : ''}</td><td class="r">${fmtGBP(billAmountForMonth(b, y, m))}</td></tr>`).join('');
    if (!billRows) billRows = '<tr><td colspan="2" class="empty">няма сметки</td></tr>';
    let dayRows = '';
    const days = daysInMonth(y, m);
    for (let i = 1; i <= days; i++) {
      const d = new Date(y, m, i), ds = ymd(d), sum = daySummary(ds);
      if (!sum.income && !sum.expense && !sum.rawExpense) continue;
      dayRows += `<tr>
        <td>${d.getDate()} ${DAYS_SHORT[d.getDay()]}</td>
        <td class="r in">${sum.income ? fmtGBP(sum.income) : '—'}</td>
        <td class="r out">${sum.expense ? fmtGBP(sum.expense) : '—'}</td>
        <td class="r net">${fmtGBP(sum.net)}</td>
      </tr>`;
    }
    if (!dayRows) dayRows = '<tr><td colspan="4" class="empty">няма данни</td></tr>';
    const avgDaily = workDays > 0 ? s.expense / workDays : 0;
    const forecast = forecastMonthExpense(y, m);
    body = `
      <div class="month-nav">
        <button data-action="prev-month">◀</button>
        <span class="month-label">${MONTHS[m]} ${y}</span>
        <button data-action="next-month">▶</button>
        ${todayBtnHtml(isThisMonth())}
      </div>
      <div style="margin-bottom:8px;display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">
        <button class="btn-small" data-action="copy-month-text">📋 Копирай текст</button>
        <button class="btn-small" data-action="copy-month-table">📋 Копирай таблица</button>
        <button class="btn-small" data-action="print-report">🖨️ Принтирай</button>
      </div>
      <h3>Обобщение</h3>
      <div class="summary-grid">
        ${sumCardHtml('Приходи', fmtGBP(s.income), 'in', deltaHtml(s.income, prevS.income, false))}
        ${sumCardHtml('Разходи', fmtGBP(s.expense), 'out', deltaHtml(s.expense, prevS.expense, true))}
        ${sumCardHtml('Резултат', fmtGBP(s.net), 'net ' + netClass, deltaHtml(s.net, prevS.net, false))}
      </div>
      <div class="avg-daily">Средно на ден (без пн): <strong>${fmtGBP(avgDaily)}</strong></div>
      ${forecast ? `<div class="avg-daily">Прогноза до края на месеца: <strong>${fmtGBP(forecast.forecast)}</strong></div>` : ''}
      ${renderBudgetSection(y, m, s)}
      ${renderMonthlyChart(y, m)}
      ${renderDailyChart(y, m)}
      ${renderTopCategories(y, m)}
      <h3>Сметки за месеца</h3>
      <table class="report-table">
        <thead><tr><th>Сметка</th><th class="r">Сума</th></tr></thead>
        <tbody>${billRows}</tbody>
      </table>
      <h3>По дни</h3>
      <table class="report-table">
        <thead><tr><th>Ден</th><th class="r">Прих.</th><th class="r">Разх.</th><th class="r">Рез.</th></tr></thead>
        <tbody>${dayRows}</tbody>
      </table>
      <div class="report-note">Разходите се разпределят по вт–нд на седмицата. Сметките — по всички дни без пн. Стотинките — точно, за да съвпадат сборовете.</div>`;
  } else {
    body = renderArchiveView();
  }
  return `
    <div class="report-tabs">
      <button data-report-type="week" class="${isWeek?'active':''}">Седмичен Z</button>
      <button data-report-type="month" class="${isMonth?'active':''}">Месечен Z</button>
      <button data-report-type="archive" class="${isArchive?'active':''}">Архив</button>
    </div>
    ${body}
    <div class="backup-bar">
      <button class="btn-small" data-action="export-json">💾 JSON</button>
      <button class="btn-small" data-action="export-csv-bg">📄 CSV (BG)</button>
      <button class="btn-small" data-action="export-csv-en">📄 CSV (EN)</button>
      <button class="btn-small" data-action="export-csv-lat">📄 CSV (LAT)</button>
      <button class="btn-small" data-action="import-json">📥 Импорт</button>
    </div>
    <input type="file" id="import-file" accept="application/json" style="display:none">`;
}

function renderArchiveView() {
  const monthsSet = new Set();
  state.transactions.forEach(t => {
    const d = parseDate(t.date);
    monthsSet.add(monthKey(d.getFullYear(), d.getMonth()));
  });
  state.bills.forEach(b => {
    if (b.actuals) Object.keys(b.actuals).forEach(k => monthsSet.add(k));
  });

  const keys = Array.from(monthsSet).sort().reverse();

  if (!keys.length) {
    return '<div class="empty">Все още няма данни за архив.<br>Добави първия си запис от таб „Седмица".</div>';
  }

  let totalIncome = 0, totalExpense = 0;
  let rows = '';
  keys.forEach(key => {
    const [y, m] = key.split('-').map(Number);
    const s = monthSummary(y, m - 1);
    totalIncome += s.income;
    totalExpense += s.expense;
    rows += `<tr data-action="open-month" data-key="${key}" style="cursor:pointer">
      <td><strong>${MONTHS[m-1]} ${y}</strong> <span style="color:var(--muted)">›</span></td>
      <td class="r in">${s.income ? fmtGBP(s.income) : '—'}</td>
      <td class="r out">${s.expense ? fmtGBP(s.expense) : '—'}</td>
      <td class="r net">${fmtGBP(s.net)}</td>
    </tr>`;
  });
  const totalNet = totalIncome - totalExpense;

  return `
    <h3>Обобщение по месеци (${keys.length})</h3>
    <table class="report-table">
      <thead><tr>
        <th>Месец</th>
        <th class="r">Прих.</th>
        <th class="r">Разх.</th>
        <th class="r">Рез.</th>
      </tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr>
        <th>Общо</th>
        <th class="r in">${fmtGBP(totalIncome)}</th>
        <th class="r out">${fmtGBP(totalExpense)}</th>
        <th class="r net">${fmtGBP(totalNet)}</th>
      </tr></tfoot>
    </table>
    <div class="report-note">Докосни месец, за да отвориш пълния му Z отчет. Показват се само месеци с поне един запис или потвърдена сметка.</div>`;
}

function renderLogSearchBar() {
  const q = currentLogSearch;
  return `<div style="display:flex;gap:6px;margin:8px 0 4px;align-items:center">
    <input type="text" id="log-search" value="${escapeHtml(q)}" placeholder="🔍 Търси по категория, бележка или сума…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" style="flex:1;padding:10px 12px;border-radius:8px;border:1px solid var(--border,#d0d7de);background:var(--input-bg,#fafafa);color:inherit;font-size:14px;min-width:0">
    ${q ? `<button type="button" class="btn-icon" data-action="clear-log-search" title="Изчисти търсенето" aria-label="Изчисти търсенето">✕</button>` : ''}
  </div>`;
}

function renderLogDateFilterBar() {
  const hasFilter = !!(currentLogDateFrom || currentLogDateTo);
  const fromShort = fmtDateShort(currentLogDateFrom);
  const toShort = fmtDateShort(currentLogDateTo);
  const showPanel = logDateFilterOpen;
  const arrow = showPanel ? ' ▴' : ' ▾';

  let btnLabel;
  if (hasFilter) {
    const left = fromShort || '…';
    const right = toShort || '…';
    btnLabel = `📅 ${left} – ${right}${arrow}`;
  } else {
    btnLabel = `📅 Филтър по дата${arrow}`;
  }

  return `
    <div style="display:flex;gap:6px;margin:0 0 6px;align-items:center;flex-wrap:wrap">
      <button type="button" class="btn-small log-date-btn${hasFilter ? ' active' : ''}" data-action="toggle-log-date-filter">
        ${btnLabel}
      </button>
      ${hasFilter ? `<button type="button" class="btn-icon danger" data-action="clear-log-date-filter" title="Изчисти филтъра" aria-label="Изчисти филтъра">✕</button>` : ''}
    </div>
    ${showPanel ? `
      <div class="log-date-panel">
        <label>От<input type="date" id="log-date-from" value="${currentLogDateFrom}"></label>
        <label>До<input type="date" id="log-date-to" value="${currentLogDateTo}"></label>
      </div>
    ` : ''}
  `;
}

function renderLogView() {
  if (currentLogType !== 'all' && currentLogType !== 'income' && currentLogType !== 'expense') currentLogType = 'all';
  const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
  const q = currentLogSearch.trim().toLowerCase();
  const rawQuery = currentLogSearch.trim();
  const isGlobalSearch = q.length > 0;
  const hasDateFilter = !!(currentLogDateFrom || currentLogDateTo);
  const isGlobal = isGlobalSearch || hasDateFilter;

  let dateFrom = currentLogDateFrom;
  let dateTo = currentLogDateTo;
  if (dateFrom && dateTo && dateFrom > dateTo) {
    [dateFrom, dateTo] = [dateTo, dateFrom];
  }

  let baseTx;
  if (isGlobal) {
    baseTx = state.transactions.slice();
  } else {
    baseTx = state.transactions.filter(t => {
      const d = parseDate(t.date);
      return d.getFullYear() === y && d.getMonth() === m;
    });
  }
  if (dateFrom) baseTx = baseTx.filter(t => t.date >= dateFrom);
  if (dateTo) baseTx = baseTx.filter(t => t.date <= dateTo);

  const typeFiltered = baseTx.filter(t => currentLogType === 'all' || t.type === currentLogType);
  const filtered = isGlobalSearch
    ? typeFiltered.filter(t =>
        (t.category || '').toLowerCase().includes(q) ||
        (t.note || '').toLowerCase().includes(q) ||
        amountMatchesQuery(t.amount, rawQuery))
    : typeFiltered;

  let html = '';
  let statusNote = '';

  if (isGlobal) {
    const byMonth = {};
    filtered.forEach(t => {
      const d = parseDate(t.date);
      const mk = monthKey(d.getFullYear(), d.getMonth());
      if (!byMonth[mk]) byMonth[mk] = [];
      byMonth[mk].push(t);
    });
    const monthKeys = Object.keys(byMonth).sort().reverse();

    monthKeys.forEach(mk => {
      const parts = mk.split('-').map(Number);
      const yy = parts[0], mm = parts[1];
      const monthTx = byMonth[mk];
      const weeks = {};
      monthTx.forEach(t => {
        const d = parseDate(t.date);
        const ws = ymd(mondayOf(d));
        if (!weeks[ws]) weeks[ws] = {};
        if (!weeks[ws][t.date]) weeks[ws][t.date] = [];
        weeks[ws][t.date].push(t);
      });
      const weekStarts = Object.keys(weeks).sort().reverse();

      html += `<div style="font-size:15px;font-weight:700;margin:12px 0 6px;padding:6px 10px;background:var(--bg);border-radius:6px">${MONTHS[mm-1]} ${yy}</div>`;

      weekStarts.forEach(ws => {
        const wsDate = parseDate(ws), weDate = addDays(wsDate, 6);
        html += `<div class="log-week">
          <div class="log-week-header">${formatWeekLabel(wsDate, weDate)}</div>`;
        const days = Object.keys(weeks[ws]).sort();
        days.forEach(ds => {
          const d = parseDate(ds);
          const txs = weeks[ws][ds];
          html += `<div class="log-day">
            <div class="log-day-header">${DAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}</div>
            <div class="tx-list">`;
          txs.forEach(t => {
            const noteHtml = t.note
              ? `<span style="display:block;font-size:11px;color:var(--muted);margin-top:2px;font-weight:400;word-break:break-word">${escapeHtml(t.note)}</span>`
              : '';
            html += `<div class="tx-row">
              <span class="tx-cat">${escapeHtml(t.category)}${noteHtml}</span>
              <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
              <button class="btn-icon" data-action="edit-tx" data-id="${t.id}" title="Редакция">✏️</button>
              <button class="btn-icon danger" data-action="delete-tx" data-id="${t.id}" title="Изтрий">✕</button>
            </div>`;
          });
          html += `</div></div>`;
        });
        html += `</div>`;
      });
    });

    if (filtered.length === 0) {
      if (isGlobalSearch) {
        statusNote = `<div class="report-note" style="margin:8px 0">Няма съвпадения за <strong>„${escapeHtml(currentLogSearch.trim())}"</strong>${hasDateFilter ? ' в избрания период' : ''}.</div>`;
      } else {
        statusNote = '<div class="report-note" style="margin:8px 0">Няма записи в избрания период.</div>';
      }
    } else {
      const countLabel = isGlobalSearch
        ? `Показани <strong>${filtered.length}</strong> от <strong>${typeFiltered.length}</strong> записа`
        : `<strong>${filtered.length}</strong> ${filtered.length === 1 ? 'запис' : 'записа'}`;
      statusNote = `<div class="report-note" style="margin:8px 0">${countLabel} в <strong>${monthKeys.length}</strong> ${monthKeys.length === 1 ? 'месец' : 'месеца'}.</div>`;
    }
  } else {
    const weeks = {};
    filtered.forEach(t => {
      const d = parseDate(t.date);
      const ws = ymd(mondayOf(d));
      if (!weeks[ws]) weeks[ws] = {};
      if (!weeks[ws][t.date]) weeks[ws][t.date] = [];
      weeks[ws][t.date].push(t);
    });
    const weekStarts = Object.keys(weeks).sort();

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
          const noteHtml = t.note
            ? `<span style="display:block;font-size:11px;color:var(--muted);margin-top:2px;font-weight:400;word-break:break-word">${escapeHtml(t.note)}</span>`
            : '';
          html += `<div class="tx-row">
            <span class="tx-cat">${escapeHtml(t.category)}${noteHtml}</span>
            <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
            <button class="btn-icon" data-action="edit-tx" data-id="${t.id}" title="Редакция">✏️</button>
            <button class="btn-icon danger" data-action="delete-tx" data-id="${t.id}" title="Изтрий">✕</button>
          </div>`;
        });
        html += `</div></div>`;
      }
      html += `</div>`;
    });

    if (!filtered.length) {
      html = '<div class="empty">Няма записи за този месец.</div>';
    }
  }

  const navHtml = isGlobal
    ? ''
    : `<div class="month-nav">
        <button data-action="prev-month">◀</button>
        <span class="month-label">${MONTHS[m]} ${y}</span>
        <button data-action="next-month">▶</button>
        ${todayBtnHtml(isThisMonth())}
      </div>`;

  return `
    ${navHtml}
    ${renderLogSearchBar()}
    ${renderLogDateFilterBar()}
    <div class="report-tabs">
      <button data-log-type="all" class="${currentLogType==='all'?'active':''}">Всички</button>
      <button data-log-type="income" class="${currentLogType==='income'?'active':''}">Приходи</button>
      <button data-log-type="expense" class="${currentLogType==='expense'?'active':''}">Разходи</button>
    </div>
    ${statusNote}
    ${html}`;
}

/* --- Modal --- */
function openDay(dateStr) {
  modalState = { open: true, date: dateStr, type: 'expense', editId: null, pendingFill: null };
  renderModal();
}
function closeModal() {
  modalState.open = false;
  modalState.editId = null;
  modalState.pendingFill = null;
  const m = document.getElementById('modal');
  m.classList.add('hidden');
  m.innerHTML = '';
}
function startEdit(id) {
  const tx = txById(id);
  if (!tx) return;
  modalState.open = true;
  modalState.date = tx.date;
  modalState.type = (tx.type === 'income') ? 'income' : 'expense';
  modalState.editId = id;
  modalState.pendingFill = null;
  renderModal();
}
function renderTemplatesSection() {
  const templates = state.templates || [];
  let inner;
  if (!templates.length) {
    inner = `<div style="padding:10px;border:1px dashed var(--border);border-radius:6px;text-align:center;font-size:13px;color:var(--muted)">
      🔁 Няма шаблони.<br>Запази текущата форма, за да я преизползваш.
      <div style="margin-top:8px"><button type="button" class="btn-small" data-action="save-template">💾 Запази като шаблон</button></div>
    </div>`;
  } else {
    const items = templates.map(t => `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;font-size:13px">
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        <strong>${escapeHtml(t.name)}</strong>
        <span style="color:var(--muted)">· ${fmtGBP(t.amount)}${t.dayOfMonth ? ` · ден ${t.dayOfMonth}` : ''}</span>
      </span>
      <button type="button" class="btn-small" data-action="apply-template" data-id="${t.id}">Приложи</button>
      <button type="button" class="btn-icon danger" data-action="delete-template" data-id="${t.id}" title="Изтрий">✕</button>
    </div>`).join('');
    inner = items + `<button type="button" class="btn-small" data-action="save-template" style="margin-top:4px">💾 Запази текущата форма като шаблон</button>`;
  }
  return `<div id="templates-section" style="margin-top:12px">
    <h3 style="margin:0 0 6px">🔁 Шаблони</h3>
    ${inner}
  </div>`;
}
function applyTemplate(id) {
  const t = state.templates.find(x => x.id === id);
  if (!t) return;
  if (modalState.type === t.type && !modalState.editId) {
    const form = document.getElementById('add-tx-form');
    if (form) {
      form.querySelector('[name="amount"]').value = t.amount;
      form.querySelector('[name="category"]').value = t.category || '';
      form.querySelector('[name="note"]').value = t.note || '';
    }
  } else {
    modalState.type = (t.type === 'income') ? 'income' : 'expense';
    modalState.editId = null;
    modalState.pendingFill = { amount: t.amount, category: t.category, note: t.note };
    renderModal();
  }
}
function saveCurrentAsTemplate() {
  const form = document.getElementById('add-tx-form');
  if (!form) return;
  const amount = parseFloat(form.querySelector('[name="amount"]').value);
  if (!amount || amount <= 0) {
    alert('Попълни сума преди да запазиш шаблон.');
    return;
  }
  const category = (form.querySelector('[name="category"]').value || '').trim();
  const note = (form.querySelector('[name="note"]').value || '').trim().slice(0, 200);
  const defaultName = category || TX_LABELS[modalState.type];
  const name = prompt('Име на шаблона:', defaultName);
  if (!name || !name.trim()) return;
  const dayStr = prompt('Ден от месеца (1-31), или празно за "без ден":', '');
  let dayOfMonth = null;
  if (dayStr) {
    const d = parseInt(dayStr);
    if (!isNaN(d) && d >= 1 && d <= 31) dayOfMonth = d;
  }
  state.templates.push({
    id: uid(),
    name: name.trim(),
    type: modalState.type,
    amount,
    category,
    note,
    dayOfMonth
  });
  saveState();
  const section = document.getElementById('templates-section');
  if (section) section.outerHTML = renderTemplatesSection();
}
function renderModal() {
  if (modalState.type !== 'income' && modalState.type !== 'expense') modalState.type = 'expense';
  const m = document.getElementById('modal');
  m.classList.remove('hidden');
  const pf = modalState.pendingFill;
  modalState.pendingFill = null;
  const d = parseDate(modalState.date);
  const isMonday = d.getDay() === 1;
  const dateLabel = `${DAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const editingTx = modalState.editId ? txById(modalState.editId) : null;
  const filtered = txForDate(modalState.date).filter(t => t.type === modalState.type);
  let txHtml = filtered.length
    ? filtered.map(t => {
        const noteHtml = t.note
          ? `<span style="display:block;font-size:11px;color:var(--muted);margin-top:2px;font-weight:400;word-break:break-word">${escapeHtml(t.note)}</span>`
          : '';
        return `<div class="tx-row ${editingTx && editingTx.id === t.id ? 'editing' : ''}">
          <span class="tx-cat">${escapeHtml(t.category)}${noteHtml}</span>
          <span class="tx-amount ${t.type}">${t.type === 'income' ? '+' : '−'}${fmtGBP(t.amount)}</span>
          <button class="btn-icon" data-action="edit-tx" data-id="${t.id}" title="Редакция">✏️</button>
          <button class="btn-icon danger" data-action="delete-tx" data-id="${t.id}" title="Изтрий">✕</button>
        </div>`;
      }).join('')
    : '<div class="empty">Няма записи</div>';
  const recents = state.recentCategories[modalState.type] || [];
  const catList = recents.map(c => `<option value="${escapeHtml(c)}">`).join('');
  const placeholder = modalState.type === 'income' ? 'напр. заплата' : 'напр. транспорт';

  const s = daySummary(modalState.date);
  let mondayNote = '';
  if (isMonday) {
    const weekTotal = weeklyExpensesTotal(mondayOf(d));
    if (weekTotal > 0.005) {
      if (s.rawExpense > 0.005) {
        mondayNote = `<div class="report-note" style="margin-top:8px">ℹ️ Днес е понеделник. Въведени днес: ${fmtGBP(s.rawExpense)} · разпределени по вт–нд на седмицата.</div>`;
      } else {
        mondayNote = `<div class="report-note" style="margin-top:8px">ℹ️ Днес е понеделник. Разходите от седмицата (${fmtGBP(weekTotal)}) се разпределят по вт–нд.</div>`;
      }
    }
  }
  const breakdownHtml = `
    <div class="day-breakdown">
      <h3>Обобщение за деня</h3>
      <table class="report-table" style="margin:0">
        <tbody>
          <tr><td>Приходи</td><td class="r in">+${fmtGBP(s.income)}</td></tr>
          ${s.distributedExpense > 0.001 ? `<tr><td>Разходи (разпределени)</td><td class="r out">−${fmtGBP(s.distributedExpense)}</td></tr>` : ''}
          ${s.bills > 0.001 ? `<tr><td>Сметки (разпределени)</td><td class="r bills">−${fmtGBP(s.bills)}</td></tr>` : ''}
          <tr style="font-weight:700;border-top:2px solid var(--border)">
            <td>Резултат</td>
            <td class="r ${s.net > 0.005 ? 'in' : (s.net < -0.005 ? 'out' : '')}">${s.net > 0.005 ? '+' : ''}${fmtGBP(s.net)}</td>
          </tr>
        </tbody>
      </table>
      ${mondayNote}
    </div>`;

  const formAmount = pf ? pf.amount : (editingTx ? editingTx.amount : '');
  const rawCategory = pf ? (pf.category || '') : (editingTx ? (editingTx.category || '') : '');
  const formCategory = escapeHtml(rawCategory);
  const formNote = pf ? escapeHtml(pf.note || '') : (editingTx && editingTx.note ? escapeHtml(editingTx.note) : '');
  const chipsHtml = recents.length
    ? `<div class="cat-chips">
        ${recents.map(c => `<button type="button" class="cat-chip${rawCategory === c ? ' active' : ''}" data-action="pick-category" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
        <button type="button" class="cat-chip clear" data-action="clear-category" title="Изчисти" aria-label="Изчисти категорията">✕</button>
      </div>`
    : '';
  const dateField = editingTx
    ? `<input type="date" name="edit-date" class="tx-date-input" value="${editingTx.date}">`
    : '';
  const submitText = editingTx ? '💾 Запази' : `Добави ${TX_LABELS[modalState.type].toLowerCase()}`;
  const cancelBtn = editingTx
    ? `<button type="button" class="btn-small" data-action="cancel-edit" style="margin-top:6px">Отказ</button>`
    : '';
  const editHint = editingTx
    ? `<div class="report-note" style="margin-top:4px">Редактираш запис. Смени датата, ако искаш да го преместиш.</div>`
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
      </div>
      <div class="tx-list">${txHtml}</div>
      <form id="add-tx-form" class="tx-form">
        ${dateField}
        <input type="number" step="0.01" min="0.01" name="amount" placeholder="Сума £" required inputmode="decimal" value="${formAmount}">
        ${chipsHtml}
        <input type="text" name="category" placeholder="${placeholder}" list="cat-list" autocomplete="off" value="${formCategory}">
        <datalist id="cat-list">${catList}</datalist>
        <input type="text" name="note" placeholder="Бележка (по избор)" maxlength="200" autocomplete="off" value="${formNote}">
        <button type="submit" class="btn-primary">${submitText}</button>
        ${cancelBtn}
      </form>
      ${renderTemplatesSection()}
      ${editHint}
      ${breakdownHtml}
    </div>`;
}

/* --- Export / Import --- */
function exportJson() {
  haptic(20);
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
function exportCsv(delimiter = ',', translit = false) {
  haptic(20);
  const rows = [];
  rows.push(['date','type','type_bg','category','amount','note'].join(delimiter));
  const typeBg = translit
    ? { income: 'Prihod', expense: 'Razhod' }
    : { income: 'Приход', expense: 'Разход' };
  const sorted = [...state.transactions].sort((a,b) => a.date.localeCompare(b.date));
  sorted.forEach(t => {
    const cat = translit ? transliterate(t.category || '') : (t.category || '');
    const note = translit ? transliterate(t.note || '') : (t.note || '');
    rows.push([
      t.date,
      t.type,
      typeBg[t.type] || t.type,
      csvEscape(cat),
      Number(t.amount).toFixed(2),
      csvEscape(note)
    ].join(delimiter));
  });
  const csv = rows.join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = ymd(new Date());
  a.href = url;
  let suffix;
  if (translit) suffix = 'lat';
  else if (delimiter === ';') suffix = 'bg';
  else suffix = 'en';
  a.download = `moqt-otchet-${today}-${suffix}.csv`;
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
      migrateState(data);
      state = data;
      saveState();
      haptic(20);
      render();
      alert('Готово! Данните са импортирани.');
    } catch (err) {
      alert('Грешка при четене на файла: ' + err.message);
    }
  };
  reader.readAsText(file);
}

/* --- Undo toast --- */
function showUndoToast(kind, item, message) {
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  lastDeleted = { kind, item };
  const toast = document.getElementById('undo-toast');
  if (!toast) return;
  toast.innerHTML = `<span class="undo-toast-text">${escapeHtml(message)}</span><button class="undo-toast-btn" data-action="undo-delete">Отмени</button>`;
  toast.classList.add('show');
  toastTimer = setTimeout(() => { hideUndoToast(); }, 5000);
}
function hideUndoToast() {
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  const toast = document.getElementById('undo-toast');
  if (toast) toast.classList.remove('show');
  lastDeleted = null;
}
function performUndo() {
  if (!lastDeleted) return;
  const { kind, item } = lastDeleted;
  lastDeleted = null;
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  if (kind === 'tx') state.transactions.push(item);
  else if (kind === 'bill') state.bills.push(item);
  else if (kind === 'template') state.templates.push(item);
  saveState();
  haptic(25);
  const toast = document.getElementById('undo-toast');
  if (toast) {
    toast.innerHTML = '<span class="undo-toast-text">✅ Върнато</span>';
    toastTimer = setTimeout(() => { hideUndoToast(); }, 1500);
  }
  if (modalState.open) renderModal();
  render();
}

/* --- Event delegation --- */
document.addEventListener('click', e => {
  if (e.target.id === 'theme-toggle' || e.target.closest('#theme-toggle')) { toggleTheme(); return; }
  if (e.target.id === 'haptics-toggle' || e.target.closest('#haptics-toggle')) { toggleHaptics(); return; }

  const nav = e.target.closest('.bottom-nav button');
  if (nav) { haptic(10); currentView = nav.dataset.view; pendingAnim = 'fade'; render(); return; }

  const rt = e.target.closest('[data-report-type]');
  if (rt) { haptic(10); currentReportType = rt.dataset.reportType; pendingAnim = 'fade'; render(); return; }

  const lt = e.target.closest('[data-log-type]');
  if (lt) { haptic(10); currentLogType = lt.dataset.logType; pendingAnim = 'fade'; render(); return; }

  const mt = e.target.closest('[data-modal-type]');
  if (mt) {
    const newType = mt.dataset.modalType;
    if (newType === 'income' || newType === 'expense') {
      modalState.type = newType;
      modalState.editId = null;
      modalState.pendingFill = null;
      renderModal();
    }
    return;
  }

  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'prev-week') { haptic(10); currentWeekStart = addDays(currentWeekStart, -7); pendingAnim = 'slide-in-left'; render(); }
  else if (action === 'next-week') { haptic(10); currentWeekStart = addDays(currentWeekStart, 7); pendingAnim = 'slide-in-right'; render(); }
  else if (action === 'prev-month') { haptic(10); currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 1); pendingAnim = 'slide-in-left'; render(); }
  else if (action === 'next-month') { haptic(10); currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() + 1, 1); pendingAnim = 'slide-in-right'; render(); }
  else if (action === 'go-today') {
    haptic(10);
    currentWeekStart = mondayOf(new Date());
    const now = new Date();
    currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    pendingAnim = 'fade';
    render();
  }
  else if (action === 'open-day') { openDay(btn.dataset.date); }
  else if (action === 'open-month') {
    haptic(10);
    const [y, m] = btn.dataset.key.split('-').map(Number);
    currentMonthStart = new Date(y, m - 1, 1);
    currentReportType = 'month';
    pendingAnim = 'fade';
    render();
  }
  else if (action === 'close-modal') { closeModal(); }
  else if (action === 'edit-tx') { startEdit(btn.dataset.id); }
  else if (action === 'cancel-edit') { modalState.editId = null; renderModal(); }
  else if (action === 'pick-category') {
    const form = document.getElementById('add-tx-form');
    if (form) {
      const inp = form.querySelector('[name="category"]');
      if (inp) {
        inp.value = btn.dataset.cat || '';
        form.querySelectorAll('.cat-chip').forEach(chip => {
          if (chip.classList.contains('clear')) return;
          chip.classList.toggle('active', chip.dataset.cat === inp.value);
        });
      }
    }
  }
  else if (action === 'clear-category') {
    const form = document.getElementById('add-tx-form');
    if (form) {
      const inp = form.querySelector('[name="category"]');
      if (inp) {
        inp.value = '';
        form.querySelectorAll('.cat-chip').forEach(chip => {
          if (chip.classList.contains('clear')) return;
          chip.classList.remove('active');
        });
      }
    }
  }
  else if (action === 'clear-log-search') {
    currentLogSearch = '';
    pendingAnim = 'fade';
    render();
    const inp = document.getElementById('log-search');
    if (inp) inp.focus();
  }
  else if (action === 'toggle-log-date-filter') {
    logDateFilterOpen = !logDateFilterOpen;
    pendingAnim = 'fade';
    render();
  }
  else if (action === 'clear-log-date-filter') {
    currentLogDateFrom = '';
    currentLogDateTo = '';
    logDateFilterOpen = false;
    pendingAnim = 'fade';
    render();
  }
  else if (action === 'add-bill') {
    state.bills.push({ id: uid(), name: 'Нова сметка', forecast: 0, actuals: {}, note: '' });
    saveState();
    haptic(15);
    render();
  }
  else if (action === 'delete-bill') {
    const id = btn.dataset.id;
    const bill = state.bills.find(b => b.id === id);
    if (!bill) return;
    state.bills = state.bills.filter(b => b.id !== id);
    saveState();
    haptic([15, 50, 15]);
    showUndoToast('bill', bill, `🗑️ Изтрита сметка: ${bill.name || 'Без име'}`);
    render();
  }
  else if (action === 'delete-tx') {
    const id = btn.dataset.id;
    const tx = state.transactions.find(t => t.id === id);
    if (!tx) return;
    const sign = tx.type === 'income' ? '+' : '−';
    const cat = tx.category || TX_LABELS[tx.type] || 'Запис';
    const msg = `🗑️ Изтрито: ${cat} · ${sign}${fmtGBP(tx.amount)}`;
    state.transactions = state.transactions.filter(t => t.id !== id);
    saveState();
    haptic([15, 50, 15]);
    showUndoToast('tx', tx, msg);
    if (modalState.open) renderModal();
    render();
  }
  else if (action === 'undo-delete') { performUndo(); }
  else if (action === 'copy-actual-forecast') {
    const b = state.bills.find(x => x.id === btn.dataset.id);
    const y = currentMonthStart.getFullYear(), m = currentMonthStart.getMonth();
    const key = monthKey(y, m);
    if (b && b.actuals && b.actuals[key] != null) {
      b.forecast = Number(b.actuals[key]);
      saveState(); render();
      haptic(15);
      alert(`Прогнозата за „${b.name}" е обновена на ${fmtGBP(b.forecast)}.`);
    }
  }
  else if (action === 'copy-week-text') {
    openTextExport(generateWeekReportText(currentWeekStart));
  }
  else if (action === 'copy-month-text') {
    openTextExport(generateMonthReportText(currentMonthStart.getFullYear(), currentMonthStart.getMonth()));
  }
  else if (action === 'copy-month-table') {
    openTextExport(
      generateMonthTableTsv(currentMonthStart.getFullYear(), currentMonthStart.getMonth()),
      '📋 Таблица за копиране'
    );
  }
  else if (action === 'print-report') { haptic(10); window.print(); }
  else if (action === 'close-text-export') { closeTextExport(); }
  else if (action === 'try-copy') { tryCopyText(); }
  else if (action === 'export-json') { exportJson(); }
  else if (action === 'export-csv-bg') { exportCsv(';'); }
  else if (action === 'export-csv-en') { exportCsv(','); }
  else if (action === 'export-csv-lat') { exportCsv(';', true); }
  else if (action === 'import-json') { document.getElementById('import-file').click(); }
  else if (action === 'apply-template') { applyTemplate(btn.dataset.id); }
  else if (action === 'delete-template') {
    const id = btn.dataset.id;
    const tpl = state.templates.find(t => t.id === id);
    if (!tpl) return;
    state.templates = state.templates.filter(t => t.id !== id);
    saveState();
    haptic([15, 50, 15]);
    showUndoToast('template', tpl, `🗑️ Изтрит шаблон: ${tpl.name}`);
    const section = document.getElementById('templates-section');
    if (section) section.outerHTML = renderTemplatesSection();
  }
  else if (action === 'save-template') { saveCurrentAsTemplate(); }
  else if (action === 'install-pwa') { triggerInstall(); }
  else if (action === 'dismiss-install') { haptic(10); dismissInstallBanner(30); }
});

/* --- Live search & chip active state --- */
document.addEventListener('input', e => {
  if (e.target.id === 'log-search') {
    const selStart = e.target.selectionStart;
    const selEnd = e.target.selectionEnd;
    currentLogSearch = e.target.value;
    render();
    const inp = document.getElementById('log-search');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(selStart, selEnd); } catch(_) {}
    }
    return;
  }
  if (e.target.name === 'category' && e.target.closest && e.target.closest('#add-tx-form')) {
    const val = e.target.value;
    e.target.closest('#add-tx-form').querySelectorAll('.cat-chip').forEach(chip => {
      if (chip.classList.contains('clear')) return;
      chip.classList.toggle('active', chip.dataset.cat === val);
    });
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'import-file' && e.target.files && e.target.files[0]) {
    importJson(e.target.files[0]);
    e.target.value = '';
    return;
  }
  if (e.target.id === 'log-date-from') {
    currentLogDateFrom = e.target.value || '';
    if (currentLogDateFrom && currentLogDateTo && currentLogDateFrom > currentLogDateTo) {
      [currentLogDateFrom, currentLogDateTo] = [currentLogDateTo, currentLogDateFrom];
    }
    pendingAnim = 'fade';
    render();
    return;
  }
  if (e.target.id === 'log-date-to') {
    currentLogDateTo = e.target.value || '';
    if (currentLogDateFrom && currentLogDateTo && currentLogDateFrom > currentLogDateTo) {
      [currentLogDateFrom, currentLogDateTo] = [currentLogDateTo, currentLogDateFrom];
    }
    pendingAnim = 'fade';
    render();
    return;
  }
  if (e.target.dataset && e.target.dataset.budget) {
    const y = Number(e.target.dataset.y);
    const m = Number(e.target.dataset.m);
    const type = e.target.dataset.budget;
    const v = e.target.value;
    setBudget(y, m, type, v === '' ? null : parseFloat(v));
    render();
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
  } else if (field === 'note') {
    bill.note = e.target.value.trim().slice(0, 200);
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
  const note = (fd.get('note') || '').trim().slice(0, 200);
  if (!amount || amount <= 0) return;

  if (modalState.editId) {
    const tx = txById(modalState.editId);
    if (!tx) { modalState.editId = null; renderModal(); return; }
    const oldDate = tx.date;
    const newDate = fd.get('edit-date') || oldDate;
    tx.amount = amount;
    tx.category = category || TX_LABELS[tx.type];
    tx.note = note;
    tx.date = newDate;
    if (category) updateRecentCategory(tx.type, category);
    saveState();
    modalState.editId = null;
    haptic(15);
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
    category: category || TX_LABELS[modalState.type],
    note
  });
  if (category) updateRecentCategory(modalState.type, category);
  saveState();
  haptic(15);
  e.target.querySelector('[name="amount"]').value = '';
  e.target.querySelector('[name="category"]').value = '';
  e.target.querySelector('[name="note"]').value = '';
  renderModal();
  render();
});

/* --- Swipe navigation --- */
let swipeState = { x: null, y: null, t: null };

document.addEventListener('touchstart', e => {
  if (e.touches.length !== 1) return;
  if (modalState.open || textExportState.open) return;
  const target = e.target;
  if (target && target.closest && target.closest('input, textarea, select')) return;
  const t = e.touches[0];
  if (t.clientX < 24 || t.clientX > window.innerWidth - 24) return;
  swipeState = { x: t.clientX, y: t.clientY, t: Date.now() };
}, { passive: true });

document.addEventListener('touchmove', e => {
  if (swipeState.x === null || e.touches.length !== 1) return;
  const t = e.touches[0];
  const dx = t.clientX - swipeState.x;
  const dy = t.clientY - swipeState.y;
  if (Math.abs(dx) > 20 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    if (e.cancelable) e.preventDefault();
  }
}, { passive: false });

document.addEventListener('touchend', e => {
  if (swipeState.x === null) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - swipeState.x;
  const dy = t.clientY - swipeState.y;
  const dt = Date.now() - swipeState.t;
  swipeState = { x: null, y: null, t: null };
  if (dt > 800) return;
  if (Math.abs(dy) > Math.abs(dx)) return;
  if (Math.abs(dx) < 60) return;
  if (dx < 0) swipeNext(); else swipePrev();
}, { passive: true });

function swipeNext() {
  haptic(10);
  if (currentView === 'week') {
    currentWeekStart = addDays(currentWeekStart, 7);
    pendingAnim = 'slide-in-right';
    render();
  } else if (currentView === 'bills') {
    currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() + 1, 1);
    pendingAnim = 'slide-in-right';
    render();
  } else if (currentView === 'report') {
    if (currentReportType === 'week') {
      currentWeekStart = addDays(currentWeekStart, 7);
      pendingAnim = 'slide-in-right';
      render();
    } else if (currentReportType === 'month') {
      currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() + 1, 1);
      pendingAnim = 'slide-in-right';
      render();
    }
  } else if (currentView === 'log') {
    if (!currentLogSearch.trim() && !currentLogDateFrom && !currentLogDateTo) {
      currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() + 1, 1);
      pendingAnim = 'slide-in-right';
      render();
    }
  }
}

function swipePrev() {
  haptic(10);
  if (currentView === 'week') {
    currentWeekStart = addDays(currentWeekStart, -7);
    pendingAnim = 'slide-in-left';
    render();
  } else if (currentView === 'bills') {
    currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 1);
    pendingAnim = 'slide-in-left';
    render();
  } else if (currentView === 'report') {
    if (currentReportType === 'week') {
      currentWeekStart = addDays(currentWeekStart, -7);
      pendingAnim = 'slide-in-left';
      render();
    } else if (currentReportType === 'month') {
      currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 1);
      pendingAnim = 'slide-in-left';
      render();
    }
  } else if (currentView === 'log') {
    if (!currentLogSearch.trim() && !currentLogDateFrom && !currentLogDateTo) {
      currentMonthStart = new Date(currentMonthStart.getFullYear(), currentMonthStart.getMonth() - 1, 1);
      pendingAnim = 'slide-in-left';
      render();
    }
  }
}

/* --- Init --- */
initTheme();
initHaptics();
initInstallPrompt();
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
}
