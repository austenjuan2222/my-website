import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDevice, RATIOS, fitRect, computeLayout, cropToSource, createHistory, MAX_EDGE } from '../lab/shot-core.js';

test('classifyDevice：直式為手機、橫式為桌機', () => {
  assert.equal(classifyDevice(390, 844), 'phone');
  assert.equal(classifyDevice(1440, 900), 'desktop');
  assert.equal(classifyDevice(1000, 1000), 'desktop');
});

test('fitRect：等比置中', () => {
  assert.deepEqual(fitRect(200, 100, 100, 100), { x: 0, y: 25, w: 100, h: 50 });
});

test('RATIOS 含 og 1200×630', () => {
  assert.deepEqual(RATIOS.og, { w: 1200, h: 630 });
});

test('單張自動比例：畫布＝圖＋內距', () => {
  const L = computeLayout({ images: [{ w: 800, h: 500, kind: 'desktop' }], mode: 'single', ratio: 'auto', padding: 50, frame: 'none' });
  assert.equal(L.width, 900); assert.equal(L.height, 600);
  assert.deepEqual(L.slots[0], { x: 50, y: 50, w: 800, h: 500, kind: 'desktop', index: 0, chrome: 0 });
});

test('瀏覽器外框加上 bar 高度', () => {
  const L = computeLayout({ images: [{ w: 800, h: 500, kind: 'desktop' }], mode: 'single', ratio: 'auto', padding: 0, frame: 'browser' });
  assert.ok(L.slots[0].chrome > 0);
  assert.equal(L.height, 500 + L.slots[0].chrome);
});

test('固定比例 16:9：圖縮進內框', () => {
  const L = computeLayout({ images: [{ w: 1000, h: 1000, kind: 'desktop' }], mode: 'single', ratio: '16:9', padding: 0, frame: 'none' });
  assert.ok(Math.abs(L.width / L.height - 16 / 9) < 0.01);
  assert.ok(L.slots[0].w <= L.width && L.slots[0].h <= L.height);
});

test('超大圖限制在 MAX_EDGE', () => {
  const L = computeLayout({ images: [{ w: 1200, h: 20000, kind: 'phone' }], mode: 'single', ratio: 'auto', padding: 80, frame: 'none' });
  assert.ok(Math.max(L.width, L.height) <= MAX_EDGE);
});

test('雙機身：桌機與手機各一格、手機疊在右下', () => {
  const L = computeLayout({ images: [{ w: 1440, h: 900, kind: 'desktop' }, { w: 390, h: 844, kind: 'phone' }], mode: 'duo', ratio: 'auto', padding: 60, frame: 'none' });
  const d = L.slots.find(s => s.kind === 'desktop'), p = L.slots.find(s => s.kind === 'phone');
  assert.ok(d && p);
  assert.equal(p.index, 1);
  assert.ok(p.x > d.x + d.w / 2);
  assert.ok(p.y + p.h <= L.height);
});

test('雙機身只有手機圖：手機單獨置中', () => {
  const L = computeLayout({ images: [{ w: 390, h: 844, kind: 'phone' }], mode: 'duo', ratio: 'auto', padding: 60, frame: 'none' });
  assert.equal(L.slots.length, 1);
  assert.equal(L.slots[0].kind, 'phone');
  assert.equal(Math.round(L.slots[0].x + L.slots[0].w / 2), Math.round(L.width / 2));
});

test('說明文字列增加高度', () => {
  const a = computeLayout({ images: [{ w: 800, h: 500, kind: 'desktop' }], mode: 'single', ratio: 'auto', padding: 50, frame: 'none' });
  const b = computeLayout({ images: [{ w: 800, h: 500, kind: 'desktop' }], mode: 'single', ratio: 'auto', padding: 50, frame: 'none', caption: '修好了' });
  assert.ok(b.height > a.height);
  assert.ok(b.captionY > b.slots[0].y + b.slots[0].h);
});

test('cropToSource：畫布矩形換算回原圖', () => {
  const slot = { x: 100, y: 100, w: 400, h: 200, chrome: 0 };
  const src = { sx: 0, sy: 0, sw: 800, sh: 400 };
  assert.deepEqual(cropToSource({ x: 200, y: 150, w: 100, h: 50 }, slot, src), { sx: 200, sy: 100, sw: 200, sh: 100 });
  // 超出範圍會夾住；太小回傳 null
  assert.deepEqual(cropToSource({ x: 0, y: 0, w: 200, h: 200 }, slot, src), { sx: 0, sy: 0, sw: 200, sh: 200 });
  assert.equal(cropToSource({ x: 600, y: 600, w: 10, h: 10 }, slot, src), null);
});

