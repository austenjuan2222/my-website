import {
  SLOTS, SLOT_IDS, CATALOG, PRESETS, CANVAS, LAYERS, basicLook, cloneLook, wearItem, setColor, takeOff, entryName, lookName, lookKey,
  layerStack, layerUrl, maskUrl, describeLook, sanitizeLook, migrateV1, randomLook,
  countStyles, countColors, countCombos, wornLayers, findItem, slotMeta,
  encodeLook, lookFromHash, pushHistory, popHistory,
} from './fitting-wardrobe.js?v=20261219a';
import { tintPixels } from './fitting-tint.js?v=20261219a';

const $ = id => document.getElementById(id);
const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const slotLabel = id => SLOTS.find(s => s.id === id).label;

let look = lookFromHash(location.hash) ?? cloneLook(PRESETS[5].look); // 分享連結壞掉就當沒有
let tab = 'inner';
let saved = [];
let flip = false;
let past = [];

// ---------- 播報 ----------
function say(text) { flip = !flip; $('fit-status').textContent = text + (flip ? '' : '​'); }
function savedSay(text) { $('saved-status').textContent = text; }

// ---------- 圖層圖片（需要上色的款式在 canvas 算一次後快取）----------
const urlCache = new Map();
async function tintedUrl(url, { hex, lref, contrast }) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height); tintPixels(d.data, hex, lref, contrast); ctx.putImageData(d, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return URL.createObjectURL(blob);
}
// 取不到像素（例如 file:// 開啟）就退回原色圖，不讓整個畫面壞掉
function layerSrc(layer, tint) {
  const url = layerUrl(layer);
  if (!tint) return Promise.resolve(url);
  const k = url + tint.hex;
  if (!urlCache.has(k)) urlCache.set(k, tintedUrl(url, tint).catch(() => url));
  return urlCache.get(k);
}
const maskCss = file => (file ? `url("${maskUrl(file)}")` : '');
function applyMask(img, file) {
  const v = maskCss(file);
  img.style.webkitMaskImage = v; img.style.maskImage = v;
  img.style.webkitMaskSize = img.style.maskSize = '100% 100%';
}

// ---------- 模特兒：每個部位一張獨立圖層，換某層只換那一張 ----------
const stage = $('mannequin');
const Z = { bottoms: 1, base: 2, inner: 3, outer: 4, bag: 5, cap: 6 };
const els = {}; // slot -> { key, el }
function makeImg(slot) {
  const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false;
  img.className = 'layer'; img.dataset.layer = slot; img.style.zIndex = Z[slot]; img.width = CANVAS.w; img.height = CANVAS.h;
  return img;
}
// 舊圖層留到新圖層解碼好才拿掉，換衣服不會閃一下；完成時清掉這個部位所有舊圖（快速連點也不殘留）
const slotImgs = slot => [...stage.querySelectorAll(`.layer[data-layer="${slot}"]:not([data-leaving])`)];
async function setLayer(slot, spec, animate) {
  const cur = els[slot], key = spec ? spec.layer + (spec.tint?.hex ?? '') : '';
  if (cur && cur.key === key) { cur.mask = spec.mask; if (cur.el) applyMask(cur.el, spec.mask); return; }
  const ticket = Symbol();
  els[slot] = spec ? { key, ticket, el: null, mask: spec.mask } : undefined;
  if (!spec) { for (const el of slotImgs(slot)) (animate && !reduced() ? fadeOut(el) : el.remove()); return; }
  const src = await layerSrc(spec.layer, spec.tint);
  if (els[slot]?.ticket !== ticket) return; // 期間又換了
  const img = makeImg(slot); img.src = src; applyMask(img, els[slot].mask);
  try { await img.decode(); } catch { /* 解碼失敗仍放上去 */ }
  if (els[slot]?.ticket !== ticket) return;
  for (const el of slotImgs(slot)) el.remove();
  els[slot].el = img; stage.append(img);
  if (animate && !reduced()) img.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' });
}
function fadeOut(el) {
  el.dataset.leaving = '1';
  const done = () => el.remove();
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' }).finished.then(done, done);
}
function paint(animate = []) {
  const want = new Set(animate), stack = layerStack(look), by = Object.fromEntries(stack.map(l => [l.slot, l]));
  for (const slot of ['bottoms', 'base', 'inner', 'outer', 'bag', 'cap']) setLayer(slot, by[slot] ?? null, want.has(slot));
  stage.setAttribute('role', 'img'); stage.setAttribute('aria-label', describeLook(look));
}

// ---------- 變更入口 ----------
function apply(next, { animate = [], message, record = true } = {}) {
  if (record) past = pushHistory(past, look, next);
  look = next;
  paint(animate);
  renderAll();
  if (message) say(message);
}
const diffSlots = (a, b) => SLOT_IDS.filter(id => JSON.stringify(a.slots[id]) !== JSON.stringify(b.slots[id]));
function chooseItem(slot, itemId) {
  const next = wearItem(look, slot, itemId);
  apply(next, { animate: [slot], message: `已換上${entryName(slot, next.slots[slot])}` });
}
function chooseNone(slot) {
  if (!look.slots[slot]) return;
  const name = entryName(slot, look.slots[slot]);
  apply(takeOff(look, slot), { animate: [slot], message: `已脫下${name}` });
}
function chooseColor(slot, colorId) {
  const next = setColor(look, slot, colorId);
  apply(next, { animate: [slot], message: `已換上${entryName(slot, next.slots[slot])}` });
}
function replaceLook(next, message) { apply(next, { animate: diffSlots(look, next), message }); }

