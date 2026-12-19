// 穿搭試驗室資料與純函式（不碰 DOM，可在 node 測試）。
// 人物是同一位模特兒的真人照片，分層疊加：下身 → 頭頸 → 內層 → 外套 → 包包 → 帽子。
// 圖層檔由 scripts/build-fitting-layers.py 產生；fitting-layers.js 記錄檔名、遮罩與上色用的參考亮度。
import { CANVAS, LAYERS } from './fitting-layers.js?v=20261216a';

export { CANVAS, LAYERS };
export const LAYER_DIR = 'lab/img/fitting/layers/'; // 相對於 fitting.html
export const LAYER_ORDER = ['bottoms', 'base', 'inner', 'outer', 'bag', 'cap'];

// ---------- 目錄 ----------
const C = (id, name, hex, n = true) => ({ id, name, hex, n });
const STD = [C('std', '原色', '#8a8f88')];
// 上色款：第一個顏色是照片原色（不處理），其餘由 fitting-tint.js 保留明暗上色
const TEE = [C('white', '白色', '#f4f4f2'), C('black', '黑色', '#1f2124'), C('gray', '灰色', '#8b8e93'), C('navy', '海軍藍', '#1f2d4d'),
  C('wine', '酒紅', '#6b1f2e', false), C('forest', '森林綠', '#24432f', false), C('mustard', '芥黃', '#c79a2b', false), C('sky', '天空藍', '#6c9bd1', false)];
const SWEAT = [C('white', '白色', '#f4f4f2'), C('oat', '米杏', '#d8c9ae'), C('gray', '灰色', '#8b8e93'), C('navy', '海軍藍', '#1f2d4d'),
  C('wine', '酒紅', '#6b1f2e', false), C('olive', '橄欖綠', '#5a6038', false)];
const HOODIE = [C('gray', '灰色', '#aaaeb2'), C('black', '黑色', '#1f2124'), C('navy', '海軍藍', '#1f2d4d'), C('wine', '酒紅', '#6b1f2e', false),
  C('forest', '森林綠', '#24432f', false), C('cream', '奶油白', '#efe8d6')];
const LINEN = [C('white', '白色', '#f4f4f2'), C('lightblue', '淺藍', '#a9c4e0'), C('oat', '米杏', '#d8c9ae'), C('blush', '淡粉', '#e3bfb8', false), C('sage', '鼠尾草綠', '#aebd9f', false)];
const TROUSERS = [C('charcoal', '深灰', '#4a4a4a'), C('gray', '中灰', '#7b7e82'), C('lightgray', '淺灰', '#a9acb0'), C('black', '黑色', '#1f2124'),
  C('navy', '海軍藍', '#1f2d4d'), C('khaki', '卡其', '#a89468'), C('olive', '橄欖綠', '#5a6038', false), C('stone', '石灰白', '#d8d2c4')];

// layer = LAYERS 的 key；tint = 該款可上色
const I = (id, layer, name, colors = STD, tint = false, contrast = 1) => ({ id, layer, name, colors, tint, contrast });
export const INNER = [
  I('tee', 'inner-tee-white', '基本 Tee', TEE, true),
  I('sweat', 'inner-sweat-white', '寬版大學 Tee', SWEAT, true),
  I('linen', 'inner-linen-white', '亞麻襯衫', LINEN, true),
  I('hoodie', 'inner-hoodie-gray', '連帽上衣', HOODIE, true),
  I('ringer', 'inner-ringer-tee', '黑邊滾領 Tee'),
  I('navytee', 'inner-tee-navy', '海軍藍 Tee'),
  I('knit', 'inner-knit-green', '森林綠針織上衣'),
  I('oatsweat', 'inner-sweat-beige', '米色大學 Tee'),
  I('rugby', 'inner-rugby-wine', '酒紅條紋橄欖球衫'),
];
export const OUTER = [
  I('denim', 'outer-denim', '靛藍牛仔外套'),
  I('chore', 'outer-field-khaki', '卡其工裝外套'),
  I('overshirt', 'outer-overshirt-olive', '橄欖綠襯衫外套'),
  I('blazer', 'outer-blazer-black', '黑色西裝外套'),
];
export const BOTTOMS = [
  I('trousers', 'bottoms-trousers-gray', '西裝褲', TROUSERS, true, 0.4),
  I('cargo', 'bottoms-cargo-cream', '米白工裝褲'),
  I('jeans', 'bottoms-jeans-light', '淺藍寬牛仔褲'),
  I('pleat', 'bottoms-pleated-charcoal', '炭灰打褶褲'),
  I('chino', 'bottoms-chino-beige', '米色直筒褲'),
  I('creampleat', 'bottoms-pleated-cream', '奶油色打褶褲'),
];
export const CAP = [I('cap', 'acc-cap', '橄欖綠棒球帽')];
export const BAG = [I('cross', 'acc-bag', '黑色斜背包')];

