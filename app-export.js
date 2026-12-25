/* ============================================================
   app-export.js — V47

   V47 промени:
   - exportJson(): обвива данните в { schemaVersion, exportedAt, appVersion, data }
   - importJson(): приема и стар (плосък) и нов (обвит) формат
                  + предупреждение при schemaVersion > 5 (по-нова версия)

   Извадено от app.js (split V46):
   - CSV/JSON експорт/импорт
   - Текстов export modal (копирай текст)
   - CSV helpers (csvEscape, transliterate)

   Зарежда се СЛЕД app-charts.js и ПРЕДИ app.js.

   Зависимости (глобални от app.js / app-charts.js):
   - state, saveState, migrateState
   - haptic, escapeHtml
   - modalState, closeModal
   - ymd, parseDate
   - generateWeekReportText, generateMonthReportText,
     generateMonthTableTsv (от app-charts.js)
   ============================================================ */

/* --- Версия на schema за backup файловете --- */
const SCHEMA_VERSION = 5;
const APP_VERSION = 'V47';

/* --- V28: транслитерация BG → Latin --- */
function transliterate(str) {
  if (str == null) return '';
  const map = {
    'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'sht','ъ':'a','ь':'y','ю':'yu','я':'ya',
    'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Е':'E','Ж':'Zh','З':'Z','И':'I','Й':'Y','К':'K','Л':'L','М':'M','Н':'N','О':'O','П':'P','Р':'R','С':'S','Т':'T','У':'U','Ф':'F','Х':'H','Ц':'Ts','Ч':'Ch','Ш':'Sh','Щ':'Sht','Ъ':'A','Ь':'Y','Ю':'Yu','Я':'Ya'
  };
  return String(str).replace(/[\u0400-\u04FF]/g, ch => map[ch] || ch);
}

/* --- CSV escape --- */
function csvEscape(s) {
  if (s == null) return '';
  const str = String(s);
  if (str.includes(',') || str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/* --- Text export modal state --- */
let textExportState = { open: false, text: '', title: '' };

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

/* --- Export / Import --- */

/* V47: JSON експорт с schemaVersion метаданни */
function exportJson() {
  haptic(20);
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    data: state
  };
  const data = JSON.stringify(payload, null, 2);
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

/* V47: JSON импорт — приема стар (плосък) и нов (обвит) формат */
function importJson(file) {
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== 'object') {
        alert('Невалиден файл.'); return;
      }

      let data, schemaVersion;

      // Нов формат (V47+): { schemaVersion, exportedAt, appVersion, data }
      if (
        parsed.data && typeof parsed.data === 'object' &&
        Array.isArray(parsed.data.transactions) &&
        Array.isArray(parsed.data.bills)
      ) {
        data = parsed.data;
        schemaVersion = (typeof parsed.schemaVersion === 'number')
          ? parsed.schemaVersion
          : null;
      }
      // Стар формат (V46 и по-рано): плосък state
      else if (Array.isArray(parsed.transactions) && Array.isArray(parsed.bills)) {
        data = parsed;
        schemaVersion = null; // няма метаданни — приемаме го като валиден
      }
      // Невалиден
      else {
        alert('Невалиден файл.');
        return;
      }

      // Предупреждение при по-нова версия
      if (schemaVersion !== null && schemaVersion > SCHEMA_VERSION) {
        const ok = confirm(
          `⚠️ Този backup е от по-нова версия (schemaVersion ${schemaVersion}).\n` +
          `Текущата версия поддържа до schemaVersion ${SCHEMA_VERSION}.\n` +
          `Импортът може да не работи правилно.\n\n` +
          `Продължи въпреки това?`
        );
        if (!ok) return;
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
