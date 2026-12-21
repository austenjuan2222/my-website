// 倒數日（DAYS UNTIL）畫面：主卡倒數、清單、編輯面板、分享連結、輸出手機桌布。
import { THEMES, themeById, diffParts, resolveTarget, waited, sanitizeEvent, encodeEvent, decodeEvent, defaultEvents, formatDate, badge, cleanName, parseLocal } from './countdown-core.js?v=20261221a';

const $ = (id) => document.getElementById(id);
const KEY = 'days-until-events', KEY_SEL = 'days-until-selected';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const load = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 私密模式 */ } };

let events = load(KEY, null);
events = Array.isArray(events) ? events.map(sanitizeEvent).filter(Boolean) : defaultEvents();
if (!events.length && load(KEY, null) === null) events = defaultEvents();
let selId = load(KEY_SEL, events[0]?.id);
let shared = null; // 從分享連結打開、還沒加進清單的事件
let editing = null;

const save = () => { store(KEY, events); store(KEY_SEL, selId); };
const current = () => shared || events.find((e) => e.id === selId) || events[0] || null;

/* ───────── 主題 ───────── */
function applyTheme(id) {
  const t = themeById(id), s = document.body.style;
  s.setProperty('--a', t.a); s.setProperty('--b', t.b); s.setProperty('--c', t.c); s.setProperty('--deep', t.deep); s.setProperty('--ink', t.ink);
  document.body.dataset.theme = t.id;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.deep);
}

/* ───────── 主卡 ───────── */
const nums = Object.fromEntries([...document.querySelectorAll('.num')].map((n) => [n.dataset.k, n]));
function setDigit(el, text) {
  const cur = el.querySelector('span:not(.out)');
  if (cur && cur.textContent === text) return;
  if (!cur || reduced.matches || document.visibilityState !== 'visible') { el.innerHTML = ''; const s = document.createElement('span'); s.textContent = text; el.append(s); return; }
  cur.classList.add('out');
  cur.addEventListener('animationend', () => cur.remove(), { once: true });
  setTimeout(() => cur.remove(), 400);
  const s = document.createElement('span'); s.className = 'in'; s.textContent = text; el.append(s);
}

let lastMinute = -1;
function renderHero() {
  const ev = current();
  const empty = !ev;
  $('clock').hidden = empty; $('share').hidden = empty; $('save-img').hidden = empty; $('edit').hidden = empty || !!shared;
  $('adopt').hidden = !shared;
  if (empty) {
    $('ev-name').textContent = '還沒有倒數'; $('ev-when').textContent = '按下面的「＋」新增第一個期待的日子'; $('kicker').textContent = 'DAYS UNTIL'; $('meter').hidden = true;
    document.title = '倒數日 | Meng-Chieh';
    return;
  }
  applyTheme(ev.theme);
  const now = Date.now(), target = resolveTarget(ev, now);
  const p = diffParts(target.getTime(), now);
  document.body.classList.toggle('past', p.past);
  if ($('ev-name').textContent !== ev.name) $('ev-name').textContent = ev.name;
  const when = `${formatDate(target)}${ev.yearly ? '・每年' : ''}`;
  if ($('ev-when').textContent !== when) $('ev-when').textContent = when;
  $('kicker').textContent = p.past ? 'DAYS SINCE · 已經過了' : shared ? 'DAYS UNTIL · 朋友分享給你' : 'DAYS UNTIL · 還有';
  setDigit(nums.days, String(p.days));
  setDigit(nums.hours, String(p.hours).padStart(2, '0'));
  setDigit(nums.minutes, String(p.minutes).padStart(2, '0'));
  setDigit(nums.seconds, String(p.seconds).padStart(2, '0'));
  if (p.minutes !== lastMinute) {
    lastMinute = p.minutes;
    $('sr-left').textContent = `${ev.name}${p.past ? '已經過了' : '還有'} ${p.days} 天 ${p.hours} 小時 ${p.minutes} 分`;
    document.title = `${p.past ? '已過' : '還有'} ${p.days} 天・${ev.name}｜倒數日`;
    const w = p.past ? 1 : waited(ev.createdAt, target.getTime(), now);
    const show = !p.past && !shared && !ev.id.startsWith('def') && target.getTime() - ev.createdAt > 864e5;
    $('meter').hidden = !show;
    if (show) {
      $('meter-fill').style.width = `${(w * 100).toFixed(1)}%`;
      const weeks = Math.floor(p.days / 7), rest = p.days % 7;
      $('meter-text').textContent = `${weeks ? `${weeks} 週${rest ? ` ${rest} 天` : ''}` : `${p.days} 天`}・已等了 ${Math.round(w * 100)}%`;
    }
  }
}

