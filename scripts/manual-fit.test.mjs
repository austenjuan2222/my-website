import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WIDTH, HEIGHT, MAX_LAYERS, STORAGE_KEY, STATE_VERSION, CATEGORIES, DEFAULT_CATEGORY,
  CROP_KEYS, MIN_CROP_REMAINING, MAX_CROP, MIN_SCALE, MAX_SCALE, MIN_OPACITY, MAX_OPACITY,
  MIN_ROTATION, MAX_ROTATION, X_MIN, X_MAX, Y_MIN, Y_MAX,
  toFiniteNumber, clampNumber,
  normalizeCategory, isGarmentCategory,
  validGarment, isOwnGarment, canonicalizeSource, isSafeGarmentImage,
  defaultTransform, normalizeTransform, normalizeRotation,
  normalizeCrop, cropRemaining, cropPixels, cropSliderMax, setCrop,
  layerBounds, hitTestLayer, translateTransform, setTransformField, resetTransform,
  modelSprite, createLayer, normalizeState, validateState, serializeState,
  addLayer, removeLayer, reorderLayer, resetLayerTransform, clampSelectedIndex,
} from '../lab/manual-fit-core.js';

// ---- 合法來源 fixture ----------------------------------------------------
const WEAR_IMG = 'https://images.wear2.jp/abc/xyz.jpg';
const WEAR_SRC = 'https://wear.jp/item/12345/';
function wearItem(overrides = {}) {
  return { kind: 'item', id: 'wear-1', title: '白色 Tee', category: 'tops', image: WEAR_IMG, source: WEAR_SRC, ...overrides };
}
const OWN_IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
function ownItem(overrides = {}) {
  return { kind: 'own', id: 'own-abc', title: '我的衣服', category: 'tops', image: OWN_IMG, ...overrides };
}

// ---- 常數 / 固定 API -----------------------------------------------------
test('fixed API constants', () => {
  assert.equal(WIDTH, 600);
  assert.equal(HEIGHT, 900);
  assert.equal(MAX_LAYERS, 8);
  assert.equal(STORAGE_KEY, 'mj-manual-fit');
  assert.equal(STATE_VERSION, 1);
  assert.deepEqual([...CATEGORIES], ['tops', 'bottoms', 'shoes', 'outerwear', 'accessories']);
  assert.deepEqual([...CROP_KEYS], ['top', 'bottom', 'left', 'right']);
  assert.equal(MIN_CROP_REMAINING, 10);
  assert.equal(MAX_CROP, 90);
  assert.ok(MIN_SCALE > 0 && MAX_SCALE > MIN_SCALE);
  assert.equal(MIN_OPACITY, 0);
  assert.equal(MAX_OPACITY, 1);
  assert.equal(MIN_ROTATION, -180);
  assert.equal(MAX_ROTATION, 180);
});

// ---- 來源驗證：惡意 URL --------------------------------------------------
test('validGarment accepts kind=item validWear', () => {
  assert.equal(validGarment(wearItem()), true);
});

test('validGarment accepts kind=own isOwn safeImage(true) dataURL', () => {
  assert.equal(validGarment(ownItem()), true);
  assert.equal(isOwnGarment(ownItem()), true);
  // dataURL 也能 png/jpeg/webp
  assert.equal(validGarment(ownItem({ image: 'data:image/jpeg;base64,AAAA' })), true);
  assert.equal(validGarment(ownItem({ image: 'data:image/webp;base64,AAAA' })), true);
});

test('validGarment rejects kind=look whole-body photos', () => {
  assert.equal(validGarment(wearItem({ kind: 'look' })), false);
  assert.equal(validGarment({ kind: 'look', id: 'l', title: 't', category: 'tops', image: WEAR_IMG, source: WEAR_SRC }), false);
});

test('validGarment rejects demo / unknown kinds and non-objects', () => {
  assert.equal(validGarment(wearItem({ kind: 'demo' })), false);
  assert.equal(validGarment(wearItem({ kind: 'own' })), false); // own 但形狀不符
  assert.equal(validGarment(null), false);
  assert.equal(validGarment(undefined), false);
  assert.equal(validGarment('https://images.wear2.jp/x.jpg'), false);
  assert.equal(validGarment({}), false);
  assert.equal(validGarment(wearItem({ id: 'wear-1' })), true);
});

