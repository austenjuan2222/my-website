import assert from 'node:assert/strict';
import { wrap, cardBounds, centerIndex, ease, randomCode, progressToPos } from '../lab/lab-core.js';
import { works } from '../lab/works.js';

// wrap 落在 [-span/2, span/2)
assert.equal(wrap(0, 10), 0);
assert.equal(wrap(6, 10), -4);
assert.equal(wrap(-6, 10), 4);
assert.equal(wrap(25, 10), -5);

// 卡片高度：中間最高、外側最矮
const H = 1000;
const mid = cardBounds(0, H, false), out = cardBounds(0.45, H, false);
assert.ok(Math.abs((mid.bottom - mid.top) / H - 0.442) < 0.01, `中心卡 ${(mid.bottom - mid.top) / H}`);
assert.ok(Math.abs((out.bottom - out.top) / H - 0.337) < 0.02, `外側卡 ${(out.bottom - out.top) / H}`);
assert.ok(out.top <= mid.top, '外側卡上緣微微上翹');
assert.equal(cardBounds(0, H, true).top, 260);

assert.equal(centerIndex([0.3, -0.05, 0.2]), 1);
assert.equal(centerIndex([]), -1);

let p = 0;
for (let i = 0; i < 200; i++) p = ease(p, 1, 1 / 60);
assert.ok(Math.abs(p - 1) < 1e-3);
assert.equal(ease(0.5, 0.5, 1 / 60), 0.5);

for (let i = 0; i < 100; i++) assert.match(randomCode(Math.random), /^[A-Z0-9]{2,3} [A-Z0-9]{3,4}$/);

assert.equal(progressToPos(0, 10), 0);
assert.equal(progressToPos(1, 10), 9);
assert.equal(progressToPos(-1, 10), 0);
assert.equal(progressToPos(2, 10), 9);

assert.equal(works.length, 10);
for (const w of works) {
  assert.match(w.code, /^[A-Z]{3,4} [A-Z]{3,4}$/, w.code);
  for (const k of ['title', 'desc', 'href', 'img']) assert.ok(w[k], `${w.code} 缺 ${k}`);
}
console.log('lab-core: all pass');