/* ───────── 清單 ───────── */
function renderRail() {
  const now = Date.now();
  const list = $('rail-list');
  list.innerHTML = '';
  const sorted = [...events].sort((a, b) => resolveTarget(a, now) - resolveTarget(b, now));
  for (const ev of sorted) {
    const t = themeById(ev.theme), target = resolveTarget(ev, now);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'card'; b.dataset.id = ev.id;
    b.style.cssText = `--ca:${t.a};--cb:${t.b};--cc:${t.c};--deep:${t.deep}`;
    if (!shared && ev.id === selId) b.setAttribute('aria-current', 'true');
    const d = document.createElement('span'); d.className = 'd'; d.textContent = badge(target.getTime(), now);
    const wrap = document.createElement('span');
    const n = document.createElement('span'); n.className = 'n'; n.textContent = ev.name;
    const w = document.createElement('span'); w.className = 'w'; w.textContent = `${target.getMonth() + 1} 月 ${target.getDate()} 日${ev.yearly ? '・每年' : ''}`;
    wrap.append(n, w);
    b.append(d, wrap);
    b.setAttribute('aria-label', `${ev.name}，${d.textContent}`);
    li.append(b); list.append(li);
  }
  const li = document.createElement('li');
  li.innerHTML = '<button type="button" class="card add" id="add"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>新增倒數</button>';
  list.append(li);
  $('rail-count').textContent = events.length ? `${events.length} 個` : '';
}

$('rail-list').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'add') { openSheet(null); return; }
  shared = null; selId = b.dataset.id; save();
  if (location.hash) history.replaceState(null, '', location.pathname);
  lastMinute = -1; renderHero(); renderRail();
  document.getElementById('hero').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
});

/* ───────── 編輯面板 ───────── */
const sheet = $('sheet');
const themeBox = $('f-themes');
themeBox.insertAdjacentHTML('beforeend', THEMES.map((t) => `<label><input type="radio" name="theme" value="${t.id}"><span class="sw" style="background:radial-gradient(80% 90% at 20% 15%,${t.b},transparent 70%),radial-gradient(80% 90% at 90% 30%,${t.a},transparent 70%),radial-gradient(90% 80% at 50% 110%,${t.c},transparent 70%),${t.deep}"></span>${t.name}</label>`).join(''));

function openSheet(ev) {
  editing = ev;
  $('sheet-title').textContent = ev ? '編輯倒數' : '新增倒數';
  $('f-name').value = ev?.name || '';
  const today = new Date(); today.setDate(today.getDate() + 30);
  $('f-date').value = ev?.date || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  $('f-time').value = ev && ev.time !== '00:00' ? ev.time : '';
  $('f-yearly').checked = !!ev?.yearly;
  const th = ev?.theme || THEMES[(events.length + 1) % THEMES.length].id;
  for (const r of themeBox.querySelectorAll('input')) r.checked = r.value === th;
  $('f-delete').hidden = !ev;
  $('f-err').textContent = '';
  resetDelete();
  if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
  setTimeout(() => $('f-name').focus(), 30);
}
function closeSheet() { if (sheet.open) sheet.close?.(); sheet.removeAttribute('open'); }

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = cleanName($('f-name').value);
  const date = $('f-date').value, time = $('f-time').value || '00:00';
  if (!name) { $('f-err').textContent = '幫這個日子取個名字'; $('f-name').focus(); return; }
  if (!parseLocal(date, time)) { $('f-err').textContent = '日期看起來不對，再選一次'; $('f-date').focus(); return; }
  const theme = themeBox.querySelector('input:checked')?.value || 'aurora';
  const yearly = $('f-yearly').checked;
  if (editing) {
    Object.assign(editing, sanitizeEvent({ ...editing, name, date, time, yearly, theme }));
    selId = editing.id;
  } else {
    const ev = sanitizeEvent({ name, date, time, yearly, theme, createdAt: Date.now() });
    events.push(ev); selId = ev.id;
  }
  shared = null; save(); closeSheet();
  if (location.hash) history.replaceState(null, '', location.pathname);
  lastMinute = -1; renderHero(); renderRail();
  const target = resolveTarget(current(), Date.now());
  toast(target < Date.now() ? '已儲存，這個日子已經過了，會顯示過了多久' : '已儲存');
});
$('f-cancel').addEventListener('click', closeSheet);
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

