import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHex, hexToRgb, rgbToHex, rgbToOklch, oklchToRgb, contrast, textOn, generate, encode, decode, toCss, toTailwind, toJson, scale, MODES, seeded, nameOf } from '../lab/palette-core.js';

test('normalizeHex', () => {
  assert.equal(normalizeHex('abc'), '#aabbcc');
  assert.equal(normalizeHex('#2F5BFF'), '#2f5bff');
  assert.equal(normalizeHex(' 2f5bff '), '#2f5bff');
  assert.equal(normalizeHex('#zzz'), null);
  assert.equal(normalizeHex(''), null);
  assert.equal(normalizeHex(null), null);
});

test('oklch round trip within 1/255', () => {
  for (const hex of ['#000000', '#ffffff', '#2f5bff', '#ff4fa3', '#7a4528', '#00ff00', '#123456']) {
    const back = rgbToHex(oklchToRgb(rgbToOklch(hexToRgb(hex))));
    const a = hexToRgb(hex), b = hexToRgb(back);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[i] - b[i]) <= 1, `${hex} -> ${back}`);
  }
});

test('out of gamut is clamped to displayable', () => {
  const rgb = oklchToRgb({ l: 0.7, c: 0.4, h: 150 });
  for (const v of rgb) assert.ok(v >= 0 && v <= 255 && Number.isInteger(v));
});

test('contrast and text color', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  assert.equal(textOn('#ffffff'), '#111111');
  assert.equal(textOn('#101010'), '#ffffff');
  assert.equal(textOn('#2f5bff'), '#ffffff');
});

test('generate respects count, locks and modes', () => {
  for (const mode of MODES.map(m => m.id)) {
    for (const count of [3, 5, 7]) {
      const out = generate({ mode, count, rng: seeded(7) });
      assert.equal(out.length, count, mode);
      for (const h of out) assert.match(h, /^#[0-9a-f]{6}$/);
    }
  }
  const locked = ['#2f5bff', null, null, '#ff4fa3', null];
  const out = generate({ mode: 'analogous', count: 5, locked, rng: seeded(3) });
  assert.equal(out[0], '#2f5bff');
  assert.equal(out[3], '#ff4fa3');
  assert.notDeepEqual(generate({ mode: 'random', count: 5, rng: seeded(1) }), generate({ mode: 'random', count: 5, rng: seeded(2) }));
});

test('generate output is sorted light to dark ish for monochrome', () => {
  const out = generate({ mode: 'mono', count: 5, base: '#2f5bff', rng: seeded(5) });
  const ls = out.map(h => rgbToOklch(hexToRgb(h)).l);
  for (let i = 1; i < ls.length; i++) assert.ok(ls[i] < ls[i - 1] + 1e-6);
});

test('encode / decode', () => {
  const p = ['#2f5bff', '#ff4fa3', '#111111'];
  assert.equal(encode(p), '2f5bff-ff4fa3-111111');
  assert.deepEqual(decode('#2f5bff-ff4fa3-111111'), p);
  assert.equal(decode('hello'), null);
  assert.equal(decode(''), null);
  assert.equal(decode('2f5bff'), null, '少於 2 色無效');
  assert.equal(decode(Array(9).fill('ffffff').join('-')), null, '多於 7 色無效');
});

test('exports', () => {
  const p = ['#2f5bff', '#ff4fa3'];
  assert.match(toCss(p), /--color-1: #2f5bff;/);
  assert.match(toTailwind(p), /'brand-2': '#ff4fa3'/);
  assert.deepEqual(JSON.parse(toJson(p)), p);
});

test('scale gives 10 steps light to dark', () => {
  const s = scale('#2f5bff');
  assert.equal(s.length, 10);
  const ls = s.map(h => rgbToOklch(hexToRgb(h)).l);
  for (let i = 1; i < ls.length; i++) assert.ok(ls[i] < ls[i - 1]);
});

test('nameOf returns a Chinese color family', () => {
  assert.equal(typeof nameOf('#2f5bff'), 'string');
  assert.match(nameOf('#ffffff'), /白/);
  assert.match(nameOf('#000000'), /黑/);
  assert.match(nameOf('#2f5bff'), /藍/);
  assert.match(nameOf('#e33b2e'), /紅/);
});

import { extractPalette, simulateCvd, CVD } from '../lab/palette-core.js';

test('extractPalette finds the dominant solid colors', () => {
  const cols = [[230, 57, 70], [29, 53, 87], [241, 250, 238]];
  const px = new Uint8ClampedArray(300 * 4);
  for (let i = 0; i < 300; i++) { const c = cols[i % 3]; px.set([...c, 255], i * 4); }
  const out = extractPalette(px, 3, seeded(1));
  assert.equal(out.length, 3);
  for (const c of cols) {
    const hit = out.some(h => hexToRgb(h).every((v, k) => Math.abs(v - c[k]) <= 3));
    assert.ok(hit, `${c} not in ${out}`);
  }
  // 淺到深排序
  assert.equal(out[0], rgbToHex(cols[2]));
});

test('extractPalette ignores transparent pixels and handles few colors', () => {
  const px = new Uint8ClampedArray(40 * 4);
  for (let i = 0; i < 40; i++) px.set(i < 20 ? [255, 0, 0, 255] : [0, 255, 0, 0], i * 4);
  const out = extractPalette(px, 5, seeded(2));
  assert.ok(out.length >= 1 && out.length <= 5);
  assert.ok(out.every(h => h === '#ff0000'), String(out));
  assert.deepEqual(extractPalette(new Uint8ClampedArray(0), 5), []);
});

test('simulateCvd keeps grays and shifts reds for protanopia', () => {
  assert.deepEqual(CVD.map(c => c.id), ['none', 'protan', 'deutan', 'tritan']);
  for (const t of ['protan', 'deutan', 'tritan']) {
    const g = hexToRgb(simulateCvd('#808080', t));
    for (const v of g) assert.ok(Math.abs(v - 128) <= 2, t);
  }
  assert.equal(simulateCvd('#e33b2e', 'none'), '#e33b2e');
  const [r, g] = hexToRgb(simulateCvd('#ff0000', 'protan'));
  assert.ok(r < 200 && g > 0, 'protan 看紅色變暗變黃');
});

import { trackGradient, fromLch } from '../lab/palette-core.js';

test('trackGradient builds a CSS gradient across the channel range', () => {
  const lch = { l: 0.6, c: 0.15, h: 260 };
  for (const ch of ['l', 'c', 'h']) {
    const g = trackGradient(lch, ch);
    assert.match(g, /^linear-gradient\(90deg, (#[0-9a-f]{6} [\d.]+%, ){12}#[0-9a-f]{6} 100%\)$/, ch);
  }
  assert.ok(trackGradient(lch, 'l').startsWith('linear-gradient(90deg, #0000'));
});

test('fromLch clamps to displayable hex', () => {
  assert.match(fromLch({ l: 0.7, c: 0.5, h: 140 }), /^#[0-9a-f]{6}$/);
  assert.equal(fromLch({ l: 1, c: 0, h: 0 }), '#ffffff');
});