test('malicious image URLs rejected', () => {
  const evil = [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'http://images.wear2.jp/x.jpg',          // 非 https
    'https://evil.com/x.jpg',                 // host 不在 allowlist
    'https://images.wear2.jp.evil.com/x.jpg', // 偽造子網域
    'https://images.wear2.jp@evil.com/x.jpg', // userinfo
    'https://user:pass@images.wear2.jp/x.jpg',// 帶密碼
    '//images.wear2.jp/x.jpg',                // protocol-relative
    'data:image/png;base64,AAAA',             // kind=item 不接受 dataURL
    'file:///etc/passwd',
    '\\images.wear2.jp\\x.jpg',
    'not a url',
    '',
  ];
  for (const image of evil) {
    assert.equal(validGarment(wearItem({ image })), false, `image=${image}`);
    assert.equal(isSafeGarmentImage('item', image), false, `isSafeGarmentImage item ${image}`);
  }
});

test('malicious own dataURLs rejected', () => {
  const evil = [
    'data:image/svg+xml;base64,AAAA',          // svg 不允許
    'data:image/gif;base64,AAAA',              // gif 不允許
    'data:text/html;base64,AAAA',
    'javascript:alert(1)',
    'https://evil.com/x.png',                  // own 必須 dataURL
    'data:image/png;base64,AAAA;javascript:',  // 非法 base64 字元
    'data:image/png;base64,',                  // 空
    'data:image/png,notbase64',
    '',
  ];
  for (const image of evil) {
    assert.equal(validGarment(ownItem({ image })), false, `own image=${image}`);
    assert.equal(isSafeGarmentImage('own', image), false, `isSafeGarmentImage own ${image}`);
  }
});

test('malicious WEAR source page rejected', () => {
  const evil = [
    'https://evil.com/item/1/',
    'https://wear.jp.evil.com/item/1/',
    'https://wear.jp@evil.com/item/1/',
    'https://user:pass@wear.jp/item/1/',
    'http://wear.jp/item/1/',
    'https://wear.jp/item/1/extra',
    'https://wear.jp/evil/',
    'javascript:alert(1)',
    '',
  ];
  for (const source of evil) assert.equal(validGarment(wearItem({ source })), false, `source=${source}`);
});

test('own-photo requirements: id prefix / title / category', () => {
  assert.equal(validGarment(ownItem({ id: 'nope' })), false);
  assert.equal(validGarment(ownItem({ id: 'own-' })), true); // 空後綴仍是 own- 前綴 + dataURL
  assert.equal(validGarment(ownItem({ title: 'x'.repeat(61) })), false);
  assert.equal(validGarment(ownItem({ category: 'looks' })), false);
  assert.equal(validGarment(ownItem({ category: 'nope' })), false);
});

test('category must be one of 5 garment categories for a valid source', () => {
  assert.equal(validGarment(wearItem({ category: 'looks' })), false);
  assert.equal(validGarment(wearItem({ category: 'nope' })), false);
  for (const category of CATEGORIES) assert.equal(validGarment(wearItem({ category })), true, category);
});

// ---- normalization：NaN / 超限 -------------------------------------------
test('toFiniteNumber rejects NaN/Infinity/non-numeric', () => {
  assert.equal(toFiniteNumber(NaN, 7), 7);
  assert.equal(toFiniteNumber(Infinity, 7), 7);
  assert.equal(toFiniteNumber(-Infinity, 7), 7);
  assert.equal(toFiniteNumber('NaN', 7), 7);
  assert.equal(toFiniteNumber('abc', 7), 7);
  assert.equal(toFiniteNumber('', 7), 7);
  assert.equal(toFiniteNumber(null, 7), 7);
  assert.equal(toFiniteNumber(undefined, 7), 7);
  assert.equal(toFiniteNumber({}, 7), 7);
  assert.equal(toFiniteNumber([], 7), 7);
  assert.equal(toFiniteNumber(true, 7), 7);
  assert.equal(toFiniteNumber(3, 7), 3);
  assert.equal(toFiniteNumber('3', 7), 3);
});

