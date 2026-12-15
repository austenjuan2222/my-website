import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CATALOG, SLOT_IDS, PRESETS, findItem,
  emptyLook, wearItem, setColor, takeOff,
  renderLayers, layerOrder, lookKey, sanitizeLook, migrateV1,
  randomLook, countCombos, countStyles, thumbnail,
  encodeLook, decodeLook, lookFromHash, pushHistory, popHistory, UNDO_LIMIT, withToggle,
} from '../lab/fitting-wardrobe.js';

// ---- 共用 helper ---------------------------------------------------------
const base = PRESETS[5].look; // 靛藍牛仔外套 × 白 Tee × 卡其褲 × 運動鞋
const otherId = (slot, currentId) => CATALOG[slot].find(i => i.id !== currentId).id;
const markups = look => Object.fromEntries(renderLayers(look).map(l => [l.id, l.markup]));

// 換 slot 後：原 look 不可被修改；該層有變；其餘每層 markup 完全相同
function checkIsolation(before, slot, change, label) {
  const snapshot = JSON.stringify(before);
  const after = change(before);
  assert.equal(JSON.stringify(before), snapshot, `${label}: 原 look 被修改`);
  const b = markups(before), a = markups(after);
  assert.notEqual(a[slot], b[slot], `${label}: ${slot} 層應有變化`);
  for (const id of Object.keys(b)) {
    if (id !== slot) assert.equal(a[id], b[id], `${label}: 非 ${slot} 層 ${id} 變了`);
  }
}

