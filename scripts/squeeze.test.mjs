import assert from 'node:assert/strict';
import { FORMATS, formatById, SIZES, fit, fmtBytes, saved, outName, q01, tooBig } from '../lab/squeeze-core.js';

assert.deepEqual(FORMATS.map((f) => f.id), ['webp', 'jpeg', 'png']);
assert.equal(formatById('x').id, 'webp');
assert.equal(SIZES[0], 0);

assert.deepEqual(fit(4000, 3000, 1920), { w: 1920, h: 1440 });
assert.deepEqual(fit(3000, 4000, 1920), { w: 1440, h: 1920 });
assert.deepEqual(fit(800, 600, 1920), { w: 800, h: 600 }, '不放大');
assert.deepEqual(fit(800, 600, 0), { w: 800, h: 600 });
assert.deepEqual(fit(10000, 1, 100), { w: 100, h: 1 }, '至少 1px');
assert.deepEqual(fit(0, 10, 100), { w: 0, h: 0 });

assert.equal(fmtBytes(512), '512 B');
assert.equal(fmtBytes(2048), '2.0 KB');
assert.equal(fmtBytes(500 * 1024), '500 KB');
assert.equal(fmtBytes(3 * 1048576), '3.00 MB');
assert.equal(fmtBytes(25 * 1048576), '25.0 MB');
assert.equal(fmtBytes(-1), '—');

assert.equal(saved(1000, 250), 75);
assert.equal(saved(1000, 1200), -20);
assert.equal(saved(0, 10), 0);

assert.equal(outName('IMG_1234.HEIC.jpeg', 'webp'), 'IMG_1234-HEIC.webp');
assert.equal(outName('a/b:c.png', 'jpeg'), 'a-b-c.jpg');
assert.equal(outName('', 'png'), 'image.png');
assert.equal(outName('.png', 'png'), 'image.png');

assert.equal(q01(80), 0.8); assert.equal(q01(0), 0.05); assert.equal(q01(150), 1);
assert.ok(tooBig(50 * 1048576, 10, 10)); assert.ok(tooBig(1, 10000, 9000)); assert.ok(!tooBig(5e6, 4000, 3000));

console.log('squeeze core ok');
