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