test('createHistory：復原與重做', () => {
  const h = createHistory([]);
  h.push(['a']); h.push(['a', 'b']);
  assert.deepEqual(h.undo(), ['a']);
  assert.ok(h.canRedo());
  assert.deepEqual(h.redo(), ['a', 'b']);
  h.undo(); h.push(['a', 'c']);
  assert.equal(h.canRedo(), false);
  h.undo(); h.undo();
  assert.equal(h.canUndo(), false);
  assert.deepEqual(h.current(), []);
});

import { gridCols } from '../lab/shot-core.js';
const ph = (n) => Array.from({ length: n }, () => ({ w: 390, h: 844, kind: 'phone' }));
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('gridCols：自動欄數', () => {
  assert.equal(gridCols(1, 'auto'), 1); assert.equal(gridCols(3, 'auto'), 3);
  assert.equal(gridCols(4, 'auto'), 2); assert.equal(gridCols(6, 'auto'), 3);
  assert.equal(gridCols(10, 'auto'), 4); assert.equal(gridCols(2, 4), 2);
});

test('拼圖：3 張手機同一列、等高', () => {
  const L = computeLayout({ images: ph(3), mode: 'grid', cols: 'auto', padding: 40, frame: 'none' });
  assert.equal(L.mode, 'grid'); assert.equal(L.slots.length, 3);
  const ys = new Set(L.slots.map((s) => s.y)), hs = new Set(L.slots.map((s) => s.h));
  assert.equal(ys.size, 1); assert.equal(hs.size, 1);
  assert.deepEqual(L.slots.map((s) => s.index), [0, 1, 2]);
});

test('拼圖：4 張自動 2×2，在畫布內不重疊', () => {
  const imgs = [{ w: 1440, h: 900, kind: 'desktop' }, ...ph(2), { w: 800, h: 600, kind: 'desktop' }];
  const L = computeLayout({ images: imgs, mode: 'grid', cols: 'auto', padding: 40, frame: 'auto' });
  assert.equal(new Set(L.slots.map((s) => s.y)).size >= 2, true);
  for (const s of L.slots) {
    const b = s.bezel || 0;
    assert.ok(s.x - b >= 0 && s.y - b >= 0 && s.x + s.w + b <= L.width + 0.5 && s.y + (s.chrome || 0) + s.h + b <= L.height + 0.5);
  }
  for (let i = 0; i < L.slots.length; i++) for (let j = i + 1; j < L.slots.length; j++) assert.ok(!overlap(L.slots[i], L.slots[j]), `${i}/${j}`);
});

test('拼圖：最後一列不比上一列高，且置中', () => {
  const L = computeLayout({ images: ph(4), mode: 'grid', cols: 3, padding: 40, frame: 'none' });
  const [a, , , d] = L.slots;
  assert.ok(d.h <= a.h + 0.01);
  assert.ok(Math.abs(d.x + d.w / 2 - L.width / 2) < 1);
});

test('拼圖：超大限制 MAX_EDGE', () => {
  const L = computeLayout({ images: Array.from({ length: 12 }, () => ({ w: 3000, h: 9000, kind: 'phone' })), mode: 'grid', cols: 'auto', padding: 80, frame: 'auto' });
  assert.ok(Math.max(L.width, L.height) <= MAX_EDGE);
});

import { autoPalette } from '../lab/shot-core.js';
const fill = (n, rgb) => { const d = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) d.set([...rgb, 255], i * 4); return d; };
const hue = (hex) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };

test('autoPalette：鮮紅為主回傳紅色系', () => {
  const d = new Uint8ClampedArray([...fill(70, [20, 20, 24]), ...fill(30, [230, 30, 40])]);
  const [a, b] = autoPalette(d);
  assert.match(a, /^#[0-9a-f]{6}$/); assert.match(b, /^#[0-9a-f]{6}$/);
  const h = hue(a); assert.ok(h >= 330 || h <= 20, `hue ${h}`);
});
test('autoPalette：灰階回傳中性色', () => {
  const [a, b] = autoPalette(fill(100, [128, 128, 128]));
  assert.ok(hue(a) === -1 || Math.abs(parseInt(a.slice(1, 3), 16) - parseInt(a.slice(5, 7), 16)) < 30);
  assert.match(b, /^#[0-9a-f]{6}$/);
});
test('autoPalette：空資料不丟錯', () => {
  assert.equal(autoPalette(new Uint8ClampedArray(0)).length, 2);
});