// ---------- 縮圖：用同一張圖層裁切顯示，不另外做圖 ----------
function cropStyle(slot, layerSrcUrl) {
  const [x, y, w, h] = slotMeta(slot).crop, W = CANVAS.w, H = CANVAS.h;
  return `background-image:url("${layerSrcUrl}");background-size:${(W / w) * 100}% ${(H / h) * 100}%;background-position:${w >= W ? 0 : (x / (W - w)) * 100}% ${h >= H ? 0 : (y / (H - h)) * 100}%`;
}
function fillThumb(th, slot, item, colorId) {
  const color = item.colors.find(c => c.id === colorId) ?? item.colors[0];
  const tint = item.tint && color !== item.colors[0] ? { hex: color.hex, lref: LAYERS[item.layer].lref, contrast: item.contrast } : null;
  th.classList.add('crop'); th.style.cssText = cropStyle(slot, layerUrl(item.layer));
  if (tint) layerSrc(item.layer, tint).then(u => { th.style.cssText = cropStyle(slot, u); });
}
// 收藏板的小模特：疊同樣的圖層
function miniFigure(l) {
  const fig = node('div', undefined, 'mini'); fig.setAttribute('aria-hidden', 'true');
  const stack = layerStack(l);
  for (const spec of stack) {
    const img = makeImg(spec.slot); applyMask(img, spec.mask); img.loading = 'lazy';
    layerSrc(spec.layer, spec.tint).then(u => { img.src = u; });
    fig.append(img);
  }
  return fig;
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
  none.hidden = !!slotMeta(tab).required; // 內層、下身一定要穿
  const cells = CATALOG[tab].map(item => {
    const b = node('button', undefined, 'style-btn');
    b.type = 'button'; b.dataset.item = item.id; b.setAttribute('aria-pressed', String(entry?.item === item.id)); b.setAttribute('aria-label', `${slotLabel(tab)}：${item.name}`);
    const th = node('span', undefined, 'thumb');
    const color = entry && item.colors.find(c => c.id === entry.color) ? entry.color : item.colors[0].id;
    fillThumb(th, tab, item, color);
    b.append(th, node('span', item.name, 'name'));
    b.onclick = () => chooseItem(tab, item.id);
    return b;
  });
  grid.replaceChildren(none, ...cells);
  if (active !== null) [...grid.children].find(c => c.dataset.item === active)?.focus();
}
function renderSwatches() {
  const box = $('swatches'), entry = look.slots[tab], item = entry && findItem(tab, entry.item);
  if (!item) { box.replaceChildren(node('p', slotMeta(tab).required ? '先選一個款式，再挑顏色。' : '先選一個款式；這個部位也可以不穿。')); return; }
  if (item.colors.length < 2) { box.replaceChildren(node('p', '這款只有原色，不提供換色。')); return; }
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
function renderSaveButton() {
  const on = saved.some(l => lookKey(l) === lookKey(look)), b = $('save-look');
  b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '已收藏' : '收藏這套';
}
function renderUndo() { $('undo').disabled = !past.length; }
function renderAll() { renderUndo(); renderTabs(); renderGrid(); renderSwatches(); renderWorn(); renderSaveButton(); }

function undo() {
  const h = popHistory(past);
  if (!h) return say('沒有更早的步驟了');
  const from = look; past = h.past;
  apply(h.look, { animate: diffSlots(from, h.look), message: '已回到上一步', record: false });
}
$('undo').onclick = undo;
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  if (e.target.closest?.('input,textarea,select,[contenteditable]')) return;
  e.preventDefault(); undo();
});
$('share-look').onclick = async () => {
  const url = `${location.origin}${location.pathname}${location.search}#look=${encodeLook(look)}`;
  if (navigator.share) {
    try { await navigator.share({ title: `穿搭試驗室：${lookName(look)}`, url }); return say('已開啟分享'); }
    catch (e) { if (e?.name === 'AbortError') return; /* 其他錯誤改走複製 */ }
  }
  try { await navigator.clipboard.writeText(url); say('已複製這套穿搭的連結，貼給朋友就能看到'); }
  catch { say(`無法自動複製，請手動複製網址列的連結`); }
};
$('random-look').onclick = () => { const next = randomLook(); replaceLook(next, `已隨機搭配：${lookName(next)}`); };
$('undress').onclick = () => {
  if (lookKey(look) === lookKey(basicLook())) return say('已經是基本款');
  replaceLook(basicLook(), '已回到基本款（白 Tee 與深灰西裝褲）');
};
$('preset-row').replaceChildren(...PRESETS.map(p => {
  const b = node('button', p.name, 'chip'); b.type = 'button';
  b.onclick = () => replaceLook(cloneLook(p.look), `已套用靈感穿搭：${p.name}`);
  return b;
}));

// ---------- 收藏（整套 slot 組合）----------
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
    return dedupe((Array.isArray(arr) ? arr : []).map(sanitizeLook).filter(Boolean)).slice(0, MAX_SAVED);
  } catch { savedSay('收藏資料格式不正確，已開啟空白清單。'); return []; }
}
function renderSaved() {
  $('saved-count').textContent = `${saved.length} 套`;
  const list = $('saved-list');
  list.replaceChildren(...saved.map(l => {
    const name = lookName(l), art = node('article');
    const th = node('div', undefined, 'thumb'); th.append(miniFigure(l));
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
paint();
