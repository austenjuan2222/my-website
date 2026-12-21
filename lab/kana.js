// 五十音練習（KANA DOJO）畫面：選範圍、四選一、熟練表、發音。
import { ROWS, KANA, pool, grade, pickNext, choices, mastery } from './kana-core.js?v=20261221a';

const $ = (id) => document.getElementById(id);
const KEY = 'kana-dojo';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = load();
const st = {
  script: ['h', 'k', 'mix'].includes(saved.script) ? saved.script : 'h',
  rows: Array.isArray(saved.rows) && saved.rows.length ? saved.rows.filter((r) => ROWS.some((x) => x.id === r)) : ['a', 'k', 's', 't', 'n'],
  stats: saved.stats && typeof saved.stats === 'object' ? saved.stats : {},
};
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ script: st.script, rows: st.rows, stats: st.stats })); } catch { /* 私密模式 */ } };
let session = { right: 0, total: 0, streak: 0 };
let list = [], cur = null, answered = false, nextTimer = 0;

/* ───────── 發音：有日文語音才顯示喇叭 ───────── */
let jaVoice = null;
function findVoice() {
  if (!('speechSynthesis' in window)) return;
  jaVoice = speechSynthesis.getVoices().find((v) => /^ja(-|_|$)/i.test(v.lang)) || null;
  $('speak').hidden = !jaVoice;
}
if ('speechSynthesis' in window) { findVoice(); speechSynthesis.addEventListener?.('voiceschanged', findVoice); }
function say(text) {
  if (!jaVoice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.voice = jaVoice; u.lang = jaVoice.lang; u.rate = 0.8;
  speechSynthesis.speak(u);
}

/* ───────── 範圍 ───────── */
$('rows').innerHTML = ROWS.map((r) => `<button type="button" data-r="${r.id}" class="${r.voiced ? 'v' : ''}" aria-pressed="false" lang="ja">${r.label}</button>`).join('');
function renderSetup() {
  for (const b of $('scripts').querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.s === st.script));
  for (const b of $('rows').querySelectorAll('button')) b.setAttribute('aria-pressed', String(st.rows.includes(b.dataset.r)));
}
function rebuild() {
  list = pool(st.rows, st.script);
  persist(); renderSetup(); renderChart(); next();
}
$('scripts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.script = b.dataset.s; rebuild(); });
$('rows').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const r = b.dataset.r;
  if (st.rows.includes(r)) { if (st.rows.length === 1) return; st.rows = st.rows.filter((x) => x !== r); } else st.rows = [...st.rows, r];
  rebuild();
});
document.querySelector('.quick').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  st.rows = b.dataset.q === 'first' ? ['a', 'k', 's', 't', 'n'] : b.dataset.q === 'plain' ? ROWS.filter((r) => !r.voiced).map((r) => r.id) : ROWS.map((r) => r.id);
  rebuild();
});

/* ───────── 出題 ───────── */
const LABEL = { h: '平假名', k: '片假名' };
function next() {
  clearTimeout(nextTimer);
  cur = pickNext(list, st.stats, cur?.sid);
  answered = false;
  const card = $('card'); card.classList.remove('ok', 'bad');
  const g = $('glyph'); g.textContent = cur.ch; g.classList.remove('in'); void g.offsetWidth; g.classList.add('in');
  $('tag').textContent = LABEL[cur.script];
  $('answer').textContent = '';
  $('stamp').classList.remove('on');
  const opts = choices(cur);
  $('choices').innerHTML = opts.map((r, i) => `<button type="button" data-r="${r}"><small>${i + 1}</small>${r}</button>`).join('');
}
function answer(r, btn) {
  if (answered) { next(); return; }
  answered = true;
  const ok = r === cur.r;
  st.stats = grade(st.stats, cur.sid, ok); persist();
  session.total += 1; if (ok) { session.right += 1; session.streak += 1; } else session.streak = 0;
  const card = $('card');
  card.classList.add(ok ? 'ok' : 'bad');
  for (const b of $('choices').querySelectorAll('button')) {
    if (b.dataset.r === cur.r) b.classList.add('ok');
    else if (b === btn) b.classList.add('bad');
  }
  $('answer').innerHTML = ok ? '' : `<span lang="ja">${cur.ch}</span> 唸作<b>${cur.r}</b>`;
  if (ok && session.streak && session.streak % 10 === 0) { const s = $('stamp'); s.textContent = session.streak; s.classList.add('on'); }
  say(cur.ch);
  renderStats(); renderChart();
  nextTimer = setTimeout(next, ok ? 650 : 1800);
}
$('choices').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) answer(b.dataset.r, b); });
$('card').addEventListener('click', (e) => { if (e.target.closest('.speak')) return; if (answered) next(); });
$('speak').addEventListener('click', () => cur && say(cur.ch));

function renderStats() {
  $('s-streak').textContent = session.streak;
  $('s-acc').textContent = session.total ? `${Math.round((session.right / session.total) * 100)}%` : '—';
  const m = mastery(list, st.stats);
  $('s-mbar').style.width = `${(m * 100).toFixed(1)}%`;
  $('s-mtext').textContent = `這個範圍熟練度 ${Math.round(m * 100)}%`;
}

/* ───────── 熟練表（傳統直排：あ行在最右邊） ───────── */
const SLOTS = { y: [0, null, 1, null, 2], w: [0, null, null, null, 1] };
function renderChart() {
  const sc = st.script === 'k' ? 'k' : 'h';
  const cols = [];
  for (const row of ROWS) {
    const items = KANA.filter((k) => k.row === row.id && k.r !== 'n');
    const slots = SLOTS[row.id] || [0, 1, 2, 3, 4];
    cols.push({ row, cells: slots.map((i) => (i === null ? null : items[i])) });
    if (row.id === 'w') cols.push({ row: { id: 'nn', voiced: false }, cells: [KANA.find((k) => k.r === 'n'), null, null, null, null] });
  }
  $('chart-grid').innerHTML = cols.map(({ row, cells }) => `<div class="col${row.voiced ? ' v' : ''}">${cells.map((k) => {
    if (!k) return '<span class="gap" aria-hidden="true"></span>';
    const box = st.stats[`${sc}-${k.id}`]?.box || 0;
    const ch = sc === 'k' ? k.k : k.h;
    return `<button type="button" class="b${box}" data-ch="${ch}" aria-label="${ch} ${k.r}，熟練度 ${box}／4"><b lang="ja">${ch}</b><small>${k.r}</small></button>`;
  }).join('')}</div>`).join('');
}
$('chart-grid').addEventListener('click', (e) => { const b = e.target.closest('button[data-ch]'); if (b) say(b.dataset.ch); });

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (/^[1-4]$/.test(e.key)) { const b = $('choices').querySelectorAll('button')[Number(e.key) - 1]; if (b) answer(b.dataset.r, b); }
  else if (e.key === 'Enter' && answered && !e.target.closest('button,a')) next();
  else if (e.key.toLowerCase() === 's') cur && say(cur.ch);
});

rebuild();
renderStats();