test('clampNumber clamps to range and falls back on non-finite', () => {
  assert.equal(clampNumber(5, 0, 1, 0), 1);
  assert.equal(clampNumber(-5, 0, 1, 0), 0);
  assert.equal(clampNumber(NaN, 0, 1, 0.5), 0.5);
  assert.equal(clampNumber(Infinity, 0, 1, 0.5), 0.5);
});

test('normalizeTransform returns exactly x/y/scale/rotation/opacity and clamps', () => {
  const keys = ['x', 'y', 'scale', 'rotation', 'opacity'];
  const t = normalizeTransform({ x: 10, y: 20, scale: 1, rotation: 5, opacity: 0.5 });
  assert.deepEqual(Object.keys(t).sort(), [...keys].sort());
  // NaN / Infinity / 非數字 → 安全 fallback（不是 NaN）
  const n = normalizeTransform({ x: NaN, y: Infinity, scale: NaN, rotation: NaN, opacity: NaN }, { x: 300, y: 450, scale: 0.5, rotation: 0, opacity: 1 });
  assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.scale) && Number.isFinite(n.rotation) && Number.isFinite(n.opacity));
  assert.equal(n.x, 300); assert.equal(n.y, 450); assert.equal(n.scale, 0.5); assert.equal(n.rotation, 0); assert.equal(n.opacity, 1);
  // 超限 clamp
  const c = normalizeTransform({ x: 1e9, y: -1e9, scale: 999, rotation: 9999, opacity: 5 });
  assert.equal(c.x, X_MAX); assert.equal(c.y, Y_MIN); assert.equal(c.scale, MAX_SCALE); assert.equal(c.rotation, MAX_ROTATION); assert.equal(c.opacity, MAX_OPACITY);
  const c2 = normalizeTransform({ scale: -3, rotation: -9999, opacity: -1 });
  assert.equal(c2.scale, MIN_SCALE); assert.equal(c2.rotation, MIN_ROTATION); assert.equal(c2.opacity, MIN_OPACITY);
  // x/y 超限
  assert.equal(normalizeTransform({ x: 1e9 }).x, X_MAX);
  assert.equal(normalizeTransform({ x: -1e9 }).x, X_MIN);
  assert.equal(normalizeTransform({ y: 1e9 }).y, Y_MAX);
  assert.equal(normalizeTransform({ y: -1e9 }).y, Y_MIN);
  // scale 0 → MIN_SCALE
  assert.equal(normalizeTransform({ scale: 0 }).scale, MIN_SCALE);
  // 壞輸入整體
  assert.deepEqual(normalizeTransform(null, { x: 1, y: 2, scale: 1, rotation: 0, opacity: 1 }), { x: 1, y: 2, scale: 1, rotation: 0, opacity: 1 });
  assert.equal(normalizeTransform('nope').x, WIDTH / 2);
});

test('normalizeRotation clamps to [-180,180]', () => {
  assert.equal(normalizeRotation(0), 0);
  assert.equal(normalizeRotation(360), MAX_ROTATION);
  assert.equal(normalizeRotation(-360), MIN_ROTATION);
  assert.equal(normalizeRotation(NaN), 0);
});

// ---- crop clamp：四邊百分比，每軸剩餘至少 10% ----------------------------
test('normalizeCrop returns top/bottom/left/right, clamped, remaining >= 10%', () => {
  assert.deepEqual(Object.keys(normalizeCrop({})).sort(), ['bottom', 'left', 'right', 'top']);
  assert.deepEqual(normalizeCrop({}), { top: 0, bottom: 0, left: 0, right: 0 });
  // NaN / 負 / 超界
  assert.deepEqual(normalizeCrop({ top: NaN, bottom: -5, left: Infinity, right: 'x' }), { top: 0, bottom: 0, left: 0, right: 0 });
  const big = normalizeCrop({ top: 1000, bottom: 1000, left: 1000, right: 1000 });
  assert.ok(big.top + big.bottom <= 100 - MIN_CROP_REMAINING + 1e-9, `top+bottom=${big.top + big.bottom}`);
  assert.ok(big.left + big.right <= 100 - MIN_CROP_REMAINING + 1e-9, `left+right=${big.left + big.right}`);
  assert.ok(100 - big.left - big.right >= MIN_CROP_REMAINING - 1e-9);
  assert.ok(100 - big.top - big.bottom >= MIN_CROP_REMAINING - 1e-9);
});

