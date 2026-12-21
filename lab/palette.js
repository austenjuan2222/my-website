import { MODES, generate, normalizeHex, hexToRgb, rgbToHex, rgbToOklch, contrast, textOn, grade, encode, decode, toCss, toTailwind, toJson, scale, nameOf, extractPalette, simulateCvd, CVD, trackGradient, fromLch } from './palette-core.js?v=20261221c';

const $ = (s) => document.querySelector(s);
const stage = $('#stage'), modesEl = $('#modes'), countEl = $('#count');
const SAVE_KEY = 'hue-studio-saved', PREF_KEY = 'hue-studio-pref';

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式：靜默略過 */ } },
};

const pref = store.get(PREF_KEY, {});
const state = {
  colors: [], // { hex, locked }
  mode: MODES.some((m) => m.id === pref.mode) ? pref.mode : 'analogous',
  sel: 0,
  theme: 'light',
  cvd: 'none',
  fmt: 'css',
  past: [],
  future: [],
};

const ICON = {
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

// ── 歷史 ──
const snap = () => state.colors.map((c) => ({ ...c }));
function commit(next) {
  state.past.push(snap());
  if (state.past.length > 80) state.past.shift();
  state.future = [];
  state.colors = next;
  render();
}
function undo() { if (!state.past.length) return; state.future.push(snap()); state.colors = state.past.pop(); clampSel(); render(); }
function redo() { if (!state.future.length) return; state.past.push(snap()); state.colors = state.future.pop(); clampSel(); render(); }
const clampSel = () => { state.sel = Math.min(state.sel, state.colors.length - 1); };

function fresh(count = state.colors.length || 5, base = null) {
  const locked = Array.from({ length: count }, (_, i) => (state.colors[i]?.locked ? state.colors[i].hex : null));
  const hexes = generate({ mode: state.mode, count, base, locked });
  return hexes.map((hex, i) => ({ hex, locked: Boolean(locked[i]) }));
}
function shuffle() {
  if (srcUrl) setSrc(null);
  if (state.colors.every((c) => c.locked)) { toast('全部都鎖住了，先解鎖一格再換'); return; }
  commit(fresh());
}

// ── 舞台 ──
function buildColumns() {
  stage.replaceChildren();
  state.colors.forEach((_, i) => {
    const col = document.createElement('div');
    col.className = 'col enter';
    col.style.setProperty('--i', i);
    col.dataset.i = i;
    col.innerHTML = `
      <div class="col-info"><p class="col-name"></p><button type="button" class="col-hex" data-act="copy"></button>
        <div class="col-meta"><span class="pill ratio"></span><span class="lch"></span></div></div>
      <div class="col-tools">
        <button type="button" class="ct ct-lock" data-act="lock"></button>
        <button type="button" class="ct" data-act="left" aria-label="往左移">${ICON.left}</button>
        <button type="button" class="ct" data-act="right" aria-label="往右移">${ICON.right}</button>
        <button type="button" class="ct" data-act="remove" aria-label="移除這個顏色">${ICON.x}</button>
      </div>
      <span class="lock-badge" aria-hidden="true">${ICON.lock}</span><i class="sel-mark" aria-hidden="true"></i>`;
    col.addEventListener('animationend', () => col.classList.remove('enter'), { once: true });
    stage.append(col);
  });
}

function render() {
  if (stage.children.length !== state.colors.length) buildColumns();
  const n = state.colors.length;
  [...stage.children].forEach((col, i) => {
    const { hex, locked } = state.colors[i];
    const fg = textOn(hex), ratio = contrast(hex, fg), lch = rgbToOklch(hexToRgb(hex));
    col.style.setProperty('--bg', hex);
    col.style.setProperty('--fg', fg);
    col.classList.toggle('locked', locked);
    col.classList.toggle('sel', i === state.sel);
    col.querySelector('.col-name').textContent = nameOf(hex);
    const hb = col.querySelector('.col-hex');
    hb.textContent = hex.slice(1);
    hb.setAttribute('aria-label', `複製色碼 ${hex}`);
    col.querySelector('.ratio').textContent = `${fg === '#ffffff' ? '白字' : '黑字'} ${ratio.toFixed(1)} · ${grade(ratio)}`;
    col.querySelector('.lch').textContent = `L ${(lch.l * 100).toFixed(0)} C ${lch.c.toFixed(2)} H ${lch.h.toFixed(0)}`;
    const lb = col.querySelector('[data-act=lock]');
    lb.innerHTML = locked ? ICON.lock : ICON.unlock;
    lb.setAttribute('aria-pressed', String(locked));
    lb.setAttribute('aria-label', locked ? '解除鎖定' : '鎖住這個顏色');
    col.querySelector('[data-act=left]').hidden = i === 0;
    col.querySelector('[data-act=right]').hidden = i === n - 1;
    col.querySelector('[data-act=remove]').hidden = n <= 2;
  });
  countEl.value = countEl.textContent = n;
  $('#less').disabled = n <= 2;
  $('#more').disabled = n >= 7;
  $('#undo').disabled = !state.past.length;
  $('#redo').disabled = !state.future.length;
  const selHex = state.colors[state.sel].hex;
  $('#base').value = selHex;
  document.documentElement.style.setProperty('--c1', selHex);
  $('#kicker-dots').innerHTML = state.colors.map((c) => `<i style="background:${c.hex}"></i>`).join('');
  renderPreview();
  renderScale();
  renderTune();
  renderMatrix();
  renderCode();
  renderSaveState();
  history.replaceState(null, '', '#' + encode(state.colors.map((c) => c.hex)));
}

let drag = null, justDragged = false;
stage.addEventListener('pointerdown', (e) => {
  const col = e.target.closest('.col');
  if (!col || e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button') || matchMedia('(max-width:640px)').matches) return;
  const cols = [...stage.children];
  drag = { col, i: +col.dataset.i, x0: e.clientX, moved: false, to: +col.dataset.i, rects: cols.map((c) => c.getBoundingClientRect()), id: e.pointerId };
});
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x0;
  if (!drag.moved) { if (Math.abs(dx) < 6) return; drag.moved = true; drag.col.classList.add('dragging'); drag.col.setPointerCapture?.(e.pointerId); }
  drag.col.style.transform = `translateX(${dx}px)`;
  const r = drag.rects[drag.i], cx = r.left + r.width / 2 + dx;
  let to = drag.rects.findIndex((q) => cx < q.right);
  if (to < 0) to = drag.rects.length - 1;
  drag.to = to;
  [...stage.children].forEach((c, j) => {
    if (c === drag.col) return;
    const shift = drag.i < to && j > drag.i && j <= to ? -r.width : drag.i > to && j >= to && j < drag.i ? r.width : 0;
    c.style.transform = shift ? `translateX(${shift}px)` : '';
  });
});
addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!d.moved) return;
  justDragged = true; setTimeout(() => { justDragged = false; }, 0);
  stage.classList.add('no-anim');
  [...stage.children].forEach((c) => { c.style.transform = ''; c.classList.remove('dragging'); });
  if (d.to !== d.i) {
    const next = snap(); const [m] = next.splice(d.i, 1); next.splice(d.to, 0, m);
    state.sel = d.to; commit(next);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('no-anim')));
});