// 內層、下身必穿；外套、帽子、包包可不穿。crop = 衣櫃縮圖裁切（畫布座標 x,y,w,h）
export const SLOTS = [
  { id: 'inner', label: '內層', required: true, crop: [40, 250, 400, 400] },
  { id: 'outer', label: '外套', crop: [40, 235, 400, 400] },
  { id: 'bottoms', label: '下身', required: true, crop: [80, 790, 320, 270] },
  { id: 'cap', label: '帽子', crop: [120, 0, 240, 240] },
  { id: 'bag', label: '包包', crop: [110, 250, 340, 340] },
];
export const SLOT_IDS = SLOTS.map(s => s.id);
export const CATALOG = { inner: INNER, outer: OUTER, bottoms: BOTTOMS, cap: CAP, bag: BAG };
export const findItem = (slot, id) => (Object.hasOwn(CATALOG, slot) ? CATALOG[slot].find(i => i.id === id) : undefined);
export const findColor = (item, id) => item?.colors.find(c => c.id === id);
export const slotMeta = id => SLOTS.find(s => s.id === id);

// ---------- 狀態（純函式，不就地修改）----------
const BASIC = { inner: { item: 'tee', color: 'white' }, bottoms: { item: 'trousers', color: 'charcoal' } };
export const basicLook = () => ({ slots: { inner: { ...BASIC.inner }, outer: null, bottoms: { ...BASIC.bottoms }, cap: null, bag: null } });
export const cloneLook = look => ({ slots: Object.fromEntries(SLOT_IDS.map(s => [s, look.slots[s] ? { ...look.slots[s] } : null])) });

// 換款：盡量保留顏色 id（同色就同色），否則用該款第一個顏色
export function wearItem(look, slot, itemId, colorId) {
  const item = findItem(slot, itemId);
  if (!item) return look;
  const prev = look.slots[slot]?.color;
  const color = (colorId && findColor(item, colorId)) ? colorId : (prev && findColor(item, prev)) ? prev : item.colors[0].id;
  const next = cloneLook(look);
  next.slots[slot] = { item: item.id, color };
  return next;
}
export function setColor(look, slot, colorId) {
  const e = look.slots[slot], item = e && findItem(slot, e.item);
  if (!item || !findColor(item, colorId)) return look;
  const next = cloneLook(look);
  next.slots[slot] = { item: e.item, color: colorId };
  return next;
}
// 內層、下身必穿：脫下 = 不動
export function takeOff(look, slot) {
  if (slotMeta(slot)?.required) return look;
  const next = cloneLook(look);
  next.slots[slot] = null;
  return next;
}

export function entryName(slot, entry) {
  const item = findItem(slot, entry?.item), color = findColor(item, entry?.color);
  if (!item || !color) return '';
  return item.colors.length > 1 ? `${color.name}${item.name}` : item.name;
}
export function lookName(look) {
  const main = ['outer', 'inner'].find(s => look.slots[s]);
  const base = entryName(main, look.slots[main]);
  const extra = [look.slots.bottoms && entryName('bottoms', look.slots.bottoms), look.slots.bag && entryName('bag', look.slots.bag), look.slots.cap && entryName('cap', look.slots.cap)].filter(Boolean);
  return [base, ...extra].join(' × ');
}
// 外觀相同的搭配有相同的 key（用來去除重複收藏）
export const lookKey = look => JSON.stringify(SLOT_IDS.map(s => (look.slots[s] ? `${look.slots[s].item}/${look.slots[s].color}` : '')));