test('crop remaining at least 10% on each axis for any input', () => {
  const samples = [
    { top: 95, bottom: 95, left: 95, right: 95 },
    { top: 90, bottom: 90, left: 90, right: 90 },
    { top: 50, bottom: 50, left: 50, right: 50 },
    { top: 80, bottom: 0, left: 80, right: 0 },
    { top: 0, bottom: 0, left: 0, right: 0 },
    { top: NaN, bottom: Infinity, left: -1, right: 1e9 },
  ];
  for (const s of samples) {
    const c = normalizeCrop(s);
    const rem = cropRemaining(c);
    assert.ok(rem.w >= MIN_CROP_REMAINING - 1e-9, `w ${rem.w} for ${JSON.stringify(s)}`);
    assert.ok(rem.h >= MIN_CROP_REMAINING - 1e-9, `h ${rem.h} for ${JSON.stringify(s)}`);
    assert.ok(c.top + c.bottom <= 100 - MIN_CROP_REMAINING + 1e-9);
    assert.ok(c.left + c.right <= 100 - MIN_CROP_REMAINING + 1e-9);
    // 每個邊 [0,90]
    for (const k of CROP_KEYS) { assert.ok(c[k] >= 0 && c[k] <= MAX_CROP, `${k}=${c[k]}`); }
  }
});

test('setCrop keeps remaining >=10 on the adjusted axis; cropSliderMax matches', () => {
  let c = { top: 0, bottom: 0, left: 0, right: 0 };
  c = setCrop(c, 'left', 95); // 要求超限
  assert.ok(c.left + c.right <= 100 - MIN_CROP_REMAINING + 1e-9);
  assert.ok(c.left <= cropSliderMax({ top: 0, bottom: 0, left: 0, right: 0 }, 'left') + 1e-9);
  // cropSliderMax('left') = 90 - right
  assert.equal(cropSliderMax({ top: 0, bottom: 0, left: 0, right: 20 }, 'left'), 70);
  assert.equal(cropSliderMax({ top: 0, bottom: 20, left: 0, right: 0 }, 'top'), 70);
  // 設定 left 不影響 top/bottom 軸
  const v = setCrop({ top: 10, bottom: 10, left: 0, right: 0 }, 'left', 30);
  assert.equal(v.top, 10); assert.equal(v.bottom, 10); assert.equal(v.left, 30);
});

test('cropPixels maps percentage crop to source pixels', () => {
  const r = cropPixels({ top: 10, bottom: 10, left: 25, right: 25 }, 200, 400);
  assert.deepEqual(r, { sx: 50, sy: 40, sw: 100, sh: 320 });
  // 裁切後剩餘 ≥10% → sw/sh ≥ 10% 原圖
  const r2 = cropPixels({ top: 90, bottom: 90, left: 90, right: 90 }, 200, 400);
  assert.ok(r2.sw >= 20 - 1e-9 && r2.sh >= 40 - 1e-9, JSON.stringify(r2));
  // 壞輸入
  const r3 = cropPixels({ top: NaN }, NaN, NaN);
  assert.ok(Number.isFinite(r3.sx) && Number.isFinite(r3.sw));
});

// ---- 分類初始位置 --------------------------------------------------------
test('defaultTransform(category) gives per-region placement on 600x900', () => {
  const keys = ['x', 'y', 'scale', 'rotation', 'opacity'];
  for (const category of CATEGORIES) {
    const t = defaultTransform(category);
    assert.deepEqual(Object.keys(t).sort(), [...keys].sort(), category);
    assert.ok(t.x >= X_MIN && t.x <= X_MAX, `${category} x=${t.x}`);
    assert.ok(t.y >= Y_MIN && t.y <= Y_MAX, `${category} y=${t.y}`);
    assert.ok(t.scale >= MIN_SCALE && t.scale <= MAX_SCALE);
    assert.ok(Number.isFinite(t.rotation));
    assert.ok(t.opacity >= 0 && t.opacity <= 1);
  }
  // 分類對應區域：上衣/外套在上半身，下身在下半身，鞋子最下，配件在頭部附近
  const tops = defaultTransform('tops');
  const outer = defaultTransform('outerwear');
  const bottoms = defaultTransform('bottoms');
  const shoes = defaultTransform('shoes');
  const acc = defaultTransform('accessories');
  assert.ok(tops.y < bottoms.y, `tops ${tops.y} < bottoms ${bottoms.y}`);
  assert.ok(outer.y <= bottoms.y);
  assert.ok(shoes.y >= bottoms.y, `shoes ${shoes.y} >= bottoms ${bottoms.y}`);
  assert.ok(acc.y <= tops.y, `accessories ${acc.y} <= tops ${tops.y}`);
  // 中心錨點在畫布內
  for (const t of [tops, outer, bottoms, shoes, acc]) { assert.equal(t.x, WIDTH / 2); assert.ok(t.y > 0 && t.y < HEIGHT); }
});

