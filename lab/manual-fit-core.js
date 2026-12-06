// lab/manual-fit-core.js
// 純函式核心：無 DOM、無副作用，可在 Node 單元測試中直接驗證。
// 只做 normalization / validation / crop clamp / transforms。
// 來源限制重用現有 lab/upgrade-core.js 的 safeImage / safeSource / validWear，不另造較弱的檢查。

import { safeImage, safeSource, validWear } from './upgrade-core.js';

// ---- 常數 ----------------------------------------------------------------
export const WIDTH = 600;
export const HEIGHT = 900;
export const MAX_LAYERS = 8;
export const STORAGE_KEY = 'mj-manual-fit'; // 獨立 key，絕不覆蓋 mj-wardrobe
export const STATE_VERSION = 1;
export const CATEGORIES = Object.freeze(['tops', 'bottoms', 'shoes', 'outerwear', 'accessories']);
export const DEFAULT_CATEGORY = 'accessories';
export const CROP_KEYS = Object.freeze(['top', 'bottom', 'left', 'right']); // 上/下/左/右
export const MIN_CROP_REMAINING = 10; // 裁切後每軸至少保留 10%
export const MAX_CROP = 90;
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 8;
export const MIN_OPACITY = 0;
export const MAX_OPACITY = 1;
export const MIN_ROTATION = -180;
export const MAX_ROTATION = 180;
export const X_MIN = -WIDTH;
export const X_MAX = WIDTH * 2;
export const Y_MIN = -HEIGHT;
export const Y_MAX = HEIGHT * 2;
export const DPR_MAX = 2; // devicePixelRatio 上限
export const CANVAS_INSET = 24; // 畫布內縮，人物看得全
export const KEYBOARD_STEP = 1;
export const KEYBOARD_STEP_LARGE = 10;
export const TITLE_MAX_ITEM = 220;
export const TITLE_MAX_OWN = 60;
export const ID_MAX = 80;

// 相容別名
export const CANVAS_WIDTH = WIDTH;
export const CANVAS_HEIGHT = HEIGHT;

// model.webp 第一位模特兒 sprite 原背景裁法（與 fitting.css / fitting.js 對齊）：
//   background-size: 513% 111.76%; background-position: 0.37% 100%; m=.37
// 等價 sourceWidth=img.width/5.13, sourceHeight=img.height/1.1176,
//       sx=(img.width-sourceWidth)*.0037, sy=img.height-sourceHeight
export const MODEL_SPRITE_SIZE_X = 5.13;
export const MODEL_SPRITE_SIZE_Y = 1.1176;
export const MODEL_SPRITE_POS_X = 0.0037;
export const MODEL_SPRITE_POS_Y = 1;

// 分類對應人物區域的預設位置（600×900 畫布，中心錨點，全身人物內縮後大致對位）
const PLACEMENTS = Object.freeze({
  tops: { x: 300, y: 335, scale: 0.9, rotation: 0, opacity: 1 },
  outerwear: { x: 300, y: 335, scale: 1, rotation: 0, opacity: 1 },
  bottoms: { x: 300, y: 645, scale: 0.7, rotation: 0, opacity: 1 },
  shoes: { x: 300, y: 829, scale: 0.44, rotation: 0, opacity: 1 },
  accessories: { x: 300, y: 140, scale: 0.3, rotation: 0, opacity: 1 },
});

const EMPTY_CROP = Object.freeze({ top: 0, bottom: 0, left: 0, right: 0 });

// ---- 基本數字正規化 ------------------------------------------------------
export function toFiniteNumber(value, fallback = 0) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return fallback;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : fallback;
  }
  return fallback; // null / undefined / object / boolean / NaN 一律走 fallback
}

export function clampNumber(value, min, max, fallback = 0) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return fallback;
  const n = toFiniteNumber(value, fallback);
  return Math.min(max, Math.max(min, n));
}

