// 格鬥遊戲速度不得隨螢幕更新率改變：直接執行 game.html 內的程式，用假時鐘推進
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const html = readFileSync(new URL('../game.html', import.meta.url), 'utf8');
const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('function gameLoop'));

function boot(random = () => 0.5) {
  const elements = new Map(), winEvents = {}, positions = [];
  let queue = [], id = 0, clock = 1000;
  const ctx = new Proxy({}, {
    get: (t, k) => k === 'translate' ? (x, y) => positions.push({ x: x - 30, y: y - 55 }) : t[k] ?? (() => {}),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      events: {}, style: {}, innerText: '', value: '', width: 1280, height: 720,
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener(type, fn) { (this.events[type] ??= []).push(fn); },
      getContext: () => ctx, setAttribute() {}, focus() {},
    });
    return elements.get(key);
  };
  const listen = (type, fn) => { (winEvents[type] ??= []).push(fn); };
  const window = { addEventListener: listen };
  const document = { getElementById: element, querySelector: element, querySelectorAll: () => [], addEventListener() {}, hidden: false };
  vm.runInNewContext(source, {
    window, document, console, setTimeout, clearTimeout, fetch: () => new Promise(() => {}),
    localStorage: { getItem: () => null, setItem() {} },
    Math: Object.create(Math, { random: { value: random } }),
    requestAnimationFrame: fn => { queue.push([++id, fn]); return id; },
    cancelAnimationFrame: x => { queue = queue.filter(([i]) => i !== x); },
  });
  window.onload?.();
  (winEvents.load ?? []).forEach(fn => fn());
  const game = {
    key: (type, code) => winEvents[type].forEach(fn => fn({ code, key: code, target: {}, preventDefault() {} })),
    fire: (key, type) => element(key).events[type].forEach(fn => fn({ preventDefault() {} })),
    wait: ms => { clock += ms; },
    frame(ms) {
      clock += ms;
      const batch = queue; queue = []; positions.length = 0;
      batch.forEach(([, fn]) => fn(clock));
      return { player: positions[0], ai: positions[1] };
    },
    over: () => element('overlay').style.display !== 'none',
  };
  game.fire('startBtn', 'click');
  return game;
}

const RATES = [30, 60, 90, 120, 144];
const STEP_PX = 6;

test('半秒內的移動距離與更新率無關', () => {
  for (const hz of RATES) {
    const g = boot(); let p;
    g.key('keydown', 'KeyD');
    for (let i = 0; i < hz / 2; i++) p = g.frame(1000 / hz);
    const moved = p.player.x - 300;
    assert.ok(Math.abs(moved - 180) <= STEP_PX * 2, `${hz}Hz 移動 ${moved}px，預期約 180px`);
  }
});

test('不操作時的落敗時間與更新率無關', () => {
  const seconds = hz => {
    let a = 7919;
    const g = boot(() => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; });
    let n = 0;
    while (!g.over() && n < hz * 120) { g.frame(1000 / hz); n++; }
    return n / hz;
  };
  const base = seconds(60);
  for (const hz of RATES) assert.ok(Math.abs(seconds(hz) - base) <= 0.1, `${hz}Hz ${seconds(hz)} 秒，60Hz ${base} 秒`);
});

test('卡頓五秒最多補 100 毫秒', () => {
  const g = boot(); g.key('keydown', 'KeyD');
  const before = g.frame(1000 / 60).player.x;
  const moved = g.frame(5000).player.x - before;
  assert.ok(moved > STEP_PX && moved <= STEP_PX * 7, `移動 ${moved}px`);
});

test('暫停期間的時間不會在恢復後補跑', () => {
  const g = boot(); g.key('keydown', 'KeyD');
  const before = g.frame(1000 / 60).player.x;
  g.key('keydown', 'Escape'); g.wait(5000); g.key('keydown', 'Escape');
  g.key('keydown', 'KeyD');
  const moved = g.frame(1000 / 60).player.x - before;
  assert.ok(moved <= STEP_PX * 2, `移動 ${moved}px`);
});

test('觸控點一下只跳一次', () => {
  for (const hz of RATES) {
    const g = boot();
    g.fire('btnJump', 'touchstart');
    let jumps = 0, grounded = true;
    for (let i = 0; i < hz * 2; i++) {
      const on = g.frame(1000 / hz).player.y >= 510;
      if (grounded && !on) jumps++;
      grounded = on;
    }
    assert.equal(jumps, 1, `${hz}Hz`);
  }
});