test('unknown category -> accessories placement; normalizeCategory', () => {
  assert.equal(normalizeCategory('nope'), DEFAULT_CATEGORY);
  assert.equal(normalizeCategory('looks'), DEFAULT_CATEGORY);
  assert.equal(normalizeCategory(undefined), DEFAULT_CATEGORY);
  assert.equal(normalizeCategory('tops'), 'tops');
  assert.equal(isGarmentCategory('shoes'), true);
  assert.equal(isGarmentCategory('looks'), false);
  assert.deepEqual(defaultTransform('nope'), defaultTransform(DEFAULT_CATEGORY));
  assert.deepEqual(defaultTransform(undefined), defaultTransform(DEFAULT_CATEGORY));
});

test('resetTransform restores default placement for category', () => {
  assert.deepEqual(resetTransform('shoes'), defaultTransform('shoes'));
});

// ---- model sprite --------------------------------------------------------
test('modelSprite implements 513%/111.76% + m=.37 + y=100% crop', () => {
  const imgW = 524, imgH = 1360;
  const s = modelSprite(imgW, imgH);
  const sw = imgW / 5.13, sh = imgH / 1.1176;
  assert.ok(Math.abs(s.sw - sw) < 1e-9);
  assert.ok(Math.abs(s.sh - sh) < 1e-9);
  assert.ok(Math.abs(s.sx - (imgW - sw) * 0.0037) < 1e-9);
  assert.ok(Math.abs(s.sy - (imgH - sh)) < 1e-9);
  // 壞輸入安全
  assert.deepEqual(modelSprite(0, 0), { sx: 0, sy: 0, sw: 0, sh: 0 });
  assert.deepEqual(modelSprite(NaN, 5), { sx: 0, sy: 0, sw: 0, sh: 0 });
});

// ---- transforms / hit testing -------------------------------------------
test('layerBounds applies scale + crop + anchor; hitTestLayer inverse-rotates', () => {
  const layer = { transform: { x: 100, y: 100, scale: 1, rotation: 0, opacity: 1 }, crop: { top: 0, bottom: 0, left: 0, right: 0 } };
  const b = layerBounds(layer, 50, 50);
  assert.deepEqual({ left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.w, h: b.h }, { left: 75, top: 75, right: 125, bottom: 125, w: 50, h: 50 });
  assert.equal(hitTestLayer(layer, 100, 100, 50, 50), true);
  assert.equal(hitTestLayer(layer, 100, 130, 50, 50), false);
  // 裁切縮小 hit box
  const cropped = { transform: { x: 100, y: 100, scale: 1, rotation: 0, opacity: 1 }, crop: { top: 50, bottom: 50, left: 50, right: 50 } };
  const cb = layerBounds(cropped, 100, 100);
  assert.ok(cb.w < b.w + 1000 && cb.w <= 100 * 0.1 + 1e-9, `cropped w=${cb.w}`);
  // 旋轉：旋轉後原本外面的點可能命中
  const rot = { transform: { x: 0, y: 0, scale: 1, rotation: 90, opacity: 1 }, crop: { top: 0, bottom: 0, left: 0, right: 0 } };
  assert.equal(hitTestLayer(rot, 0, 10, 40, 10), true);  // 長方形沿 x，旋轉90後沿 y
  assert.equal(hitTestLayer(rot, 10, 0, 40, 10), false);
});