// ---------- 疊層 ----------
// 回傳要畫的圖層（由下到上）。內層在有外套時用外套的輪廓遮罩裁切（擋掉內層露在外套外面的袖子與手）。
export function layerStack(look) {
  const out = [];
  const outer = look.slots.outer && findItem('outer', look.slots.outer.item);
  for (const slot of LAYER_ORDER) {
    if (slot === 'base') { out.push({ slot, layer: 'base', tint: null, mask: null }); continue; }
    const e = look.slots[slot], item = e && findItem(slot, e.item);
    if (!item) continue;
    const color = findColor(item, e.color);
    out.push({
      slot, layer: item.layer,
      tint: item.tint && color !== item.colors[0] ? { hex: color.hex, lref: LAYERS[item.layer].lref, contrast: item.contrast } : null,
      mask: slot === 'inner' && outer ? LAYERS[outer.layer].mask : null,
    });
  }
  return out;
}
const ASSET_V = '20261219a'; // 圖層檔更新時改這裡，避開舊快取
export const layerUrl = layer => `${LAYER_DIR}${LAYERS[layer].file}?v=${ASSET_V}`;
export const maskUrl = file => `${LAYER_DIR}${file}?v=${ASSET_V}`;
export function describeLook(look) {
  const names = SLOT_IDS.filter(s => look.slots[s]).map(s => entryName(s, look.slots[s]));
  return `模特兒目前穿著：${names.join('、')}`;
}

// ---------- 靈感穿搭（對應回原本照片）----------
const mk = spec => {
  let look = basicLook();
  for (const [slot, [item, color]] of Object.entries(spec)) look = wearItem(look, slot, item, color);
  return look;
};
export const PRESETS = [
  { id: 'demo-0', name: '白色基本 Tee', look: mk({ inner: ['tee', 'white'] }) },
  { id: 'demo-1', name: '寬版白色大學 Tee', look: mk({ inner: ['sweat', 'white'] }) },
  { id: 'demo-2', name: '亞麻白襯衫', look: mk({ inner: ['linen', 'white'] }) },
  { id: 'demo-3', name: '灰色連帽上衣', look: mk({ inner: ['hoodie', 'gray'] }) },
  { id: 'demo-4', name: '黑邊滾領 Tee', look: mk({ inner: ['ringer', 'std'] }) },
  { id: 'demo-5', name: '靛藍牛仔外套', look: mk({ inner: ['tee', 'white'], outer: ['denim', 'std'] }) },
  { id: 'demo-6', name: '森林綠針織上衣', look: mk({ inner: ['knit', 'std'] }) },
  { id: 'demo-7', name: '卡其工裝外套', look: mk({ inner: ['tee', 'white'], outer: ['chore', 'std'] }) },
  { id: 'demo-8', name: '海軍藍 Tee × 米白工裝褲', look: mk({ inner: ['navytee', 'std'], bottoms: ['cargo', 'std'] }) },
  { id: 'demo-9', name: '淺藍牛仔褲 × 黑色斜背包', look: mk({ inner: ['tee', 'white'], bottoms: ['jeans', 'std'], bag: ['cross', 'std'] }) },
  { id: 'demo-10', name: '炭灰打褶褲 × 橄欖綠棒球帽', look: mk({ inner: ['oatsweat', 'std'], bottoms: ['pleat', 'std'], cap: ['cap', 'std'] }) },
  { id: 'demo-11', name: '橄欖綠襯衫外套 × 米色直筒褲', look: mk({ inner: ['tee', 'white'], outer: ['overshirt', 'std'], bottoms: ['chino', 'std'] }) },
  { id: 'demo-12', name: '酒紅條紋橄欖球衫 × 奶油色斜紋褲', look: mk({ inner: ['rugby', 'std'], bottoms: ['creampleat', 'std'] }) },
  { id: 'demo-13', name: '黑色西裝外套 × 灰色西褲', look: mk({ inner: ['linen', 'lightblue'], outer: ['blazer', 'std'], bottoms: ['trousers', 'lightgray'] }) },
];