stage.addEventListener('click', (e) => {
  if (justDragged) return;
  const col = e.target.closest('.col');
  if (!col) return;
  const i = +col.dataset.i;
  const act = e.target.closest('[data-act]')?.dataset.act;
  const c = state.colors;
  if (act === 'copy') { copy(c[i].hex, `已複製 ${c[i].hex.toUpperCase()}`, c[i].hex); state.sel = i; render(); return; }
  if (act === 'lock') { state.colors = c.map((x, k) => (k === i ? { ...x, locked: !x.locked } : x)); state.sel = i; render(); return; }
  if (act === 'left' || act === 'right') {
    const j = act === 'left' ? i - 1 : i + 1;
    const next = snap(); [next[i], next[j]] = [next[j], next[i]];
    state.sel = j; commit(next); return;
  }
  if (act === 'remove') { const next = snap(); next.splice(i, 1); state.sel = Math.max(0, Math.min(state.sel, next.length - 1)); commit(next); return; }
  if (state.sel !== i) { state.sel = i; render(); }
});

// ── 工具列 ──
modesEl.innerHTML = MODES.map((m) => `<button type="button" role="radio" data-v="${m.id}" aria-checked="${m.id === state.mode}">${m.label}</button>`).join('');
function radio(group, onPick) {
  group.addEventListener('click', (e) => {
    const b = e.target.closest('[role=radio]');
    if (!b) return;
    group.querySelectorAll('[role=radio]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    onPick(b.dataset.v);
  });
}
radio(modesEl, (v) => { state.mode = v; store.set(PREF_KEY, { mode: v }); shuffle(); });
$('#cvd').innerHTML = CVD.map((c) => `<button type="button" role="radio" data-v="${c.id}" aria-checked="${c.id === 'none'}">${c.label}</button>`).join('');
radio($('#cvd'), (v) => { state.cvd = v; renderPreview(); renderMatrix(); });
radio($('#theme'), (v) => { state.theme = v; renderPreview(); });
radio($('#fmt'), (v) => { state.fmt = v; renderCode(); });

$('#go').addEventListener('click', shuffle);
$('#undo').addEventListener('click', undo);
$('#redo').addEventListener('click', redo);
$('#more').addEventListener('click', () => {
  if (state.colors.length >= 7) return;
  const locked = state.colors.map((c) => c.hex).concat(null);
  const hexes = generate({ mode: state.mode, count: locked.length, locked });
  commit(snap().concat({ hex: hexes.at(-1), locked: false }));
});
$('#less').addEventListener('click', () => {
  if (state.colors.length <= 2) return;
  const next = snap();
  let k = next.map((c) => c.locked).lastIndexOf(false);
  if (k < 0) k = next.length - 1;
  next.splice(k, 1);
  clampSel(); state.sel = Math.min(state.sel, next.length - 1);
  commit(next);
});
const base = $('#base');
base.addEventListener('input', () => {
  const hex = normalizeHex(base.value);
  if (!hex) return;
  const col = stage.children[state.sel];
  col?.style.setProperty('--bg', hex);
  col?.style.setProperty('--fg', textOn(hex));
});
base.addEventListener('change', () => {
  const hex = normalizeHex(base.value);
  if (!hex) return;
  state.past.push(snap()); state.future = [];
  state.colors = state.colors.map((c, i) => (i === state.sel ? { hex, locked: true } : c));
  const next = fresh(state.colors.length, hex);
  state.colors = next;
  render();
  toast(`以 ${hex.toUpperCase()} 為主色重新搭配`, hex);
});

addEventListener('keydown', (e) => {
  const t = e.target;
  const typing = t.closest?.('input:not([type=range]),textarea,select,[contenteditable]');
  if (e.code === 'Space' && !typing && (t.closest?.('#stage') || !t.closest?.('button,a,[role=radio]'))) { e.preventDefault(); shuffle(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const n = state.colors.length;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    if (t.closest?.('[role=radiogroup],input[type=range]')) return;
    e.preventDefault(); state.sel = (state.sel + (e.key === 'ArrowRight' ? 1 : n - 1)) % n; render();
  } else if (e.key.toLowerCase() === 'l') {
    state.colors = state.colors.map((c, i) => (i === state.sel ? { ...c, locked: !c.locked } : c)); render();
    toast(state.colors[state.sel].locked ? '已鎖住' : '已解鎖', state.colors[state.sel].hex);
  } else if (e.key.toLowerCase() === 'c') {
    const h = state.colors[state.sel].hex; copy(h, `已複製 ${h.toUpperCase()}`, h);
  }
});

// ── 預覽 ──
const mix = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => v + (y[i] - v) * t)); };
export function roles(hexes, theme) {
  const byL = [...hexes].sort((a, b) => rgbToOklch(hexToRgb(b)).l - rgbToOklch(hexToRgb(a)).l);
  let bg = byL[0], ink = byL.at(-1);
  if (theme === 'dark') [bg, ink] = [ink, bg];
  // 底色和字色太接近時補一個保底
  if (contrast(bg, ink) < 7) {
    if (theme === 'dark') { bg = mix(bg, '#0b0b0c', 0.75); ink = mix(ink, '#ffffff', 0.85); }
    else { bg = mix(bg, '#ffffff', 0.85); ink = mix(ink, '#0b0b0c', 0.75); }
  }
  const mid = hexes.filter((h) => h !== byL[0] && h !== byL.at(-1));
  const pool = (mid.length ? mid : hexes).slice().sort((a, b) => rgbToOklch(hexToRgb(b)).c - rgbToOklch(hexToRgb(a)).c);
  const primary = pool[0], accent = pool[1] || pool[0];
  return {
    bg, ink, primary, accent,
    surface: mix(bg, ink, 0.07),
    muted: mix(ink, bg, 0.38),
    onPrimary: textOn(primary), onAccent: textOn(accent),
  };
}
function renderPreview() {
  const r = roles(state.colors.map((c) => simulateCvd(c.hex, state.cvd)), state.theme), site = $('#site'), s = site.style;
  site.classList.toggle('cvd', state.cvd !== 'none');
  site.dataset.cvd = `${CVD.find((c) => c.id === state.cvd).label}模擬`;
  s.setProperty('--p-bg', r.bg); s.setProperty('--p-ink', r.ink); s.setProperty('--p-surface', r.surface);
  s.setProperty('--p-muted', r.muted); s.setProperty('--p-primary', r.primary); s.setProperty('--p-on-primary', r.onPrimary);
  s.setProperty('--p-accent', r.accent); s.setProperty('--p-on-accent', r.onAccent);
}