// ---- 分類 ----------------------------------------------------------------
export function normalizeCategory(value) {
  return CATEGORIES.includes(value) ? value : DEFAULT_CATEGORY;
}
export function isGarmentCategory(value) { return CATEGORIES.includes(value); }

// ---- 來源驗證（不信任任意 URL） ------------------------------------------
function cleanString(value, max) { return typeof value === 'string' ? value.slice(0, max) : ''; }

// kind=item 且 upgrade-core validWear（https CDN allowlist image + wear.jp source）
function canonicalItemSource(item) {
  if (!item || typeof item !== 'object' || item.kind !== 'item') return null;
  if (!validWear(item)) return null; // kind=look 在 kind 已先過濾；再縱深防禦
  if (!isGarmentCategory(item.category)) return null;
  if (!safeImage(item.image)) return null;
  if (!safeSource(item.source)) return null;
  if(item.images!==undefined&&(!Array.isArray(item.images)||item.images.length>24||item.images.some(image=>typeof image!=='string'||!safeImage(image))))return null;
  return {
    kind: 'item',
    id: cleanString(item.id, ID_MAX - 1),
    title: cleanString(item.title, TITLE_MAX_ITEM),
    category: normalizeCategory(item.category),
    image: item.image,
    source: item.source,
    ...(item.images===undefined?{}:{images:[...item.images]}),
  };
}

// kind=own 且同 fitting.js isOwn：id 'own-'、title≤60、category、safeImage(image,true) dataURL
export function isOwnGarment(item) {
  return Boolean(
    item && typeof item === 'object' &&
    item.kind === 'own' &&
    typeof item.id === 'string' && item.id.startsWith('own-') && item.id.length < ID_MAX &&
    typeof item.title === 'string' && item.title.length <= TITLE_MAX_OWN &&
    isGarmentCategory(item.category) &&
    safeImage(item.image, true)
  );
}

function canonicalOwnSource(item) {
  if (!isOwnGarment(item)) return null;
  return {
    kind: 'own',
    id: cleanString(item.id, ID_MAX - 1),
    title: cleanString(item.title, TITLE_MAX_OWN),
    category: normalizeCategory(item.category),
    image: item.image, // data:image/(jpeg|png|webp);base64，不上傳
  };
}

// 將 WEAR item / own item / 已正規化 item 轉為 canonical item；無法驗證回 null。
export function canonicalizeSource(input) {
  if (!input || typeof input !== 'object') return null;
  if (input.kind === 'item') return canonicalItemSource(input);
  if (input.kind === 'own') return canonicalOwnSource(input);
  return null; // kind=look 整套真人照、demo、未知 kind 全部拒絕
}

// 固定 API：是否為可用單品衣物來源（kind=item validWear 或 kind=own isOwn）。kind=look 一律 false。
export function validGarment(item) { return canonicalizeSource(item) !== null; }

// 禁止任意 URL：只允許 safeImage 的 https CDN（item）或安全 dataURL（own）
export function isSafeGarmentImage(kind, image) {
  if (kind === 'item') return safeImage(image);
  if (kind === 'own') return safeImage(image, true);
  return false;
}

// ---- transform -----------------------------------------------------------
export function normalizeRotation(value, fallback = 0) {
  return clampNumber(value, MIN_ROTATION, MAX_ROTATION, fallback);
}

export function defaultTransform(category) {
  return { ...PLACEMENTS[normalizeCategory(category)] };
}
// 相容別名
export function defaultPlacement(category) { return defaultTransform(category); }

