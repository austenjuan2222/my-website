import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lonLatToMerc, buildNetwork, idmAccel, allocateVehicles, stepCPU, clampDt, positionAt,
} from '../lab/freeway/sim-core.js';

// ~1.1 km straight southbound pieces near Keelung; B starts ~10 m after A ends.
const A = { id: '0001', road: '國道1號', dir: 'S', name: 'A', len: 1.1, limit: 100,
  path: [[121.7000, 25.1000], [121.7000, 25.0900]] };
const B = { id: '0002', road: '國道1號', dir: 'S', name: 'B', len: 1.1, limit: 100,
  path: [[121.7000, 25.0899], [121.7000, 25.0800]] };
const C = { id: '0003', road: '國道1號', dir: 'N', name: 'C', len: 1.1, limit: 100,
  path: [[121.7000, 25.0899], [121.7000, 25.0800]] };
const D = { id: '0004', road: '國道3號', dir: 'S', name: 'D', len: 1.1, limit: 100,
  path: [[121.7000, 25.0899], [121.7000, 25.0800]] };

test('lonLatToMerc matches Web Mercator 0..1', () => {
  const [x, y] = lonLatToMerc([0, 0]);
  assert.ok(Math.abs(x - 0.5) < 1e-12 && Math.abs(y - 0.5) < 1e-12);
  const [x2] = lonLatToMerc([180, 0]);
  assert.ok(Math.abs(x2 - 1) < 1e-12);
  const [, y3] = lonLatToMerc([0, 60]);
  assert.ok(y3 < 0.5);
});

test('buildNetwork joins adjacent same road+dir only', () => {
  const net = buildNetwork([A, B, C, D]);
  assert.equal(net.segs.length, 4);
  assert.deepEqual(net.segs[0].next, [1]);
  assert.deepEqual(net.segs[1].next, []);
  assert.deepEqual(net.segs[2].next, []);
  assert.ok(net.segs[0].lengthM > 1000 && net.segs[0].lengthM < 1200);
  assert.equal(net.segs[0].cum.length, 2);
  assert.equal(net.segs[0].cum[0], 0);
});

test('buildNetwork respects joinMeters', () => {
  const net = buildNetwork([A, B], { joinMeters: 5 });
  assert.deepEqual(net.segs[0].next, []);
});

test('idmAccel free flow positive, closing negative', () => {
  assert.ok(idmAccel(10, 10, 1e6, 27) > 0);
  assert.ok(idmAccel(25, 10, 10, 27) < 0);
  assert.ok(idmAccel(27, 27, 1e6, 27) < 0.01);
});

test('clampDt', () => {
  assert.equal(clampDt(5), 0.1);
  assert.equal(clampDt(0.02), 0.02);
});

test('positionAt endpoints and midpoint', () => {
  const net = buildNetwork([A]);
  const s = net.segs[0];
  const p0 = positionAt(s, 0), p1 = positionAt(s, s.lengthM), pm = positionAt(s, s.lengthM / 2);
  assert.deepEqual(p0, [s.merc[0], s.merc[1]]);
  assert.deepEqual(p1, [s.merc[2], s.merc[3]]);
  assert.ok(Math.abs(pm[1] - (p0[1] + p1[1]) / 2) < 1e-9);
  assert.deepEqual(positionAt(s, -5), p0);
  assert.deepEqual(positionAt(s, 1e9), p1);
});

test('allocateVehicles respects max and layout', () => {
  const net = buildNetwork([A, B]);
  const st = allocateVehicles(net, { max: 20, densityPerKm: 12 });
  assert.ok(st.n > 0);
  let live = 0;
  for (let i = 0; i < st.n; i++) if (st.active[i]) live++;
  assert.ok(live <= 20 && live > 0);
  assert.ok(st.seg instanceof Uint32Array && st.pos instanceof Float32Array);
  assert.ok(st.lane instanceof Uint8Array && st.v instanceof Float32Array);
});

test('stepCPU 10 s: no speeding, no overlap, vehicles move, cross segments', () => {
  const net = buildNetwork([A, B]);
  const st = allocateVehicles(net, { max: 400, densityPerKm: 120 });
  const v0 = new Float32Array(net.segs.length).fill(100 / 3.6);
  for (let t = 0; t < 100; t++) stepCPU(st, net, v0, 0.1);
  let moved = 0;
  for (let i = 0; i < st.n; i++) {
    if (!st.active[i]) continue;
    assert.ok(st.v[i] <= v0[st.seg[i]] * 1.05, 'speed');
    assert.ok(st.pos[i] >= 0 && st.pos[i] <= net.segs[st.seg[i]].lengthM + 1e-3);
    if (st.v[i] > 1) moved++;
  }
  assert.ok(moved > 0);
  assertNoOverlap(st, net);
});

test('stepCPU dense jam stays overlap-free with slow target and rain weather', () => {
  const net = buildNetwork([A, B]);
  const st = allocateVehicles(net, { max: 600, densityPerKm: 600 });
  const v0 = new Float32Array(net.segs.length).fill(8);
  for (let t = 0; t < 600; t++) stepCPU(st, net, v0, 0.1, { speedMul: 0.8, gapMul: 1.4 });
  assertNoOverlap(st, net);
});

test('stepCPU wraps to segment start when no downstream', () => {
  const net = buildNetwork([A]);
  const st = allocateVehicles(net, { max: 3, densityPerKm: 3 });
  const v0 = new Float32Array(1).fill(30);
  let wrapped = false, prev = Array.from(st.pos);
  for (let t = 0; t < 1500; t++) {
    stepCPU(st, net, v0, 0.1);
    for (let i = 0; i < st.n; i++) if (st.active[i] && st.pos[i] < prev[i] - 100) wrapped = true;
    prev = Array.from(st.pos);
  }
  assert.ok(wrapped);
});

function assertNoOverlap(st, net) {
  const by = new Map();
  for (let i = 0; i < st.n; i++) {
    if (!st.active[i]) continue;
    const k = st.seg[i] * 64 + st.lane[i];
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(st.pos[i]);
  }
  for (const arr of by.values()) {
    arr.sort((a, b) => a - b);
    for (let j = 1; j < arr.length; j++) assert.ok(arr[j] - arr[j - 1] >= 4.5 - 1e-3, `gap ${arr[j] - arr[j - 1]}`);
  }
}