function renderScale() {
  const hex = state.colors[state.sel].hex;
  $('#scale-name').textContent = `${nameOf(hex)} · ${hex.toUpperCase()}`;
  $('#scale').innerHTML = scale(hex).map((h, i) => `<button type="button" style="--bg:${h};--fg:${textOn(h)}" data-hex="${h}" aria-label="複製 ${h}">${i === 0 ? 50 : i * 100}</button>`).join('');
}
// ── 微調 ──
let tuneLch = null, tuneFrom = -1, tuning = false;
const T = { l: $('#t-l'), c: $('#t-c'), h: $('#t-h') };
function paintTune() {
  for (const ch of ['l', 'c', 'h']) {
    T[ch].value = tuneLch[ch];
    T[ch].style.setProperty('--track', trackGradient(tuneLch, ch));
    T[ch].style.setProperty('--thumb', fromLch(tuneLch));
  }
  $('#o-l').textContent = (tuneLch.l * 100).toFixed(0);
  $('#o-c').textContent = tuneLch.c.toFixed(3);
  $('#o-h').textContent = tuneLch.h.toFixed(0) + '°';
}
function renderTune() {
  const hex = state.colors[state.sel].hex;
  if (!tuning || tuneFrom !== state.sel) tuneLch = rgbToOklch(hexToRgb(hex));
  $('#tune-name').textContent = hex.toUpperCase();
  paintTune();
}
for (const ch of ['l', 'c', 'h']) {
  T[ch].addEventListener('input', () => {
    if (!tuning) { state.past.push(snap()); state.future = []; tuning = true; tuneFrom = state.sel; }
    tuneLch = { ...tuneLch, [ch]: +T[ch].value };
    const hex = fromLch(tuneLch);
    state.colors = state.colors.map((c, i) => (i === state.sel ? { hex, locked: true } : c));
    render();
  });
  T[ch].addEventListener('change', () => { tuning = false; });
}