export function normalizeTransform(transform, defaults) {
  const d = (defaults && typeof defaults === 'object') ? defaults : {};
  const baseX = clampNumber(d.x, X_MIN, X_MAX, WIDTH / 2);
  const baseY = clampNumber(d.y, Y_MIN, Y_MAX, HEIGHT / 2);
  const baseScale = clampNumber(d.scale, MIN_SCALE, MAX_SCALE, 1);
  const baseRotation = normalizeRotation(d.rotation, 0);
  const baseOpacity = clampNumber(d.opacity, MIN_OPACITY, MAX_OPACITY, 1);
  if (!transform || typeof transform !== 'object') {
    return { x: baseX, y: baseY, scale: baseScale, rotation: baseRotation, opacity: baseOpacity };
  }
  return {
    x: clampNumber(transform.x, X_MIN, X_MAX, baseX),
    y: clampNumber(transform.y, Y_MIN, Y_MAX, baseY),
    scale: clampNumber(transform.scale, MIN_SCALE, MAX_SCALE, baseScale),
    rotation: normalizeRotation(transform.rotation, baseRotation),
    opacity: clampNumber(transform.opacity, MIN_OPACITY, MAX_OPACITY, baseOpacity),
  };
}

// 以中心錨點計算已縮放 + 裁切後的外接框（未旋轉矩形 + rotation）
export function layerBounds(layer, imgWidth, imgHeight) {
  const t = normalizeTransform(layer && layer.transform);
  const rem = cropRemaining(layer && layer.crop);
  const iw = toFiniteNumber(imgWidth, 0);
  const ih = toFiniteNumber(imgHeight, 0);
  const w = Math.max(0, iw * rem.w / 100 * t.scale);
  const h = Math.max(0, ih * rem.h / 100 * t.scale);
  return {
    cx: t.x, cy: t.y, w, h, rotation: t.rotation,
    left: t.x - w / 2, top: t.y - h / 2, right: t.x + w / 2, bottom: t.y + h / 2,
  };
}

// 命中測試：把點反向旋轉回圖層本地座標，看是否落在外接矩形內
export function hitTestLayer(layer, px, py, imgWidth, imgHeight) {
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  const b = layerBounds(layer, imgWidth, imgHeight);
  if (b.w <= 0 || b.h <= 0) return false;
  const ang = -b.rotation * Math.PI / 180;
  const dx = px - b.cx;
  const dy = py - b.cy;
  const rx = dx * Math.cos(ang) - dy * Math.sin(ang);
  const ry = dx * Math.sin(ang) + dy * Math.cos(ang);
  return Math.abs(rx) <= b.w / 2 && Math.abs(ry) <= b.h / 2;
}

export function translateTransform(transform, dx, dy) {
  const t = normalizeTransform(transform);
  return {
    ...t,
    x: clampNumber(t.x + toFiniteNumber(dx, 0), X_MIN, X_MAX, t.x),
    y: clampNumber(t.y + toFiniteNumber(dy, 0), Y_MIN, Y_MAX, t.y),
  };
}

export function setTransformField(transform, field, value) {
  const t = normalizeTransform(transform);
  if (field === 'x') return { ...t, x: clampNumber(value, X_MIN, X_MAX, t.x) };
  if (field === 'y') return { ...t, y: clampNumber(value, Y_MIN, Y_MAX, t.y) };
  if (field === 'scale') return { ...t, scale: clampNumber(value, MIN_SCALE, MAX_SCALE, t.scale) };
  if (field === 'rotation') return { ...t, rotation: normalizeRotation(value, t.rotation) };
  if (field === 'opacity') return { ...t, opacity: clampNumber(value, MIN_OPACITY, MAX_OPACITY, t.opacity) };
  return t;
}

// 重設該件位置：transform 回預設分類位置
export function resetTransform(category) { return defaultTransform(category); }

// ---- crop（上/下/左/右百分比，每軸剩餘至少 MIN_CROP_REMAINING） ----------
function clampCropValue(v) { return clampNumber(v, 0, MAX_CROP, 0); }
function roundDown4(v) { return Math.floor(v * 10000) / 10000; } // 只往下取整，避免把和推過 90