test('translateTransform moves within canvas bounds; setTransformField clamps', () => {
  const t = { x: 100, y: 100, scale: 1, rotation: 0, opacity: 1 };
  assert.deepEqual(translateTransform(t, 5, -3), { x: 105, y: 97, scale: 1, rotation: 0, opacity: 1 });
  assert.equal(translateTransform(t, NaN, NaN).x, 100);
  assert.equal(setTransformField(t, 'scale', 999).scale, MAX_SCALE);
  assert.equal(setTransformField(t, 'opacity', -1).opacity, MIN_OPACITY);
  assert.equal(setTransformField(t, 'rotation', 9999).rotation, MAX_ROTATION);
  assert.equal(setTransformField(t, 'x', 1e9).x, X_MAX);
  assert.deepEqual(setTransformField(t, 'nope', 5), t);
});

// ---- createLayer ---------------------------------------------------------
test('createLayer returns {item,transform,crop} or null', () => {
  const l = createLayer(wearItem());
  assert.ok(l);
  assert.equal(l.item.kind, 'item');
  assert.deepEqual(l.crop, { top: 0, bottom: 0, left: 0, right: 0 });
  assert.deepEqual(l.transform, defaultTransform('tops'));
  // canonical item 不夾帶任意額外欄位 / 不可信內容
  assert.equal(l.item.image, WEAR_IMG);
  assert.equal(l.item.source, WEAR_SRC);
  assert.equal(createLayer(wearItem({ kind: 'look' })), null);
  assert.equal(createLayer(wearItem({ image: 'https://evil.com/x.jpg' })), null);
  assert.equal(createLayer(null), null);
  assert.equal(createLayer('https://evil.com/x.jpg'), null);
  // own
  const o = createLayer(ownItem({ category: 'shoes' }));
  assert.equal(o.item.kind, 'own');
  assert.deepEqual(o.transform, defaultTransform('shoes'));
});

// ---- state 還原 ----------------------------------------------------------
function sampleState() {
  return {
    version: 1,
    layers: [
      { id: 'a', item: wearItem({ category: 'tops' }), transform: { x: 123, y: 234, scale: 0.7, rotation: 15, opacity: 0.8 }, crop: { top: 5, bottom: 6, left: 7, right: 8 } },
      { id: 'b', item: ownItem({ category: 'shoes' }), transform: { x: 300, y: 820, scale: 0.3, rotation: 0, opacity: 1 }, crop: { top: 0, bottom: 0, left: 0, right: 0 } },
    ],
    selected: 1,
  };
}

test('normalizeState restores version/layers(item,transform,crop)/selected', () => {
  const s = normalizeState(sampleState());
  assert.ok(s);
  assert.equal(s.version, 1);
  assert.equal(s.layers.length, 2);
  assert.deepEqual(Object.keys(s.layers[0]).sort(), ['crop', 'item', 'transform']);
  assert.equal(s.layers[0].item.kind, 'item');
  assert.deepEqual(s.layers[0].transform, { x: 123, y: 234, scale: 0.7, rotation: 15, opacity: 0.8 });
  assert.deepEqual(s.layers[0].crop, { top: 5, bottom: 6, left: 7, right: 8 });
  assert.equal(s.layers[1].item.kind, 'own');
  assert.equal(s.selected, 1);
  // 每層仍是有效來源
  assert.ok(s.layers.every(l => validGarment(l.item)));
});

test('normalizeState round-trips through JSON string and serializeState', () => {
  const original = normalizeState(sampleState());
  const json = serializeState(original);
  const restored = normalizeState(json);
  assert.deepEqual(restored, original);
  const restored2 = normalizeState(JSON.parse(json));
  assert.deepEqual(restored2, original);
  // 匯出的 JSON 與輸入 state 相同 shape
  assert.equal(JSON.parse(json).version, 1);
  assert.ok(Array.isArray(JSON.parse(json).layers));
});

test('normalizeState restores selected index safely', () => {
  assert.equal(normalizeState({ ...sampleState(), selected: 0 }).selected, 0);
  assert.equal(normalizeState({ ...sampleState(), selected: 1 }).selected, 1);
  assert.equal(normalizeState({ ...sampleState(), selected: 99 }).selected, 1); // clamp to length-1
  assert.equal(normalizeState({ ...sampleState(), selected: -5 }).selected, 0);
  assert.equal(normalizeState({ ...sampleState(), selected: NaN }).selected, 0);
  assert.equal(normalizeState({ ...sampleState(), selected: 'x' }).selected, 0);
  // 空 layers
  assert.equal(normalizeState({ version: 1, layers: [], selected: 3 }).selected, -1);
});

