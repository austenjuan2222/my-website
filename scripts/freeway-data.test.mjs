import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSections, parseLive, speedFor } from '../lab/freeway/data-core.js';

const fx = n => readFileSync(new URL(`./fixtures/freeway/${n}.xml`, import.meta.url), 'utf8');
const net = () => parseSections(fx('Section'), fx('SectionShape'));

test('parseSections: skips sections without shape, keeps others', () => {
  const { sections, updated } = net();
  assert.equal(updated, '2026-12-12T22:04:38');
  assert.deepEqual(sections.map(s => s.id), ['0001', '0002', '0004']);
  const s = sections[0];
  assert.equal(s.road, '國道1號');
  assert.equal(s.dir, 'S');
  assert.equal(s.len, 1.1);
  assert.equal(s.limit, 100);
  assert.equal(s.name, '國道1號(基隆端到基隆)');
});

test('parseSections: Douglas-Peucker simplifies but keeps endpoints', () => {
  const s = net().sections[0];
  assert.ok(s.path.length < 7, 'simplified');
  assert.ok(s.path.length >= 2);
  assert.deepEqual(s.path[0], [121.73528, 25.12235]);
  assert.deepEqual(s.path.at(-1), [121.734, 25.121]);
});

test('parseSections: eps=0 keeps every point; coords rounded to 5 decimals', () => {
  const s = parseSections(fx('Section'), fx('SectionShape'), { eps: 0 }).sections[0];
  assert.equal(s.path.length, 7);
  for (const [x, y] of s.path) assert.equal(x, Math.round(x * 1e5) / 1e5);
});

test('parseLive: drops TravelSpeed <= 0, keeps valid [speed, level]', () => {
  const l = parseLive(fx('LiveTraffic'));
  assert.equal(l.t, '2026-12-12T22:04:00+08:00');
  assert.deepEqual(l.s['0001'], [72, 2]);
  assert.deepEqual(l.s['0003'], [85, 1]);
  assert.ok(!('0002' in l.s));
  assert.ok(!('0004' in l.s));
});

test('speedFor: live value, else limit*0.9', () => {
  const { sections } = net();
  const live = parseLive(fx('LiveTraffic'));
  assert.equal(speedFor(sections[0], live), 72);
  assert.equal(speedFor(sections[1], live), 90);  // -99 omitted -> 100*0.9
  assert.equal(speedFor(sections[2], live), 81);  // missing -> 90*0.9
  assert.equal(speedFor(sections[2], null), 81);
});

test('parseLive/parseSections tolerate empty input', () => {
  assert.deepEqual(parseLive('').s, {});
  assert.deepEqual(parseSections('', '').sections, []);
});