// 固定種子的 LCG（0 到 1 之間的偽隨機數）
function lcg(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// ---- 1. 目錄數量與格式 ----------------------------------------------------
test('catalog has enough styles per slot', () => {
  const min = { inner: 8, mid: 6, outer: 9, bottoms: 8, shoes: 5 };
  for (const [slot, n] of Object.entries(min)) {
    assert.ok(CATALOG[slot].length >= n, `${slot}: ${CATALOG[slot].length} < ${n}`);
  }
  const acc = ['neck', 'bag', 'wrist', 'eyes', 'head', 'belt'];
  assert.ok(acc.reduce((n, s) => n + CATALOG[s].length, 0) >= 15, 'accessories < 15');
});

test('every style has at least 4 colors', () => {
  for (const slot of SLOT_IDS) {
    for (const item of CATALOG[slot]) {
      assert.ok(item.colors.length >= 4, `${slot}/${item.id}: ${item.colors.length} colors`);
    }
  }
});

test('style ids are unique within a slot and color ids within a style', () => {
  for (const slot of SLOT_IDS) {
    const ids = CATALOG[slot].map(i => i.id);
    assert.equal(new Set(ids).size, ids.length, `${slot} duplicate style id`);
    for (const item of CATALOG[slot]) {
      const cids = item.colors.map(c => c.id);
      assert.equal(new Set(cids).size, cids.length, `${slot}/${item.id} duplicate color id`);
    }
  }
});

// ---- 2. 每個款式×顏色×tuck×open 都能畫 -----------------------------------
test('every slot x style x color draws a clean fragment in all tuck/open combos', () => {
  for (const slot of SLOT_IDS) for (const item of CATALOG[slot]) for (const color of item.colors)
    for (const tuck of [false, true]) for (const open of [false, true]) {
      const out = item.draw(color, { tuck, open });
      const where = `${slot}/${item.id}/${color.id} tuck=${tuck} open=${open}`;
      assert.equal(typeof out, 'string', where);
      assert.ok(out.trim().length > 0, `empty: ${where}`);
      assert.ok(!out.includes('undefined') && !out.includes('NaN'), `bad markup: ${where}`);
    }
});

// ---- 3. 獨立性 ------------------------------------------------------------
test('isolation: outer swap, recolor and takeOff leave other layers unchanged', () => {
  const cur = base.slots.outer;
  const color = findItem('outer', cur.item).colors.find(c => c.id !== cur.color).id;
  checkIsolation(base, 'outer', l => wearItem(l, 'outer', otherId('outer', cur.item)), 'swap outer');
  checkIsolation(base, 'outer', l => setColor(l, 'outer', color), 'recolor outer');
  checkIsolation(base, 'outer', l => takeOff(l, 'outer'), 'takeOff outer');
});

test('isolation: inner, mid and bottoms swaps leave other layers unchanged', () => {
  const withMid = wearItem(base, 'mid', CATALOG.mid[0].id);
  checkIsolation(base, 'inner', l => wearItem(l, 'inner', otherId('inner', base.slots.inner.item)), 'swap inner');
  checkIsolation(withMid, 'mid', l => wearItem(l, 'mid', otherId('mid', CATALOG.mid[0].id)), 'swap mid');
  checkIsolation(base, 'bottoms', l => wearItem(l, 'bottoms', otherId('bottoms', base.slots.bottoms.item)), 'swap bottoms');
});

// ---- 4. 疊層順序 ----------------------------------------------------------
test('layerOrder: bottoms before inner when untucked', () => {
  const o = layerOrder({ ...emptyLook(), tuck: false });
  assert.ok(o.indexOf('bottoms') < o.indexOf('inner'));
});

test('layerOrder: bottoms after inner and mid when tucked', () => {
  const o = layerOrder({ ...emptyLook(), tuck: true });
  assert.ok(o.indexOf('bottoms') > o.indexOf('inner'));
  assert.ok(o.indexOf('bottoms') > o.indexOf('mid'));
});

test('layerOrder: outer is always after inner, mid and bottoms', () => {
  for (const tuck of [false, true]) {
    const o = layerOrder({ ...emptyLook(), tuck });
    for (const id of ['inner', 'mid', 'bottoms']) assert.ok(o.indexOf('outer') > o.indexOf(id), `tuck=${tuck} ${id}`);
  }
});

// ---- 5. sanitizeLook ------------------------------------------------------
test('sanitizeLook returns null for non-object input', () => {
  for (const raw of [null, undefined, [], [{}], 'look', 5]) assert.equal(sanitizeLook(raw), null, JSON.stringify(raw));
});

test('sanitizeLook drops unknown slot, unknown item, unknown color and non-string values', () => {
  const bad = {
    slots: {
      nope: { item: 'tee', color: 'white' },        // 未知 slot
      inner: { item: 'nope', color: 'white' },      // 未知款式
      mid: { item: CATALOG.mid[0].id, color: 'nope' }, // 未知顏色
      bottoms: { item: 5, color: 'white' },         // 非字串款式
      shoes: { item: 'sneaker', color: 5 },         // 非字串顏色
      bag: 'bag-string',                            // 非物件
    },
  };
  const out = sanitizeLook(bad);
  assert.ok(out);
  assert.equal(Object.hasOwn(out.slots, 'nope'), false);
  for (const slot of SLOT_IDS) assert.equal(out.slots[slot], null, slot);
});

test('sanitizeLook keeps valid entries', () => {
  const out = sanitizeLook({ slots: { inner: { item: 'tee', color: 'white' } } });
  assert.deepEqual(out.slots.inner, { item: 'tee', color: 'white' });
});

test('sanitizeLook: tuck only true when === true, open only false when === false', () => {
  assert.equal(sanitizeLook({ tuck: 'true' }).tuck, false);
  assert.equal(sanitizeLook({ tuck: 1 }).tuck, false);
  assert.equal(sanitizeLook({ tuck: true }).tuck, true);
  assert.equal(sanitizeLook({ open: 0 }).open, true);
  assert.equal(sanitizeLook({ open: 'false' }).open, true);
  assert.equal(sanitizeLook({}).open, true);
  assert.equal(sanitizeLook({ open: false }).open, false);
});

test('sanitizeLook ignores __proto__ keys and does not pollute Object.prototype', () => {
  const raw = JSON.parse('{"__proto__":{"polluted":"yes"},"slots":{"__proto__":{"item":"tee","color":"white"}},"tuck":true}');
  const out = sanitizeLook(raw);
  assert.ok(out);
  assert.equal(Object.hasOwn(Object.prototype, 'polluted'), false);
  assert.equal({}.polluted, undefined);
  assert.equal(out.tuck, true);
});

// ---- 6. migrateV1 ---------------------------------------------------------
test('migrateV1 maps old demo ids, drops bogus ids and dedupes', () => {
  const out = migrateV1(['demo-0', 'demo-5', 'demo-5', 'bogus', 3, null]);
  assert.equal(out.length, 2);
  assert.equal(lookKey(out[0]), lookKey(PRESETS[0].look));
  assert.equal(lookKey(out[1]), lookKey(PRESETS[5].look));
});

test('migrateV1 returns [] for non-array input', () => {
  for (const raw of ['demo-0', null, undefined, {}, 5]) assert.deepEqual(migrateV1(raw), [], JSON.stringify(raw));
});

// ---- 7. randomLook --------------------------------------------------------
test('randomLook (fixed seed, 200 runs): upper layer present, valid, key stable, adjacent upper colors differ', () => {
  const rng = lcg(20261215);
  for (let i = 0; i < 200; i++) {
    const look = randomLook(rng);
    const upper = ['inner', 'mid', 'outer'].filter(s => look.slots[s]);
    assert.ok(upper.length >= 1, `#${i} no upper layer`);
    const clean = sanitizeLook(look);
    assert.ok(clean, `#${i} sanitizeLook returned null`);
    assert.equal(lookKey(clean), lookKey(look), `#${i} lookKey changed`);
    for (let j = 1; j < upper.length; j++) {
      assert.notEqual(look.slots[upper[j - 1]].color, look.slots[upper[j]].color, `#${i} ${upper.join('>')} same color`);
    }
  }
});

// ---- 8. lookKey -----------------------------------------------------------
test('lookKey ignores tuck when there is no top or no bottoms', () => {
  const noBottoms = wearItem(emptyLook(), 'inner', 'tee', 'white');
  assert.equal(lookKey({ ...noBottoms, tuck: true }), lookKey(noBottoms));
  const noTop = wearItem(emptyLook(), 'bottoms', 'jeans', 'indigo');
  assert.equal(lookKey({ ...noTop, tuck: true }), lookKey(noTop));
  // 反例：上衣與下身都有時 tuck 必須影響 key
  assert.notEqual(lookKey({ ...base, tuck: true }), lookKey({ ...base, tuck: false }));
});

test('lookKey ignores open when no outer is worn, but not when outer is worn', () => {
  const noOuter = PRESETS[0].look;
  assert.equal(lookKey({ ...noOuter, open: false }), lookKey(noOuter));
  assert.notEqual(lookKey({ ...base, open: false }), lookKey({ ...base, open: true }));
});

// ---- 9. 計數 --------------------------------------------------------------
test('countCombos returns a BigInt above 1e12', () => {
  const n = countCombos();
  assert.equal(typeof n, 'bigint');
  assert.ok(n > 10n ** 12n, String(n));
});

test('countStyles equals the sum of per-slot style counts', () => {
  assert.equal(countStyles(), SLOT_IDS.reduce((n, s) => n + CATALOG[s].length, 0));
});

// ---- 10. 縮圖 -------------------------------------------------------------
test('thumbnail returns an aria-hidden svg for the first style of every slot', () => {
  for (const slot of SLOT_IDS) {
    const item = CATALOG[slot][0];
    const out = thumbnail(slot, item.id, item.colors[0].id);
    assert.equal(typeof out, 'string', slot);
    assert.ok(out.startsWith('<svg'), `${slot}: ${out.slice(0, 20)}`);
    assert.ok(out.includes('aria-hidden'), slot);
  }
});

test('tuck without bottoms draws the untucked top', () => {
  const tee = wearItem(emptyLook(), 'inner', 'tee', 'white');
  const inner = l => renderLayers(l).find(x => x.id === 'inner').markup;
  assert.equal(inner({ ...tee, tuck: true }), inner({ ...tee, tuck: false }));
  const withPants = wearItem(tee, 'bottoms', 'chino', 'beige');
  assert.notEqual(inner({ ...withPants, tuck: true }), inner({ ...withPants, tuck: false }));
});

// ---- 11. 分享連結 ---------------------------------------------------------
test('encodeLook/decodeLook round-trips every preset and random looks', () => {
  const rng = lcg(7);
  const looks = [...PRESETS.map(p => p.look), ...Array.from({ length: 60 }, () => randomLook(rng))];
  for (const l of looks) {
    const text = encodeLook(l);
    assert.match(text, /^[a-z0-9.,-]+$/);
    assert.equal(JSON.stringify(decodeLook(text)), JSON.stringify(sanitizeLook(l)));
  }
  const closed = withToggle(withToggle(base, 'open', false), 'tuck', true);
  assert.equal(encodeLook(closed), 'bottoms-chino-beige,inner-tee-white,outer-denim-indigo,shoes-sneaker-white.black,tuck,shut');
  assert.deepEqual(decodeLook(encodeLook(closed)).tuck, true);
  assert.equal(decodeLook(encodeLook(closed)).open, false);
});

test('decodeLook rejects or sanitizes bad input without throwing', () => {
  for (const bad of [null, undefined, 5, {}, '', ',', 'x', 'tuck', 'shut,tuck', 'inner-nope-white', 'inner-tee-nope', '__proto__-a-b', 'a'.repeat(5000)]) {
    assert.equal(decodeLook(bad), null, String(bad).slice(0, 20));
  }
  const l = decodeLook('inner-tee-white,inner-hoodie-gray,bogus-a-b,outer-denim-nope,x-y');
  assert.equal(l.slots.inner.item, 'tee');
  assert.equal(l.slots.outer, null);
  assert.equal(l.tuck, false);
  assert.equal(l.open, true);
});

test('lookFromHash reads #look= and ignores broken hashes', () => {
  assert.equal(lookFromHash('#look=inner-tee-white').slots.inner.item, 'tee');
  assert.equal(lookFromHash('#a=1&look=inner-tee-white,shut').open, false);
  for (const h of ['', '#', '#saved', '#look=', '#look=zzz', undefined, null]) assert.equal(lookFromHash(h), null);
});

// ---- 12. 復原 -------------------------------------------------------------
test('history keeps at least 20 steps, undoes in order, skips no-ops', () => {
  assert.ok(UNDO_LIMIT >= 20);
  let past = [], cur = emptyLook();
  const ids = CATALOG.inner.map(i => i.id);
  const states = [cur];
  for (let i = 0; i < 25; i++) {
    const next = wearItem(cur, 'inner', ids[i % ids.length], undefined);
    const nextColored = i % 2 ? setColor(next, 'inner', next.slots.inner.color) : next;
    const before = past.length;
    past = pushHistory(past, cur, nextColored);
    if (JSON.stringify(cur) === JSON.stringify(nextColored)) assert.equal(past.length, before);
    cur = nextColored; states.push(cur);
  }
  const snap = JSON.stringify(past);
  const first = popHistory(past);
  assert.equal(JSON.stringify(past), snap, 'popHistory 不可修改原陣列');
  assert.equal(JSON.stringify(first.look), JSON.stringify(past.at(-1)));
  assert.ok(past.length >= 20);
  assert.equal(popHistory([]), null);
});

test('history is capped at the limit and drops the oldest', () => {
  let past = [], cur = emptyLook();
  const colors = CATALOG.inner[0].colors;
  for (let i = 0; i < 80; i++) {
    const next = i % 2 ? takeOff(cur, 'inner') : wearItem(cur, 'inner', CATALOG.inner[0].id, colors[i % colors.length].id);
    past = pushHistory(past, cur, next); cur = next;
  }
  assert.equal(past.length, UNDO_LIMIT);
});
