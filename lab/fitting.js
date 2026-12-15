import {
  SLOTS, CATALOG, PRESETS, emptyLook, cloneLook, wearItem, setColor, takeOff, withToggle, entryName, lookName, lookKey,
  layerOrder, renderLayers, renderLook, thumbnail, describeLook, sanitizeLook, isEmptyLook, migrateV1, randomLook,
  countStyles, countColors, countCombos, wornLayers, findItem,
  encodeLook, lookFromHash, pushHistory, popHistory,
} from './fitting-wardrobe.js?v=20261215b';

const $ = id => document.getElementById(id);
const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const slotLabel = id => SLOTS.find(s => s.id === id).label;

let look = lookFromHash(location.hash) ?? cloneLook(PRESETS[5].look); // 分享連結壞掉就當沒有
let tab = 'outer';
let saved = [];
let flip = false;
let past = [];

// ---------- 播報 ----------
function say(text) { flip = !flip; $('fit-status').textContent = text + (flip ? '' : '​'); }
function savedSay(text) { $('saved-status').textContent = text; }

// ---------- 人台：每個部位一個獨立 <g>，換某層只改那一層 ----------
const stage = $('mannequin');
stage.innerHTML = renderLook(look);
const svgEl = stage.querySelector('svg');
const layers = {}, cache = {};
for (const g of svgEl.querySelectorAll('g[data-layer]')) layers[g.dataset.layer] = g;
for (const l of renderLayers(look)) cache[l.id] = l.markup;