test('normalizeState normalizes per-layer transform NaN and crop overflow', () => {
  const s = normalizeState({
    version: 1,
    layers: [{ item: wearItem(), transform: { x: NaN, y: Infinity, scale: 999, rotation: NaN, opacity: 5 }, crop: { top: 99, bottom: 99, left: 99, right: 99 } }],
    selected: 0,
  });
  assert.ok(s);
  const l = s.layers[0];
  assert.ok(Number.isFinite(l.transform.x) && Number.isFinite(l.transform.y));
  assert.equal(l.transform.scale, MAX_SCALE);
  assert.equal(l.transform.opacity, MAX_OPACITY);
  assert.ok(l.crop.top + l.crop.bottom <= 100 - MIN_CROP_REMAINING + 1e-9);
  assert.ok(l.crop.left + l.crop.right <= 100 - MIN_CROP_REMAINING + 1e-9);
});

// ---- 壞資料安全 + 超限 → null -------------------------------------------
test('normalizeState rejects invalid shape safely', () => {
  assert.equal(normalizeState(null), null);
  assert.equal(normalizeState(undefined), null);
  assert.equal(normalizeState(''), null);
  assert.equal(normalizeState('not json'), null);
  assert.equal(normalizeState('{bad'), null);
  assert.equal(normalizeState(123), null);
  assert.equal(normalizeState([]), null);
  assert.equal(normalizeState({}), null);
  assert.equal(normalizeState({ version: 1 }), null); // layers 缺
  assert.equal(normalizeState({ version: 1, layers: {} }), null); // layers 非陣列
  assert.equal(normalizeState({ version: 1, layers: null }), null);
});

test('normalizeState requires version===1', () => {
  assert.equal(normalizeState({ ...sampleState(), version: 0 }), null);
  assert.equal(normalizeState({ ...sampleState(), version: 2 }), null);
  assert.equal(normalizeState({ ...sampleState(), version: '1' }), null);
  assert.equal(normalizeState({ ...sampleState(), version: undefined }), null);
  const { version, ...noVersion } = sampleState();
  assert.equal(normalizeState(noVersion), null);
});

test('cutout survives save/import and rejects unsafe or oversized replacements', () => {
  const state=sampleState();state.layers[0].cutout=OWN_IMG;
  const restored=normalizeState(JSON.stringify(state));
  assert.equal(restored.layers[0].cutout,OWN_IMG);
  assert.deepEqual(restored.layers[0].item,normalizeState(sampleState()).layers[0].item);
  for(const cutout of ['https://evil.example/image.png','data:image/svg+xml;base64,AAAA',null,42,'data:image/png;base64,'+'A'.repeat(2_000_000)]){
    state.layers[0].cutout=cutout;assert.equal(normalizeState(state),null);
  }
  delete state.layers[0].cutout;assert.ok(normalizeState(state));
});

test('source photo galleries survive save/import and reject unsafe alternatives',()=>{
  const item=wearItem({images:['https://c.imgz.jp/1/item_b_1_500.jpg']});
  const state={version:1,layers:[createLayer(item)],selected:0};
  assert.deepEqual(normalizeState(JSON.stringify(state)).layers[0].item.images,item.images);
  for(const images of [['https://evil.example/a.jpg'],['https://u:p@c.imgz.jp/a.jpg'],Array(25).fill(WEAR_IMG),'not an array'])assert.equal(createLayer(wearItem({images})),null);
});

test('normalizeState rejects over8 layers', () => {
  const one = { id: 'x', item: wearItem(), transform: defaultTransform('tops'), crop: { top: 0, bottom: 0, left: 0, right: 0 } };
  const ok = normalizeState({ version: 1, layers: Array.from({ length: MAX_LAYERS }, (_, i) => ({ ...one, id: `l${i}` })), selected: 0 });
  assert.ok(ok); assert.equal(ok.layers.length, MAX_LAYERS);
  const over = normalizeState({ version: 1, layers: Array.from({ length: MAX_LAYERS + 1 }, (_, i) => ({ ...one, id: `l${i}` })), selected: 0 });
  assert.equal(over, null); // over8 → null
  const wayOver = normalizeState({ version: 1, layers: Array.from({ length: 100 }, (_, i) => ({ ...one, id: `l${i}` })), selected: 0 });
  assert.equal(wayOver, null);
});

