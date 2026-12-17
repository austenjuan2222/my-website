import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, speedColor, summarize, fmtDataTime, compass, mapDistanceKm, nearestRoadPoint } from '../lab/freeway/app.js';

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

test('road hit uses the nearest line, including its actual pick coordinates', () => {
  const near = { path: [[2, 0], [2, 0], [10, 0]] };
  const far = { path: [[0, 8], [10, 8]] };
  const project = ([x, y]) => ({ x: x * 2, y: y * 2 });
  assert.deepEqual(nearestRoadPoint({ x: 9, y: 3 }, [far, near], project), { section: near, point: [4.5, 0] });
  assert.deepEqual(nearestRoadPoint({ x: -4, y: 0 }, [near], project), { section: near, point: [2, 0] });
  assert.equal(nearestRoadPoint({ x: 9, y: 3 }, [], project), null);
});

test('weather refresh uses current center and ignores older responses', async () => {
  const originals = Object.fromEntries(['document', 'window', 'maplibregl', 'matchMedia', 'innerWidth', 'navigator', 'fetch', 'setInterval', 'clearInterval', 'CustomEvent'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const timers = [], pending = [], elements = new Map();
  let map;
  class FakeMap {
    constructor() { map = this; this.center = { lng: 121, lat: 25 }; this.handlers = {}; }
    addControl() {} once(_, fn) { fn(); } getCenter() { return this.center; }
    on(name, fn) { this.handlers[name] = fn; } getSource() { return null; }
    addSource() {} addLayer() {} isStyleLoaded() { return false; }
  }
  const set = (key, value) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
    set('document', { getElementById(id) { if (!elements.has(id)) elements.set(id, { textContent: '', addEventListener() {}, classList: { toggle() {} }, append() {} }); return elements.get(id); }, createElement() { return { append() {}, addEventListener() {} }; }, querySelector() { return null; } });
    set('window', { dispatchEvent() {} }); set('maplibregl', { Map: FakeMap, NavigationControl: class {} });
    set('matchMedia', () => ({ matches: false })); set('innerWidth', 800); set('navigator', {});
    set('CustomEvent', class {}); set('setInterval', (fn, ms) => { const timer = { fn, ms, cleared: false }; timers.push(timer); return timer; }); set('clearInterval', timer => { if (timer) timer.cleared = true; });
    set('fetch', async url => {
      if (url.includes('forecast?')) return new Promise(resolve => pending.push({ url, resolve }));
      if (url.includes('air-quality?')) return { ok: true, json: async () => ({ current: {} }) };
      return { ok: true, json: async () => url.includes('sections') ? { sections: [] } : {} };
    });
    const app = createApp({});
    await app.ready;
    const timer = timers.find(t => t.ms === 600000);
    assert.ok(timer);
    assert.equal(pending.length, 1);
    map.center = { lng: 122, lat: 24 };
    timer.fn();
    assert.match(pending[1].url, /latitude=24\.000&longitude=122\.000/);
    pending[1].resolve({ ok: true, json: async () => ({ current: { precipitation: 2, temperature_2m: 18.4, weather_code: 61 } }) });
    await new Promise(resolve => setTimeout(resolve, 0));
    pending[0].resolve({ ok: true, json: async () => ({ current: { precipitation: 1 } }) });
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(app.weather.precip, 2);
    assert.equal(elements.get('wx-summary').textContent, '下雨 18°C');
    app.stop();
    assert.equal(timer.cleared, true);
  } finally {
    for (const [key, descriptor] of Object.entries(originals)) descriptor ? Object.defineProperty(globalThis, key, descriptor) : delete globalThis[key];
  }
});

test('liveUrl：每 30 秒換一次參數，避免快取卡住舊資料', async () => {
  const { liveUrl } = await import('../lab/freeway/app.js');
  assert.equal(liveUrl('https://x.workers.dev/', 0), 'https://x.workers.dev/live?t=0');
  assert.equal(liveUrl('https://x.workers.dev', 29999), 'https://x.workers.dev/live?t=0');
  assert.notEqual(liveUrl('https://x.workers.dev', 0), liveUrl('https://x.workers.dev', 60000));
});
