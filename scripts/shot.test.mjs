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