test('normalizeState rejects unsafe item in any layer', () => {
  const good = { id: 'a', item: wearItem(), transform: defaultTransform('tops'), crop: { top: 0, bottom: 0, left: 0, right: 0 } };
  const badItem = (item) => ({ id: 'b', item, transform: defaultTransform('tops'), crop: { top: 0, bottom: 0, left: 0, right: 0 } });
  assert.equal(normalizeState({ version: 1, layers: [good, badItem(wearItem({ kind: 'look' }))], selected: 0 }), null);
  assert.equal(normalizeState({ version: 1, layers: [good, badItem(wearItem({ image: 'https://evil.com/x.jpg' }))], selected: 0 }), null);
  assert.equal(normalizeState({ version: 1, layers: [good, badItem(wearItem({ image: 'javascript:alert(1)' }))], selected: 0 }), null);
  assert.equal(normalizeState({ version: 1, layers: [good, badItem(ownItem({ image: 'https://evil.com/x.png' }))], selected: 0 }), null);
  assert.equal(normalizeState({ version: 1, layers: [good, badItem(null)], selected: 0 }), null);
  assert.equal(normalizeState({ version: 1, layers: [good, null], selected: 0 }), null);
  assert.equal(normalizeState({ version: 1, layers: [good, 'x'], selected: 0 }), null);
});

test('validateState reports errors without mutating', () => {
  const v = validateState(JSON.stringify(sampleState()));
  assert.equal(v.valid, true); assert.deepEqual(v.errors, []); assert.ok(v.state);
  const bad = validateState('{nope');
  assert.equal(bad.valid, false); assert.ok(bad.errors.length >= 1); assert.equal(bad.state, null);
  const over = validateState({ version: 1, layers: Array.from({ length: 9 }, (_, i) => ({ id: `l${i}`, item: wearItem(), transform: {}, crop: {} })), selected: 0 });
  assert.equal(over.valid, false);
});

// ---- layer ops -----------------------------------------------------------
test('addLayer / removeLayer / reorderLayer / resetLayerTransform (pure, max 8)', () => {
  let s = { version: 1, layers: [], selected: -1 };
  const l1 = createLayer(wearItem({ category: 'tops' }));
  const l2 = createLayer(wearItem({ category: 'bottoms' }));
  s = addLayer(s, l1); assert.equal(s.layers.length, 1); assert.equal(s.selected, 0);
  s = addLayer(s, l2); assert.equal(s.layers.length, 2); assert.equal(s.selected, 1);
  // 上移/下移層級
  const up = reorderLayer(s, 1, 'up'); // 已最上 → 不變
  assert.equal(up.layers.length, 2);
  const down = reorderLayer(s, 1, 'down');
  assert.equal(down.layers[0].item.category, 'bottoms'); assert.equal(down.layers[1].item.category, 'tops'); assert.equal(down.selected, 0);
  // reset transform
  const moved = { ...s, layers: s.layers.map((l, i) => i === 0 ? { ...l, transform: { x: 1, y: 1, scale: 9, rotation: 9, opacity: 0 } } : l) };
  const reset = resetLayerTransform(moved, 0);
  assert.deepEqual(reset.layers[0].transform, defaultTransform('tops'));
  // remove
  const removed = removeLayer(s, 0);
  assert.equal(removed.layers.length, 1); assert.equal(removed.layers[0].item.category, 'bottoms');
  // max 8
  let full = { version: 1, layers: [], selected: -1 };
  for (let i = 0; i < 20; i++) full = addLayer(full, createLayer(wearItem({ id: `w${i}` })));
  assert.equal(full.layers.length, MAX_LAYERS);
});

test('clampSelectedIndex', () => {
  assert.equal(clampSelectedIndex(0, 0), -1);
  assert.equal(clampSelectedIndex(0, 3), 0);
  assert.equal(clampSelectedIndex(2, 3), 2);
  assert.equal(clampSelectedIndex(5, 3), 2);
  assert.equal(clampSelectedIndex(-1, 3), 0);
  assert.equal(clampSelectedIndex(1.9, 3), 1);
  assert.equal(clampSelectedIndex(NaN, 3), 0);
});
