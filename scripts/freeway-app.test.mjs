import test from 'node:test';
import assert from 'node:assert/strict';
import { speedColor, summarize, fmtDataTime, compass, mapDistanceKm } from '../lab/freeway/app.js';

test('speedColor thresholds', () => {
  assert.equal(speedColor(80), '#5df0a8');
  assert.equal(speedColor(79.9), '#ffd36b');
  assert.equal(speedColor(40), '#ffd36b');
  assert.equal(speedColor(39), '#ff7a90');
});

test('summarize: avg, congested, top sorted; works empty and fallback to limit*0.9', () => {
  const secs = [
    { id: 'a', name: 'A', len: 1, limit: 100 },
    { id: 'b', name: 'B', len: 1, limit: 100 },
    { id: 'c', name: 'C', len: 2, limit: 100 },
  ];
  const live = { t: 'x', s: { a: [20, 5], b: [60, 2] } }; // c 缺值 → 90
  const r = summarize(secs, live);
  assert.equal(r.congested, 1);
  assert.equal(r.top[0].id, 'a');
  assert.equal(Math.round(r.avg), Math.round((20 + 60 + 180) / 4));
  assert.deepEqual(summarize([], null), { avg: 0, congested: 0, top: [] });
});

test('fmtDataTime / compass / distance', () => {
  assert.equal(fmtDataTime('2026-12-12T22:04:00+08:00'), '22:04');
  assert.equal(fmtDataTime(''), '--:--');
  assert.equal(compass(240), '西南');
  assert.equal(compass(359), '北');
  assert.ok(Math.abs(mapDistanceKm([121, 25], [121, 26]) - 111) < 1);
});