$('#scale').addEventListener('click', (e) => { const b = e.target.closest('[data-hex]'); if (b) copy(b.dataset.hex, `已複製 ${b.dataset.hex.toUpperCase()}`, b.dataset.hex); });

function renderMatrix() {
  const hs = state.colors.map((c) => simulateCvd(c.hex, state.cvd)), n = hs.length, m = $('#matrix');
  m.style.gridTemplateColumns = `28px repeat(${n}, 1fr)`;
  let html = '<span role="columnheader"></span>' + hs.map((h) => `<span class="lab" role="columnheader" aria-label="底色 ${h}"><i style="background:${h}"></i></span>`).join('');
  for (const fg of hs) {
    html += `<span class="lab" role="rowheader" aria-label="字色 ${fg}"><i style="background:${fg}"></i></span>`;
    for (const bg of hs) {
      if (fg === bg) { html += `<span class="cell" role="cell" style="background:${bg}"></span>`; continue; }
      const r = contrast(fg, bg), g = grade(r);
      html += `<span class="cell${r < 3 ? ' bad' : ''}" role="cell" style="background:${bg};color:${fg}" title="${fg} 在 ${bg} 上：${r.toFixed(2)}"><b>Aa</b>${r.toFixed(1)}${r >= 4.5 ? ' ' + g : ''}</span>`;
    }
  }
  m.innerHTML = html;
}