export function normalizeCrop(crop) {
  const c = { top: 0, bottom: 0, left: 0, right: 0 };
  if (crop && typeof crop === 'object') {
    for (const k of CROP_KEYS) c[k] = clampCropValue(crop[k]);
  }
  fixCropPair(c, 'top', 'bottom');
  fixCropPair(c, 'left', 'right');
  return { top: roundDown4(c.top), bottom: roundDown4(c.bottom), left: roundDown4(c.left), right: roundDown4(c.right) };
}

function fixCropPair(c, a, b) {
  const limit = 100 - MIN_CROP_REMAINING; // 90
  if (c[a] + c[b] > limit) {
    const scale = limit / (c[a] + c[b]);
    c[a] *= scale; c[b] *= scale;
  }
  if (c[a] + c[b] > limit) c[b] = Math.max(0, limit - c[a]); // 硬安全
  if (c[a] + c[b] > limit) c[a] = Math.max(0, limit - c[b]);
}

// 單軸剩餘百分比（保證 ≥ MIN_CROP_REMAINING）
export function cropRemaining(crop) {
  const c = normalizeCrop(crop);
  return {
    w: roundDown4(Math.max(MIN_CROP_REMAINING, 100 - c.left - c.right)),
    h: roundDown4(Math.max(MIN_CROP_REMAINING, 100 - c.top - c.bottom)),
  };
}

// 裁切轉成原圖像素 source rect（給 canvas.drawImage）
export function cropPixels(crop, imgWidth, imgHeight) {
  const c = normalizeCrop(crop);
  const iw = Math.max(0, toFiniteNumber(imgWidth, 0));
  const ih = Math.max(0, toFiniteNumber(imgHeight, 0));
  const sx = iw * c.left / 100;
  const sy = ih * c.top / 100;
  const sw = Math.max(0, iw * (100 - c.left - c.right) / 100);
  const sh = Math.max(0, ih * (100 - c.top - c.bottom) / 100);
  return { sx, sy, sw, sh };
}

// 滑桿 max：調整單一邊時保證該軸剩餘 ≥ MIN_CROP_REMAINING
export function cropSliderMax(crop, key) {
  const c = normalizeCrop(crop);
  const limit = 100 - MIN_CROP_REMAINING;
  switch (key) {
    case 'left': return Math.max(0, roundDown4(limit - c.right));
    case 'right': return Math.max(0, roundDown4(limit - c.left));
    case 'top': return Math.max(0, roundDown4(limit - c.bottom));
    case 'bottom': return Math.max(0, roundDown4(limit - c.top));
    default: return limit;
  }
}

export function setCrop(crop, key, value) {
  const c = normalizeCrop(crop);
  if (!CROP_KEYS.includes(key)) return c;
  c[key] = clampNumber(value, 0, cropSliderMax(c, key), 0);
  return normalizeCrop(c);
}

// ---- model sprite --------------------------------------------------------
export function modelSprite(imgWidth, imgHeight) {
  const w = toFiniteNumber(imgWidth, 0);
  const h = toFiniteNumber(imgHeight, 0);
  if (w <= 0 || h <= 0) return { sx: 0, sy: 0, sw: 0, sh: 0 };
  const sw = w / MODEL_SPRITE_SIZE_X;
  const sh = h / MODEL_SPRITE_SIZE_Y;
  return { sx: (w - sw) * MODEL_SPRITE_POS_X, sy: (h - sh) * MODEL_SPRITE_POS_Y, sw, sh };
}

// ---- layer / state -------------------------------------------------------
let layerSeq = 0;
export function newLayerId() { layerSeq += 1; return `mf-${Date.now().toString(36)}-${layerSeq}`; }

// 固定 API：createLayer(item) → {item, transform, crop} 或 null（來源不合法）
export function createLayer(item) {
  const canonical = canonicalizeSource(item);
  if (!canonical) return null;
  return {
    item: canonical,
    transform: defaultTransform(canonical.category),
    crop: { ...EMPTY_CROP },
  };
}