function reveal(g) {
  if (reduced()) return;
  g.animate([{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
  const scan = document.querySelector('.scan');
  let box; try { box = g.getBBox(); } catch { return; }
  if (!box.height) return;
  const y0 = box.y / 9, y1 = (box.y + box.height) / 9;
  scan.animate([{ top: y0 + '%', opacity: 0 }, { top: y0 + '%', opacity: 1, offset: .12 }, { top: y1 + '%', opacity: 1, offset: .88 }, { top: y1 + '%', opacity: 0 }], { duration: 640, easing: 'cubic-bezier(.65,0,.35,1)' });
}
function fadeOut(g, oldMarkup) {
  const ghost = g.cloneNode(false);
  ghost.removeAttribute('data-layer'); ghost.innerHTML = oldMarkup;
  g.after(ghost);
  const done = () => ghost.remove();
  ghost.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(14px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.then(done, done);
}
// animate：只對這些 slot 做短動畫
function paint(animate = []) {
  const want = new Set(animate);
  for (const { id, markup } of renderLayers(look)) {
    if (cache[id] === markup) continue;
    const old = cache[id], g = layers[id];
    cache[id] = markup;
    if (!markup && old && want.has(id) && !reduced()) fadeOut(g, old);
    g.innerHTML = markup;
    if (markup && want.has(id)) reveal(g);
  }
  const order = layerOrder(look).map(id => layers[id]);
  const now = [...svgEl.querySelectorAll(':scope > g[data-layer]')];
  if (order.some((g, i) => g !== now[i])) for (const g of order) svgEl.append(g);
  svgEl.setAttribute('aria-label', describeLook(look));
}

// ---------- 變更入口 ----------
function apply(next, { animate = [], message, record = true } = {}) {
  if (record) past = pushHistory(past, look, next);
  look = next;
  paint(animate);
  renderAll();
  if (message) say(message);
}
const diffSlots = (a, b) => SLOTS.map(s => s.id).filter(id => JSON.stringify(a.slots[id]) !== JSON.stringify(b.slots[id]));

// 腰帶畫在上衣之下：沒紮進時會被蓋住，提醒使用者
const beltHint = l => (l.slots.belt && !l.tuck && (l.slots.inner || l.slots.mid) ? '（上衣沒紮進，腰帶被蓋住；按「上衣 不紮進」切成紮進就看得到）' : '');
function chooseItem(slot, itemId) {
  const next = wearItem(look, slot, itemId);
  apply(next, { animate: [slot], message: `已換上${entryName(slot, next.slots[slot])}${slot === 'belt' ? beltHint(next) : ''}` });
}
function chooseNone(slot) {
  if (!look.slots[slot]) return;
  const name = entryName(slot, look.slots[slot]);
  apply(takeOff(look, slot), { animate: [slot], message: `已脫下${name}` });
}
function chooseColor(slot, colorId) {
  const next = setColor(look, slot, colorId);
  apply(next, { animate: [slot], message: `已換上${entryName(slot, next.slots[slot])}${slot === 'belt' ? beltHint(next) : ''}` });
}
function replaceLook(next, message) {
  apply(next, { animate: diffSlots(look, next).concat(look.tuck !== next.tuck ? ['inner', 'mid'] : [], look.open !== next.open ? ['outer'] : []), message });
}

// ---------- 衣櫃 UI ----------
const tabsEl = $('slot-tabs');
function renderTabs() {
  tabsEl.replaceChildren(...SLOTS.map(s => {
    const b = node('button', undefined, 'slot-tab');
    b.type = 'button'; b.id = `tab-${s.id}`; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(s.id === tab));
    b.setAttribute('aria-controls', 'slot-panel'); b.tabIndex = s.id === tab ? 0 : -1; b.dataset.slot = s.id; b.dataset.has = look.slots[s.id] ? '1' : '0';
    b.append(node('span', s.label), node('i'));
    b.setAttribute('aria-label', look.slots[s.id] ? `${s.label}（已穿：${entryName(s.id, look.slots[s.id])}）` : s.label);
    return b;
  }));
}
tabsEl.addEventListener('click', e => { const b = e.target.closest('.slot-tab'); if (b) selectTab(b.dataset.slot); });
tabsEl.addEventListener('keydown', e => {
  const ids = SLOTS.map(s => s.id), i = ids.indexOf(tab);
  const to = { ArrowRight: (i + 1) % ids.length, ArrowLeft: (i + ids.length - 1) % ids.length, Home: 0, End: ids.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault(); selectTab(ids[to], true);
});
function selectTab(slot, focus = true) {
  tab = slot; renderAll();
  if (focus) $(`tab-${slot}`)?.focus();
  $('slot-panel').setAttribute('aria-labelledby', `tab-${slot}`);
}

function renderGrid() {
  const grid = $('style-grid'), entry = look.slots[tab];
  const active = document.activeElement?.closest?.('#style-grid') ? document.activeElement.dataset.item : null;
  const none = node('button', undefined, 'style-btn');
  none.type = 'button'; none.dataset.item = ''; none.setAttribute('aria-pressed', String(!entry)); none.setAttribute('aria-label', `${slotLabel(tab)}：不穿`);
  const nt = node('span', '∅', 'thumb none'); none.append(nt, node('span', '不穿', 'name'));
  none.onclick = () => chooseNone(tab);
  const cells = CATALOG[tab].map(item => {
    const b = node('button', undefined, 'style-btn');
    b.type = 'button'; b.dataset.item = item.id; b.setAttribute('aria-pressed', String(entry?.item === item.id)); b.setAttribute('aria-label', `${slotLabel(tab)}：${item.name}`);
    const th = node('span', undefined, 'thumb');
    const color = entry && item.colors.find(c => c.id === entry.color) ? entry.color : item.colors[0].id;
    th.innerHTML = thumbnail(tab, item.id, color, { open: look.open });
    b.append(th, node('span', item.name, 'name'));
    b.onclick = () => chooseItem(tab, item.id);
    return b;
  });
  grid.replaceChildren(none, ...cells);
  if (active !== null) [...grid.children].find(c => c.dataset.item === active)?.focus();
}
function renderSwatches() {
  const box = $('swatches'), entry = look.slots[tab], item = entry && findItem(tab, entry.item);
  if (!item) { box.replaceChildren(node('p', '先選一個款式，再挑顏色。')); return; }
  box.replaceChildren(...item.colors.map(c => {
    const b = node('button', undefined, 'swatch'); b.type = 'button';
    b.setAttribute('aria-label', `顏色：${c.name}`); b.setAttribute('aria-pressed', String(c.id === entry.color)); b.dataset.color = c.id;
    const i = node('i'); i.style.setProperty('--c', c.alt ? `linear-gradient(135deg,${c.hex} 52%,${c.alt} 52%)` : c.hex);
    i.style.background = c.alt ? `linear-gradient(135deg,${c.hex} 52%,${c.alt} 52%)` : c.hex;
    b.append(i);
    b.onclick = () => chooseColor(tab, c.id);
    return b;
  }));
  const act = document.activeElement?.dataset?.color;
  if (act) [...box.children].find(c => c.dataset.color === act)?.focus();
}
function renderWorn() {
  const list = $('worn-list'), items = wornLayers(look);
  if (!items.length) { list.replaceChildren(node('li', '目前沒有穿任何衣物。到右邊衣櫃挑一件，或點「隨機搭配」。', 'worn-empty')); return; }
  list.replaceChildren(...items.map(w => {
    const li = node('li');
    const jump = node('button', undefined, 'worn-jump'); jump.type = 'button';
    jump.append(node('small', w.label), node('strong', w.name));
    jump.setAttribute('aria-label', `${w.label}：${w.name}，前往這個部位的選擇`);
    jump.onclick = () => selectTab(w.slot);
    const x = node('button', '×', 'worn-x'); x.type = 'button'; x.setAttribute('aria-label', `脫下${w.name}`);
    x.onclick = () => { chooseNone(w.slot); $(`tab-${w.slot}`)?.focus(); };
    li.append(jump, x); return li;
  }));
}
function renderToggles() {
  const t = $('tuck-toggle'), o = $('open-toggle');
  t.setAttribute('aria-checked', String(look.tuck)); t.textContent = look.tuck ? '上衣 已紮進' : '上衣 不紮進';
  o.setAttribute('aria-checked', String(look.open)); o.textContent = look.open ? '外套 敞開' : '外套 扣上';
}
function renderSaveButton() {
  const on = saved.some(l => lookKey(l) === lookKey(look)), b = $('save-look');
  b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '已收藏' : '收藏這套';
}
function renderUndo() { $('undo').disabled = !past.length; }
function renderAll() { renderUndo(); renderTabs(); renderGrid(); renderSwatches(); renderWorn(); renderToggles(); renderSaveButton(); }

function undo() {
  const h = popHistory(past);
  if (!h) return say('沒有更早的步驟了');
  const from = look; past = h.past;
  apply(h.look, { animate: diffSlots(from, h.look).concat(from.tuck !== h.look.tuck ? ['inner', 'mid'] : [], from.open !== h.look.open ? ['outer'] : []), message: '已回到上一步', record: false });
}
$('undo').onclick = undo;
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  e.preventDefault(); undo();
});
$('share-look').onclick = async () => {
  if (isEmptyLook(look)) return say('還沒穿任何東西，先搭一套再分享');
  const url = `${location.origin}${location.pathname}${location.search}#look=${encodeLook(look)}`;
  if (navigator.share) {
    try { await navigator.share({ title: `穿搭試驗室：${lookName(look)}`, url }); return say('已開啟分享'); }
    catch (e) { if (e?.name === 'AbortError') return; /* 其他錯誤改走複製 */ }
  }
  try { await navigator.clipboard.writeText(url); say('已複製這套穿搭的連結，貼給朋友就能看到'); }
  catch { say(`無法自動複製，請手動複製網址列的連結`); }
};
$('tuck-toggle').onclick = () => replaceLook(withToggle(look, 'tuck', !look.tuck), look.tuck ? '上衣已拉出來，不紮進褲子' : '上衣已紮進褲子');
$('open-toggle').onclick = () => replaceLook(withToggle(look, 'open', !look.open), look.open ? '外套已扣上' : '外套已敞開');
$('random-look').onclick = () => { const next = randomLook(); replaceLook(next, `已隨機搭配：${lookName(next)}`); };
$('undress').onclick = () => { if (isEmptyLook(look)) return say('已經沒有穿任何衣物'); replaceLook(emptyLook(), '已全部脫下'); };
$('preset-row').replaceChildren(...PRESETS.map(p => {
  const b = node('button', p.name, 'chip'); b.type = 'button';
  b.onclick = () => replaceLook(cloneLook(p.look), `已套用靈感穿搭：${p.name}`);
  return b;
}));

// ---------- 收藏（整套 slot 組合 + 開合／紮進）----------
const KEY = 'mj-fitting-looks-v2', OLD_KEY = 'mj-fitting-saved-outfits-v1', MAX_SAVED = 60;
const dedupe = list => { const seen = new Set(); return list.filter(l => { const k = lookKey(l); if (seen.has(k)) return false; seen.add(k); return true; }); };
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 2, looks: saved })); return true; }
  catch { savedSay('瀏覽器儲存空間不足，收藏沒有存下來。'); return false; }
}
function loadSaved() {
  let raw;
  try { raw = localStorage.getItem(KEY); } catch { savedSay('收藏無法讀取，已開啟空白清單。'); return []; }
  if (raw === null) {
    // 舊版只存 demo-N；只遷移一次（寫入 v2 後就不再看舊 key），不刪舊 key
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(OLD_KEY) || '[]'); } catch { /* 舊資料壞掉就當空 */ }
    const migrated = migrateV1(ids);
    try { localStorage.setItem(KEY, JSON.stringify({ v: 2, looks: migrated })); } catch { /* 寫不進去下次再試 */ }
    return migrated;
  }
  try {
    const data = JSON.parse(raw), arr = Array.isArray(data) ? data : data?.looks;
    return dedupe((Array.isArray(arr) ? arr : []).map(sanitizeLook).filter(l => l && !isEmptyLook(l))).slice(0, MAX_SAVED);
  } catch { savedSay('收藏資料格式不正確，已開啟空白清單。'); return []; }
}
function renderSaved() {
  $('saved-count').textContent = `${saved.length} 套`;
  const list = $('saved-list');
  list.replaceChildren(...saved.map(l => {
    const name = lookName(l), art = node('article');
    const th = node('div', undefined, 'thumb'); th.innerHTML = renderLook(l, { hidden: true, viewBox: '110 20 380 880' });
    const row = node('div', undefined, 'row');
    const wear = node('button', '穿上'); wear.type = 'button'; wear.setAttribute('aria-label', `穿上收藏的搭配：${name}`);
    wear.onclick = () => { replaceLook(cloneLook(l), `已穿上收藏的搭配：${name}`); $('studio').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); };
    const rm = node('button', '移除'); rm.type = 'button'; rm.setAttribute('aria-label', `移除收藏：${name}`);
    rm.onclick = () => removeSaved(l);
    row.append(wear, rm); art.append(th, node('p', name), row); return art;
  }));
  if (!saved.length) list.append(node('p', '還沒有收藏。\n在上方搭好一套，按「收藏這套」。', 'board-empty'));
  renderSaveButton();
}
function removeSaved(l) {
  const prev = saved; saved = saved.filter(x => lookKey(x) !== lookKey(l));
  if (!persist()) { saved = prev; return renderSaved(); }
  renderSaved(); savedSay(`已移除「${lookName(l)}」的收藏。`);
}
$('save-look').onclick = () => {
  const key = lookKey(look), had = saved.some(l => lookKey(l) === key);
  if (!had && isEmptyLook(look)) return savedSay('還沒穿任何東西，先搭一套再收藏。');
  if (!had && saved.length >= MAX_SAVED) return savedSay(`最多收藏 ${MAX_SAVED} 套，請先移除一些。`);
  const prev = saved;
  saved = had ? saved.filter(l => lookKey(l) !== key) : [...saved, cloneLook(look)];
  if (!persist()) { saved = prev; return renderSaved(); }
  renderSaved(); savedSay(had ? `已移除「${lookName(look)}」的收藏。` : `已收藏「${lookName(look)}」。`);
};

// 顯示款式數與組合數（動態計算）
function fmtBig(big) {
  const n = Number(big);
  if (n < 1e8) return n.toLocaleString('zh-TW');
  const e = Math.floor(Math.log10(n)), sup = String(e).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  return `${(n / 10 ** e).toFixed(1)} × 10${sup}`;
}
$('fit-count').textContent = `${countStyles()} 款・${countColors()} 種配色・約 ${fmtBig(countCombos())} 種搭配`;

saved = loadSaved();
renderAll(); renderSaved();
$('slot-panel').setAttribute('aria-labelledby', `tab-${tab}`);