// ── 匯出 ──
const FMT = { css: toCss, tw: toTailwind, json: toJson };
function renderCode() {
  const hs = state.colors.map((c) => c.hex);
  const text = FMT[state.fmt](hs);
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  $('#code').innerHTML = esc.replace(/#[0-9a-f]{6}/g, (h) => `<span class="sw" style="background:${h}"></span>${h}`);
}
$('#copy-code').addEventListener('click', () => copy(FMT[state.fmt](state.colors.map((c) => c.hex)), '已複製程式碼'));
const shareUrl = () => location.href.split('#')[0] + '#' + encode(state.colors.map((c) => c.hex));
$('#link').addEventListener('click', () => copy(shareUrl(), '分享連結已複製'));
if (navigator.share) {
  $('#share').hidden = false;
  $('#share').addEventListener('click', () => navigator.share({ title: '配色工作室', text: state.colors.map((c) => c.hex.toUpperCase()).join(' '), url: shareUrl() }).catch(() => {}));
}
$('#png').addEventListener('click', () => {
  const W = 1600, H = 900, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), hs = state.colors.map((c) => c.hex), w = W / hs.length;
  hs.forEach((h, i) => {
    g.fillStyle = h; g.fillRect(Math.floor(i * w), 0, Math.ceil(w) + 1, H);
    g.fillStyle = textOn(h);
    g.font = '600 40px ui-monospace, Menlo, Consolas, monospace';
    g.fillText(h.slice(1).toUpperCase(), i * w + 36, H - 92);
    g.globalAlpha = 0.72; g.font = '22px system-ui, "PingFang TC", "Microsoft JhengHei", sans-serif';
    g.fillText(nameOf(h), i * w + 38, H - 140); g.globalAlpha = 1;
  });
  g.fillStyle = textOn(hs[0]); g.globalAlpha = 0.6; g.font = '18px ui-monospace, Menlo, monospace';
  g.fillText('HUE STUDIO · MENG-CHIEH', 38, 54); g.globalAlpha = 1;
  cv.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `palette-${encode(hs)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('色卡已下載');
  }, 'image/png');
});

// ── 收藏 ──
const key = () => encode(state.colors.map((c) => c.hex));
function renderSaveState() {
  const saved = store.get(SAVE_KEY, []);
  const on = saved.includes(key());
  const b = $('#save');
  b.setAttribute('aria-pressed', String(on));
  b.textContent = on ? '♥' : '♡';
  b.setAttribute('aria-label', on ? '取消收藏' : '收藏這組');
}
function renderSaved() {
  const saved = store.get(SAVE_KEY, []);
  $('#saved-empty').hidden = saved.length > 0;
  $('#saved-count').textContent = saved.length ? `${saved.length} 組` : '';
  $('#saved-list').innerHTML = saved.map((k) => {
    const hs = decode(k) || [];
    return `<div class="saved-item"><button type="button" class="load" data-k="${k}" aria-label="載入這組配色 ${hs.join(' ')}">${hs.map((h) => `<i style="background:${h}"></i>`).join('')}</button>
      <div class="row"><span>${hs.map((h) => h.slice(1, 4)).join(' ')}</span><button type="button" class="del" data-del="${k}" aria-label="刪除這組收藏">✕</button></div></div>`;
  }).join('');
}
$('#save').addEventListener('click', () => {
  const k = key();
  let saved = store.get(SAVE_KEY, []);
  if (saved.includes(k)) { saved = saved.filter((x) => x !== k); toast('已取消收藏'); }
  else { saved = [k, ...saved].slice(0, 36); toast('已收藏，往下捲就看得到'); }
  store.set(SAVE_KEY, saved);
  renderSaveState(); renderSaved();
});
$('#saved-list').addEventListener('click', (e) => {
  const del = e.target.closest('[data-del]');
  if (del) { store.set(SAVE_KEY, store.get(SAVE_KEY, []).filter((x) => x !== del.dataset.del)); renderSaved(); renderSaveState(); return; }
  const load = e.target.closest('[data-k]');
  if (!load) return;
  const hs = decode(load.dataset.k);
  if (!hs) return;
  state.sel = 0;
  commit(hs.map((hex) => ({ hex, locked: false })));
  document.getElementById('stage').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
});

// ── 照片取色 ──
const wrap = $('.stage-wrap');
let srcUrl = null;
async function fromImage(file) {
  if (!file || !file.type.startsWith('image/')) { toast('這不是圖片檔'); return; }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { toast('讀不到這張圖片'); return; }
  const k = Math.min(1, 200 / Math.max(bmp.width, bmp.height));
  const cv = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) });
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close?.();
  const n = state.colors.length;
  let hs = extractPalette(g.getImageData(0, 0, cv.width, cv.height).data, n);
  if (!hs.length) { toast('這張圖幾乎是透明的，抓不到顏色'); return; }
  if (hs.length < n) hs = generate({ mode: state.mode, count: n, locked: hs.concat(Array(n - hs.length).fill(null)) });
  state.sel = 0;
  commit(hs.map((hex) => ({ hex, locked: false })));
  setSrc(URL.createObjectURL(file));
  toast('已從照片抓出主要顏色，照片沒有上傳');
}
$('#photo').addEventListener('change', (e) => { fromImage(e.target.files[0]); e.target.value = ''; });
function setSrc(url) {
  if (srcUrl) URL.revokeObjectURL(srcUrl);
  srcUrl = url;
  const img = $('#src-img'), lab = $('.photo');
  img.hidden = !url;
  if (url) img.src = url; else img.removeAttribute('src');
  lab.classList.toggle('has-src', Boolean(url));
  lab.title = url ? '目前配色取自這張照片，點一下換一張' : '從照片取色（也可以拖進來或貼上）';
}
let dragDepth = 0;
const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (!hasFile(e)) return; e.preventDefault(); dragDepth++; wrap.classList.add('dropping'); });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; wrap.classList.remove('dropping'); } });
addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); });
addEventListener('drop', (e) => {
  if (!hasFile(e)) return;
  e.preventDefault(); dragDepth = 0; wrap.classList.remove('dropping');
  fromImage(e.dataTransfer.files[0]);
});
addEventListener('paste', (e) => {
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (item) { e.preventDefault(); fromImage(item.getAsFile()); return; }
  const text = e.clipboardData?.getData('text') || '';
  const hexes = (text.match(/#?[0-9a-f]{6}\b/gi) || []).map(normalizeHex).filter(Boolean).slice(0, 7);
  if (hexes.length >= 2 && !e.target.closest?.('input,textarea')) { e.preventDefault(); state.sel = 0; commit(hexes.map((hex) => ({ hex, locked: false }))); toast(`已貼上 ${hexes.length} 個色碼`); }
});

// ── 小工具 ──
let toastTimer;
function toast(msg, chip) {
  const t = $('#toast');
  t.innerHTML = (chip ? `<i style="background:${chip}"></i>` : '') + `<span></span>`;
  t.querySelector('span').textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1800);
}
async function copy(text, msg, chip) {
  try { await navigator.clipboard.writeText(text); toast(msg, chip); }
  catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove();
    toast(ok ? msg : '瀏覽器不讓複製，請手動選取', chip);
  }
}

// ── 開始 ──
const fromHash = decode(decodeURIComponent(location.hash.slice(1)));
state.colors = fromHash ? fromHash.map((hex) => ({ hex, locked: false })) : fresh(5);
render();
renderSaved();
addEventListener('hashchange', () => {
  const hs = decode(decodeURIComponent(location.hash.slice(1)));
  if (hs && encode(hs) !== key()) { state.sel = 0; commit(hs.map((hex) => ({ hex, locked: false }))); }
});
