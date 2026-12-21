import assert from 'node:assert/strict';
import { ROWS, KANA, accepts, pool, grade, pickNext, choices, mastery } from '../lab/kana-core.js';

assert.equal(ROWS.length, 15);
assert.equal(KANA.filter((k) => !k.voiced).length, 46, '清音 46 個');
assert.equal(KANA.filter((k) => k.voiced).length, 25, '濁音半濁音 25 個');
assert.equal(new Set(KANA.map((k) => k.id)).size, KANA.length);
const find = (h) => KANA.find((k) => k.h === h);
assert.deepEqual([find('し').r, find('し').k], ['shi', 'シ']);
assert.deepEqual([find('ん').r, find('を').k], ['n', 'ヲ']);
assert.equal(ROWS[1].label, 'か行');

assert.ok(accepts('shi', 'shi')); assert.ok(accepts('shi', ' SI ')); assert.ok(accepts('tsu', 'tu'));
assert.ok(accepts('n', 'nn')); assert.ok(accepts('ji', 'zi'));
assert.ok(!accepts('shi', 'chi')); assert.ok(!accepts('a', ''));

const p = pool(['a', 'k'], 'h');
assert.equal(p.length, 10);
assert.equal(p[0].ch, 'あ'); assert.equal(p[0].sid, 'h-a0');
assert.equal(pool(['a'], 'k')[0].ch, 'ア');
const mix = pool(['a'], 'mix');
assert.equal(mix.length, 10); assert.equal(new Set(mix.map((x) => x.sid)).size, 10);

let st = {};
st = grade(st, 'h-a0', true); st = grade(st, 'h-a0', true);
assert.deepEqual(st['h-a0'], { box: 2, seen: 2, miss: 0 });
st = grade(st, 'h-a0', false);
assert.deepEqual(st['h-a0'], { box: 0, seen: 3, miss: 1 });
for (let i = 0; i < 9; i++) st = grade(st, 'h-a1', true);
assert.equal(st['h-a1'].box, 4, '最高 4');

// 加權：不熟的題目出現次數多很多；不連續重複
let seq = 0; const rng = () => { seq = (seq * 9301 + 49297) % 233280; return seq / 233280; };
const two = pool(['a'], 'h').slice(0, 2);
const s2 = { 'h-a1': { box: 4 } };
let cnt = { 'h-a0': 0, 'h-a1': 0 };
for (let i = 0; i < 400; i++) cnt[pickNext(two, s2, null, rng).sid]++;
assert.ok(cnt['h-a0'] > cnt['h-a1'] * 5, JSON.stringify(cnt));
for (let i = 0; i < 50; i++) assert.notEqual(pickNext(two, {}, 'h-a0', rng).sid, 'h-a0');
assert.equal(pickNext(two.slice(0, 1), {}, 'h-a0', rng).sid, 'h-a0', '只有一題時照出');

for (let i = 0; i < 40; i++) {
  const item = KANA[i % KANA.length];
  const c = choices(item, rng);
  assert.equal(c.length, 4); assert.equal(new Set(c).size, 4); assert.ok(c.includes(item.r));
}

assert.equal(mastery([], {}), 0);
assert.equal(mastery(two, { 'h-a0': { box: 4 }, 'h-a1': { box: 2 } }), 0.75);

console.log('kana core ok');
