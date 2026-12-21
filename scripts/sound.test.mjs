import assert from 'node:assert/strict';
import { LAYERS, PRESETS, layerById, normalize, encodeMix, decodeMix, fadeGain, perceptual, isEmpty, presetMatch } from '../lab/sound-core.js';

assert.equal(LAYERS.length, 8);
assert.equal(new Set(LAYERS.map((l) => l.id)).size, 8);
assert.equal(layerById('fire').name, '營火');
for (const p of PRESETS) for (const k of Object.keys(p.mix)) assert.ok(layerById(k), `${p.id} 有不存在的圖層 ${k}`);

assert.deepEqual(normalize({ rain: 0.61, nope: 1, fire: -2, wind: 3 }), { rain: 0.6, wind: 1 });
assert.deepEqual(normalize(null), {});

const code = encodeMix({ rain: 0.6, fire: 0.3 });
assert.equal(code.length, LAYERS.length);
assert.equal(code, 'c000600' + '0'.repeat(LAYERS.length - 7));
assert.deepEqual(decodeMix(code), { rain: 0.6, fire: 0.3 });
assert.equal(decodeMix('zzz'), null);
assert.equal(decodeMix('c00'), null, '長度不對');
assert.deepEqual(decodeMix('k'.repeat(8)), Object.fromEntries(LAYERS.map((l) => [l.id, 1])));
for (const p of PRESETS) assert.deepEqual(decodeMix(encodeMix(p.mix)), normalize(p.mix));

assert.equal(fadeGain(NaN, 0), 1);
assert.equal(fadeGain(120_000, 0), 1);
assert.equal(fadeGain(30_000, 0), 0.5);
assert.equal(fadeGain(1000, 5000), 0);

assert.equal(perceptual(0), 0); assert.equal(perceptual(1), 1); assert.equal(perceptual(0.5), 0.25);
assert.ok(isEmpty({})); assert.ok(isEmpty({ rain: 0.01 })); assert.ok(!isEmpty({ rain: 0.5 }));
assert.equal(presetMatch({ rain: 0.6, thunder: 0.25, fire: 0.3 }), 'study');
assert.equal(presetMatch({ rain: 0.6 }), null);

console.log('sound core ok');
