import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

import {
  CATALOG, SLOT_IDS, SLOTS, PRESETS, LAYERS, CANVAS, findItem, findColor,
  basicLook, cloneLook, wearItem, setColor, takeOff, layerStack, lookKey, sanitizeLook, migrateV1,
  randomLook, countCombos, countStyles, countColors, entryName,
  encodeLook, decodeLook, lookFromHash, pushHistory, popHistory, UNDO_LIMIT,
} from '../lab/fitting-wardrobe.js';
import { tintPixels } from '../lab/fitting-tint.js';

const DIR = new URL('../lab/img/fitting/layers/', import.meta.url);
const base = PRESETS[5].look; // 靛藍牛仔外套 × 白 Tee × 深灰西裝褲
const stackOf = look => Object.fromEntries(layerStack(look).map(l => [l.slot, JSON.stringify(l)]));

function lcg(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// ---- 1. 圖層檔與 manifest ------------------------------------------------
test('manifest, fitting-layers.js and files agree; total layer size < 3 MB', () => {
  const man = JSON.parse(readFileSync(new URL('manifest.json', DIR), 'utf8'));
  assert.deepEqual(man.canvas, CANVAS);
  let total = 0;
  for (const e of man.items) {
    assert.ok(existsSync(new URL(e.file, DIR)), `missing ${e.file}`);
    total += statSync(new URL(e.file, DIR)).size;
    assert.equal(LAYERS[e.id]?.file, e.file, `${e.id} file`);
    if (e.mask) { assert.ok(existsSync(new URL(e.mask, DIR)), `missing ${e.mask}`); assert.equal(LAYERS[e.id].mask, e.mask); total += statSync(new URL(e.mask, DIR)).size; }
    if (e.tint) assert.equal(LAYERS[e.id].lref, e.lref, `${e.id} lref`);
  }
  assert.equal(man.items.length, Object.keys(LAYERS).length);
  assert.ok(total < 3 * 1024 * 1024, `layers ${total} bytes`);
  assert.ok(LAYERS.base, 'base layer');
});

test('every catalog item points at a real layer; tintable items have lref and a non-tint first color', () => {
  for (const slot of SLOT_IDS) {
    for (const item of CATALOG[slot]) {
      assert.ok(LAYERS[item.layer], `${slot}/${item.id} layer ${item.layer}`);
      if (item.tint) { assert.ok(LAYERS[item.layer].lref > 0, `${item.id} lref`); assert.ok(item.colors.length >= 4, `${item.id} colors`); }
      else assert.equal(item.colors.length, 1, `${item.id} single color`);
      if (slot === 'outer') assert.ok(LAYERS[item.layer].mask, `${item.id} silhouette mask`);
    }
  }
});

test('catalog size and unique ids', () => {
  assert.ok(countStyles() >= 20, `${countStyles()} styles`);
  assert.ok(countColors() >= 40, `${countColors()} colors`);
  for (const slot of SLOT_IDS) {
    const ids = CATALOG[slot].map(i => i.id);
    assert.equal(new Set(ids).size, ids.length, `${slot} duplicate style`);
    for (const item of CATALOG[slot]) {
      const c = item.colors.map(x => x.id);
      assert.equal(new Set(c).size, c.length, `${item.id} duplicate color`);
    }
  }
  assert.equal(typeof countCombos(), 'bigint');
  assert.ok(countCombos() > 5_000n);
});

// ---- 2. 獨立疊層：換一個部位，其餘圖層一模一樣 --------------------------
test('isolation: swapping or recoloring one slot leaves every other layer identical', () => {
  for (const slot of SLOT_IDS) {
    const cur = base.slots[slot]?.item;
    const other = CATALOG[slot].find(i => i.id !== cur);
    const snap = JSON.stringify(base), b = stackOf(base);
    const after = wearItem(base, slot, other.id);
    assert.equal(JSON.stringify(base), snap, `${slot}: 原 look 被修改`);
    const a = stackOf(after);
    assert.notEqual(a[slot], b[slot], `${slot} 應有變化`);
    for (const k of Object.keys({ ...a, ...b })) {
      // 內層唯一允許跟著外套變的是遮罩，所以只比較沒被換的部位
      if (k !== slot && !(slot === 'outer' && k === 'inner')) assert.equal(a[k], b[k], `${slot} 換了之後 ${k} 變了`);
    }
  }
});

test('changing outer never changes the inner layer image or tint', () => {
  const inner = look => { const l = layerStack(look).find(x => x.slot === 'inner'); return [l.layer, l.tint && l.tint.hex]; };
  for (const o of CATALOG.outer) assert.deepEqual(inner(wearItem(base, 'outer', o.id)), inner(base));
  assert.deepEqual(inner(takeOff(base, 'outer')), inner(base));
  // 內層換色，外套那層不變
  const after = setColor(wearItem(base, 'inner', 'tee', 'white'), 'inner', 'wine');
  assert.equal(stackOf(after).outer, stackOf(base).outer);
});

test('inner layer is masked only while an outer is worn', () => {
  const m = look => layerStack(look).find(l => l.slot === 'inner').mask;
  assert.ok(m(base));
  assert.equal(m(takeOff(base, 'outer')), null);
});

test('layers draw bottoms first, then head, inner, outer, bag, cap', () => {
  const full = wearItem(wearItem(wearItem(base, 'cap', 'cap'), 'bag', 'cross'), 'outer', 'blazer');
  assert.deepEqual(layerStack(full).map(l => l.slot), ['bottoms', 'base', 'inner', 'outer', 'bag', 'cap']);
});

test('tinting: first color is the photo, others carry a tint', () => {
  const tee = findItem('inner', 'tee');
  const white = wearItem(basicLook(), 'inner', 'tee', tee.colors[0].id);
  assert.equal(layerStack(white).find(l => l.slot === 'inner').tint, null);
  const wine = setColor(white, 'inner', 'wine');
  const t = layerStack(wine).find(l => l.slot === 'inner').tint;
  assert.equal(t.hex, findColor(tee, 'wine').hex); assert.ok(t.lref > 0);
});

test('tintPixels keeps alpha, keeps shading order, and ignores saturated pixels', () => {
  const px = new Uint8ClampedArray([240, 240, 240, 255, 120, 120, 120, 255, 200, 40, 40, 255, 240, 240, 240, 0]);
  tintPixels(px, '#1f2d4d', 0.95);
  assert.ok(px[0] > px[4], 'highlight stays lighter than shadow');
  assert.ok(px[2] > px[0], 'blue tint');
  assert.deepEqual([...px.slice(8, 12)], [200, 40, 40, 255], 'saturated pixel untouched');
  assert.equal(px[15], 0);
  assert.deepEqual([...px.slice(12, 15)], [240, 240, 240], 'transparent pixel untouched');
});

// ---- 3. 必穿 / 脫下 -------------------------------------------------------
test('inner and bottoms are required; outer, cap and bag can come off', () => {
  assert.deepEqual(SLOTS.filter(s => s.required).map(s => s.id), ['inner', 'bottoms']);
  for (const s of ['inner', 'bottoms']) assert.deepEqual(takeOff(base, s), base);
  for (const s of ['outer', 'cap', 'bag']) assert.equal(takeOff(wearItem(base, s, CATALOG[s][0].id), s).slots[s], null);
});

test('wearItem keeps the color id when the new style has it, else uses the first color', () => {
  const wine = setColor(basicLook(), 'inner', 'wine');
  assert.equal(wearItem(wine, 'inner', 'sweat').slots.inner.color, 'wine');
  assert.equal(wearItem(wine, 'inner', 'ringer').slots.inner.color, 'std');
  assert.equal(wearItem(base, 'inner', 'nope'), base);
});

// ---- 4. 驗證與遷移 --------------------------------------------------------
test('sanitizeLook rejects non-objects and fills required slots', () => {
  for (const x of [null, undefined, 3, 'x', []]) assert.equal(sanitizeLook(x), null);
  assert.deepEqual(sanitizeLook({}), basicLook());
  const l = sanitizeLook({ slots: { inner: { item: 'zzz', color: 'white' }, shoes: { item: 'sneaker', color: 'white' }, outer: { item: 'denim', color: 'bad' }, cap: { item: 'cap', color: 'bad' }, tuck: true } });
  assert.deepEqual(l.slots.inner, basicLook().slots.inner);
  assert.equal(l.slots.outer.color, 'std', '單色款顏色寫錯退回原色');
  assert.equal(l.slots.cap.item, 'cap');
  assert.equal(Object.hasOwn(l.slots, 'shoes'), false);
  const tee = sanitizeLook({ slots: { inner: { item: 'tee', color: 'bad' } } });
  assert.deepEqual(tee.slots.inner, basicLook().slots.inner, '多色款顏色寫錯退回基本款');
});

test('sanitizeLook ignores __proto__ keys', () => {
  sanitizeLook(JSON.parse('{"slots":{"__proto__":{"item":"tee","color":"white"},"inner":{"item":"tee","color":"white"}}}'));
  assert.equal({}.item, undefined);
});

test('migrateV1 maps demo ids, drops bogus ids and dedupes', () => {
  const l = migrateV1(['demo-0', 'demo-5', 'demo-0', 'demo-99', 7, null]);
  assert.equal(l.length, 2);
  assert.deepEqual(l[1], base);
  assert.deepEqual(migrateV1('x'), []);
});

test('14 presets: valid, distinct, each maps to a real photo layer set', () => {
  assert.equal(PRESETS.length, 14);
  assert.equal(new Set(PRESETS.map(p => lookKey(p.look))).size, 14);
  for (const p of PRESETS) { assert.deepEqual(sanitizeLook(p.look), p.look, p.name); assert.ok(layerStack(p.look).length >= 3); }
});

test('lookKey is stable and distinguishes colors', () => {
  assert.equal(lookKey(base), lookKey(cloneLook(base)));
  assert.notEqual(lookKey(base), lookKey(setColor(base, 'bottoms', 'navy')));
});

test('randomLook (200 seeded runs): valid, required slots filled', () => {
  const rng = lcg(7);
  for (let i = 0; i < 200; i++) {
    const l = randomLook(rng);
    assert.deepEqual(sanitizeLook(l), l);
    assert.ok(l.slots.inner && l.slots.bottoms);
    assert.ok(entryName('inner', l.slots.inner));
  }
});

// ---- 5. 分享連結 / 復原 ---------------------------------------------------
test('encodeLook/decodeLook round-trips presets and random looks', () => {
  const rng = lcg(11);
  for (const l of [...PRESETS.map(p => p.look), ...Array.from({ length: 100 }, () => randomLook(rng))]) {
    assert.deepEqual(decodeLook(encodeLook(l)), l);
    assert.deepEqual(lookFromHash('#look=' + encodeLook(l)), l);
  }
});

test('decodeLook: bad input never throws; old links with removed items are dropped', () => {
  for (const x of ['', ',,,', 'a-b', 'inner-tee', 'x'.repeat(700), 'shoes-sneaker-white', 'inner-zzz-white', undefined, 5]) assert.equal(decodeLook(x), null);
  const l = decodeLook('inner-tee-white,shoes-sneaker-white,outer-denim-std');
  assert.equal(l.slots.outer.item, 'denim');
  assert.equal(lookFromHash('#nothing'), null);
});

test('history: push de-dupes, caps at UNDO_LIMIT, pop returns newest', () => {
  assert.deepEqual(pushHistory([], base, cloneLook(base)), []);
  let past = [];
  let cur = base;
  for (let i = 0; i < UNDO_LIMIT + 10; i++) { const next = setColor(cur, 'bottoms', i % 2 ? 'navy' : 'black'); past = pushHistory(past, cur, next); cur = next; }
  assert.equal(past.length, UNDO_LIMIT);
  const h = popHistory(past);
  assert.equal(h.past.length, UNDO_LIMIT - 1);
  assert.equal(popHistory([]), null);
});