function normalizeLayer(layer) {
  if (!layer || typeof layer !== 'object') return null;
  const item = canonicalizeSource(layer.item || layer);
  if (!item) return null;
  if (layer.cutout !== undefined && (typeof layer.cutout !== 'string' || !safeImage(layer.cutout, true))) return null;
  return {
    item,
    transform: normalizeTransform(layer.transform, defaultTransform(item.category)),
    crop: normalizeCrop(layer.crop),
    ...(layer.cutout === undefined ? {} : {cutout: layer.cutout}),
  };
}

export function clampSelectedIndex(index, length) {
  if (!Number.isInteger(length) || length <= 0) return -1;
  const i = typeof index === 'number' && Number.isFinite(index) ? Math.trunc(index) : 0;
  return Math.min(length - 1, Math.max(0, i));
}

// 固定 API：normalizeState(obj) → {version:1, layers:[{item,transform,crop}], selected} 或 null
// invalid shape / unsafe item / over8 → null。version 必須為 1。壞資料不會被「放寬」驗證。
export function normalizeState(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return null; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  if (obj.version !== STATE_VERSION) return null;
  if (!Array.isArray(obj.layers)) return null;
  if (obj.layers.length > MAX_LAYERS) return null; // over8 → null
  const layers = obj.layers.map(normalizeLayer);
  if (layers.some(l => l === null)) return null; // unsafe item → null
  const selectedKey = obj.selected !== undefined ? obj.selected : obj.selectedIndex; // 相容別名
  const selected = clampSelectedIndex(selectedKey, layers.length);
  return { version: STATE_VERSION, layers, selected };
}

// 相容別名
export function parseState(raw) { return normalizeState(raw); }

// 驗證（不修改）：回 {valid, errors, state}
export function validateState(raw) {
  const errors = [];
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { return { valid: false, errors: ['JSON 解析失敗'], state: null }; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { valid: false, errors: ['根節點必須是物件'], state: null };
  if (obj.version !== STATE_VERSION) errors.push(`version 必須為 ${STATE_VERSION}`);
  if (!Array.isArray(obj.layers)) errors.push('layers 必須是陣列');
  else if (obj.layers.length > MAX_LAYERS) errors.push(`layers 不可超過 ${MAX_LAYERS}`);
  const state = normalizeState(obj);
  if (errors.length === 0 && !state) errors.push('來源或 shape 無效');
  return { valid: errors.length === 0 && !!state, errors, state };
}

export function serializeState(state) { return JSON.stringify(state); }

// ---- layer ops（純函式） -------------------------------------------------
export function addLayer(state, layer) {
  const layers = (state && Array.isArray(state.layers) ? state.layers : []).slice();
  if (!layer || layers.length >= MAX_LAYERS) return state;
  layers.push(layer);
  return { ...state, layers, selected: layers.length - 1 };
}

export function removeLayer(state, index) {
  const layers = (state && Array.isArray(state.layers) ? state.layers : []).slice();
  if (index < 0 || index >= layers.length) return state;
  layers.splice(index, 1);
  return { ...state, layers, selected: clampSelectedIndex(index, layers.length) };
}

// direction 'up' = 上移一層（畫在更上面，較後繪製）；'down' = 下移一層
export function reorderLayer(state, index, direction) {
  const layers = (state && Array.isArray(state.layers) ? state.layers : []).slice();
  const i = typeof index === 'number' ? index : -1;
  if (i < 0 || i >= layers.length) return state;
  const j = direction === 'up' ? i + 1 : i - 1;
  if (j < 0 || j >= layers.length) return state;
  const [item] = layers.splice(i, 1);
  layers.splice(j, 0, item);
  return { ...state, layers, selected: j };
}

// 重設該件位置（transform 回預設分類位置；crop 不動）
export function resetLayerTransform(state, index) {
  const layers = (state && Array.isArray(state.layers) ? state.layers : []).slice();
  if (index < 0 || index >= layers.length) return state;
  const l = layers[index];
  layers[index] = { ...l, transform: defaultTransform(l.item && l.item.category) };
  return { ...state, layers };
}
