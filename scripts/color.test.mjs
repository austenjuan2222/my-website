import assert from 'node:assert/strict';
import { parseHex, rgbToHex, rgbToHsl, contrastRatio } from '../lab/color-core.js';

// parseHex: accepts #abc, abc, #AABBCC, surrounding spaces; rejects everything else
assert.deepEqual(parseHex('#fff'), { r: 255, g: 255, b: 255 });
assert.deepEqual(parseHex('fff'), { r: 255, g: 255, b: 255 });
assert.deepEqual(parseHex('#AABBCC'), { r: 170, g: 187, b: 204 });
assert.deepEqual(parseHex('  #ff6600  '), { r: 255, g: 102, b: 0 });
assert.deepEqual(parseHex('#F60'), { r: 255, g: 102, b: 0 });
assert.equal(parseHex('zzz'), null);
assert.equal(parseHex('#ffff'), null);
assert.equal(parseHex('#gg0000'), null);
assert.equal(parseHex(''), null);
assert.equal(parseHex(null), null);
assert.equal(parseHex(123), null);

// rgbToHex: always lowercase, zero-padded, with leading #
assert.equal(rgbToHex({ r: 255, g: 102, b: 0 }), '#ff6600');
assert.equal(rgbToHex({ r: 0, g: 0, b: 0 }), '#000000');
assert.equal(rgbToHex({ r: 10, g: 171, b: 9 }), '#0aab09');

// rgbToHsl: integers
assert.deepEqual(rgbToHsl({ r: 255, g: 0, b: 0 }), { h: 0, s: 100, l: 50 });
assert.deepEqual(rgbToHsl({ r: 255, g: 255, b: 255 }), { h: 0, s: 0, l: 100 });
assert.deepEqual(rgbToHsl({ r: 0, g: 0, b: 255 }), { h: 240, s: 100, l: 50 });

// contrastRatio: WCAG, two decimals, symmetric
assert.equal(contrastRatio({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 }), 21);
assert.equal(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }), 21);
assert.equal(contrastRatio({ r: 128, g: 128, b: 128 }, { r: 128, g: 128, b: 128 }), 1);
const mid = contrastRatio({ r: 119, g: 119, b: 119 }, { r: 255, g: 255, b: 255 });
assert.equal(mid, Math.round(mid * 100) / 100);

console.log('color: parse/hex/hsl/contrast checks pass');
