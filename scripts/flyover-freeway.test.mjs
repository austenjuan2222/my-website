import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, Scene } from '../lab/lib/three/three.module.min.js';
import { createFreewayLayer } from '../lab/flyover/freeway-layer.js';

const source = { sections: [
  { id: 'known', path: [[1, 1], [301, 1]] },
  { id: 'unknown', path: [[1, 30], [301, 30]] },
  { id: 'out-of-bounds', path: [[1, 200], [301, 200]] },
] };
const project = (lon, lat) => [lon, lat];
const heightAt = (x, z) => z < 100 ? x / 10 : null;

test('flight layer loads on demand, paints observed speeds, and stays within terrain coverage', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url));
    if (String(url).endsWith('/sections.json')) return Response.json(source);
    return Response.json({ t: new Date().toISOString(), s: { known: [31, 4] } });
  });
  const scene = new Scene();
  let loaded;
  const status = new Promise(resolve => { loaded = resolve; });
  const layer = createFreewayLayer({
    scene, project, heightAt,
    onStatus: update => { if (update.kind !== 'loading') loaded(update); },
  });
  t.after(layer.dispose);
  assert.equal(calls.length, 0);
  layer.setVisible(true);
  const current = await status;
  assert.equal(current.kind, 'live');
  assert.equal(current.sections, 2);
  assert.equal(calls.length, 2);
  const mesh = scene.getObjectByName('freeway-overlay');
  const geometry = mesh.geometry;
  const vertices = geometry.getAttribute('position');
  const colors = geometry.getAttribute('color');
  assert.equal(vertices.count, 16);
  const red = new Color('#ff7a90'), neutral = new Color('#aab9cc');
  assert.ok(Math.abs(colors.getY(0) - red.g) < 1e-6);
  assert.ok(Math.abs(colors.getY(8) - neutral.g) < 1e-6);
  assert.ok(Math.abs(vertices.getY(0) - 35.1) < 1e-5);
  assert.ok(Math.abs(vertices.getY(6) - 65.1) < 1e-5);
  layer.setVisible(false);
  assert.equal(mesh.visible, false);
});

test('unavailable live endpoint preserves a labeled snapshot', async t => {
  const timestamp = '2026-12-12T22:08:00+08:00';
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).endsWith('/sections.json')) return Response.json(source);
    if (String(url).endsWith('/live-snapshot.json')) return Response.json({ t: timestamp, s: { known: [88, 1] } });
    return new Response(null, { status: 502 });
  });
  let loaded;
  const status = new Promise(resolve => { loaded = resolve; });
  const layer = createFreewayLayer({
    scene: new Scene(), project, heightAt,
    onStatus: update => { if (update.kind !== 'loading') loaded(update); },
  });
  t.after(layer.dispose);
  layer.setVisible(true);
  assert.deepEqual(await status, { kind: 'snapshot', time: timestamp, sections: 2 });
});