// ---------- 儲存格式驗證 / 遷移 ----------
// 嚴格驗證：未知 slot、款式一律丟棄；單色款的顏色 id 不符時退回原色（舊連結的顏色 id 不同）；
// 內層、下身若缺或無效，補上基本款
export function sanitizeLook(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const look = basicLook(), s = raw.slots;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return look;
  for (const slot of SLOT_IDS) {
    const e = Object.hasOwn(s, slot) ? s[slot] : null;
    if (!e || typeof e !== 'object' || typeof e.item !== 'string') continue;
    const item = findItem(slot, e.item);
    if (!item) continue;
    const color = typeof e.color === 'string' && findColor(item, e.color) ? e.color : item.colors.length === 1 ? item.colors[0].id : null;
    if (color) look.slots[slot] = { item: item.id, color };
  }
  return look;
}
// ---------- 分享連結：#look=inner-tee-white,outer-denim-std,bottoms-trousers-charcoal ----------
// 款式與顏色 id 只含 a-z，所以用 - 與 , 分隔不會衝突；解碼一律交給 sanitizeLook
export const encodeLook = look => SLOT_IDS.filter(s => look.slots[s]).map(s => `${s}-${look.slots[s].item}-${look.slots[s].color}`).join(',');
export function decodeLook(text) {
  if (typeof text !== 'string' || text.length > 600) return null;
  const raw = { slots: {} };
  let any = false;
  for (const part of text.split(',')) {
    const [slot, item, color, ...rest] = part.split('-');
    if (rest.length || !slot || !item || !color || !Object.hasOwn(CATALOG, slot) || Object.hasOwn(raw.slots, slot)) continue;
    if (!findItem(slot, item)) continue; // 舊版的中層、鞋子等款式不存在，整段丟掉
    raw.slots[slot] = { item, color }; any = true;
  }
  return any ? sanitizeLook(raw) : null;
}
export const lookFromHash = hash => {
  const m = /^#?(?:.*&)?look=([^&]*)/.exec(typeof hash === 'string' ? hash : '');
  return m ? decodeLook(m[1]) : null;
};

// ---------- 復原（past 為舊到新的陣列，不就地修改）----------
export const UNDO_LIMIT = 50;
export function pushHistory(past, prev, next, limit = UNDO_LIMIT) {
  if (JSON.stringify(prev) === JSON.stringify(next)) return past;
  return [...past, cloneLook(prev)].slice(-limit);
}
export const popHistory = past => (past.length ? { look: past[past.length - 1], past: past.slice(0, -1) } : null);

// 舊版 v1 存的是 'demo-0'..'demo-13'，對應第 N 套靈感
export function migrateV1(ids) {
  const out = [], seen = new Set();
  for (const id of Array.isArray(ids) ? ids : []) {
    const p = typeof id === 'string' ? PRESETS.find(x => x.id === id) : undefined;
    if (!p) continue;
    const key = lookKey(p.look);
    if (seen.has(key)) continue;
    seen.add(key); out.push(cloneLook(p.look));
  }
  return out;
}

// ---------- 隨機搭配（多數用中性色，最多一個亮色重點）----------
export function randomLook(rng = Math.random) {
  const pick = a => a[Math.min(a.length - 1, Math.floor(rng() * a.length))];
  const chance = { inner: 1, bottoms: 1, outer: .5, cap: .2, bag: .25 };
  let look = basicLook(), accent = false;
  for (const slot of SLOT_IDS) {
    if (rng() >= chance[slot]) { look.slots[slot] = null; continue; }
    const item = pick(CATALOG[slot]);
    const neutral = item.colors.filter(c => c.n), bold = item.colors.filter(c => !c.n);
    const color = pick(neutral.length && (accent || rng() < .75 || !bold.length) ? neutral : bold.length ? bold : item.colors);
    if (!color.n) accent = true;
    look = wearItem(look, slot, item.id, color.id);
  }
  // 外套與內層同色看不出層次：把內層換成另一個顏色
  const o = look.slots.outer, i = look.slots.inner;
  if (o && i && o.color === i.color && o.color !== 'std') look = setColor(look, 'inner', findItem('inner', i.item).colors.find(c => c.id !== i.color).id);
  return look;
}

// ---------- 計數 ----------
export const countStyles = () => SLOT_IDS.reduce((n, s) => n + CATALOG[s].length, 0);
export const countColors = () => SLOT_IDS.reduce((n, s) => n + CATALOG[s].reduce((a, i) => a + i.colors.length, 0), 0);
// 必穿部位只能在款式×顏色中選一個；可選部位多一個「不穿」
export const countCombos = () => SLOT_IDS.reduce((n, s) => n * BigInt((slotMeta(s).required ? 0 : 1) + CATALOG[s].reduce((a, i) => a + i.colors.length, 0)), 1n);

// 目前穿著清單：先列衣物（由外到內），再列配件
export function wornLayers(look) {
  return ['outer', 'inner', 'bottoms', 'cap', 'bag'].filter(s => look.slots[s])
    .map(slot => ({ slot, label: slotMeta(slot).label, name: entryName(slot, look.slots[slot]) }));
}