let delArmed = 0;
function resetDelete() { clearTimeout(delArmed); delArmed = 0; $('f-delete').textContent = '刪除'; }
$('f-delete').addEventListener('click', () => {
  if (!editing) return;
  if (!delArmed) { $('f-delete').textContent = '再按一次刪除'; delArmed = setTimeout(resetDelete, 3000); return; }
  resetDelete();
  events = events.filter((e) => e.id !== editing.id);
  selId = events[0]?.id; editing = null; save(); closeSheet();
  lastMinute = -1; renderHero(); renderRail(); toast('已刪除');
});

$('edit').addEventListener('click', () => { const ev = current(); if (ev && !shared) openSheet(ev); });
$('adopt').addEventListener('click', () => {
  if (!shared) return;
  const ev = sanitizeEvent({ ...shared, createdAt: Date.now() });
  events.push(ev); selId = ev.id; shared = null; save();
  history.replaceState(null, '', location.pathname);
  lastMinute = -1; renderHero(); renderRail(); toast(`已加到你的倒數：${ev.name}`);
});

/* ───────── 分享與桌布 ───────── */
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

$('share').addEventListener('click', async () => {
  const ev = current(); if (!ev) return;
  const url = `${location.origin}${location.pathname}#e=${encodeEvent(ev)}`;
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: `倒數：${ev.name}`, url }); return; }
    await navigator.clipboard.writeText(url); toast('連結已複製，貼給朋友就能看到同一張倒數');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    history.replaceState(null, '', url); toast('沒辦法自動複製，連結已放在網址列');
  }
});

function drawWallpaper(ev) {
  const W = 1080, H = 1920, t = themeById(ev.theme);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = t.deep; g.fillRect(0, 0, W, H);
  const blob = (x, y, r, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; };
  blob(120, 260, 1100, t.b, 0.95); blob(1000, 620, 900, t.a, 0.85); blob(420, 1880, 1000, t.c, 0.8);
  // 細顆粒
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const now = Date.now(), target = resolveTarget(ev, now), p = diffParts(target.getTime(), now);
  const font = (w, s) => `${w} ${s}px system-ui,-apple-system,"PingFang TC","Noto Sans TC",sans-serif`;
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 30;
  g.font = font(600, 34); g.globalAlpha = 0.9; g.fillText(p.past ? 'DAYS SINCE' : 'DAYS UNTIL', W / 2, 760); g.globalAlpha = 1;
  let size = 92; g.font = font(700, size);
  while (g.measureText(ev.name).width > W - 160 && size > 48) { size -= 4; g.font = font(700, size); }
  g.fillText(ev.name, W / 2, 870);
  g.font = font(700, 300); g.fillText(String(p.days), W / 2, 1180);
  g.font = font(500, 44); g.fillText(p.past ? '天前' : '天', W / 2, 1260);
  g.shadowBlur = 0; g.globalAlpha = 0.85; g.font = font(500, 36);
  g.fillText(formatDate(target), W / 2, 1360);
  g.font = '28px ui-monospace,Consolas,monospace'; g.globalAlpha = 0.7;
  g.fillText('MC / DAYS UNTIL', W / 2, H - 120); g.globalAlpha = 1;
  return c;
}
$('save-img').addEventListener('click', () => {
  const ev = current(); if (!ev) return;
  drawWallpaper(ev).toBlob((blob) => {
    if (!blob) { toast('這個瀏覽器存不了圖'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `倒數-${ev.name}.png`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('已存成 1080×1920 桌布');
  }, 'image/png');
});

/* ───────── 開場 ───────── */
function readHash() {
  const m = /#e=([A-Za-z0-9_-]+)/.exec(location.hash);
  shared = m ? decodeEvent(m[1]) : null;
  if (m && !shared) toast('這個分享連結看不懂，可能被截斷了');
  if (shared) shared = { ...shared, id: 'shared00' };
}
window.addEventListener('hashchange', () => { readHash(); lastMinute = -1; renderHero(); renderRail(); });
document.addEventListener('keydown', (e) => {
  if (sheet.open || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key.toLowerCase() === 'n') { e.preventDefault(); openSheet(null); }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { lastMinute = -1; renderHero(); renderRail(); } });

document.body.classList.add('boot');
readHash();
renderHero(); renderRail();
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('boot')));
setInterval(renderHero, 1000);
setInterval(renderRail, 60_000);
