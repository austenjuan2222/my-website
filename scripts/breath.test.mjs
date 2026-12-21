import assert from 'node:assert/strict';
import { PATTERNS, LABELS, patternById, cycleLen, ease, phaseAt, sessionCycles, sessionLength, secLabel, fmtClock } from '../lab/breath-core.js';

assert.equal(PATTERNS.length, 3);
assert.equal(patternById('x').id, 'coherent');
assert.equal(cycleLen(patternById('box')), 16);
assert.equal(cycleLen(patternById('478')), 19);
assert.equal(cycleLen(patternById('coherent')), 11);
for (const p of PATTERNS) for (const [k] of p.steps) assert.ok(LABELS[k], k);

assert.equal(ease(0), 0); assert.equal(ease(1), 1); assert.ok(Math.abs(ease(0.5) - 0.5) < 1e-9);
assert.equal(ease(-1), 0); assert.equal(ease(2), 1);

const box = patternById('box');
let s = phaseAt(box, 0);
assert.deepEqual([s.kind, s.cycle, s.open], ['in', 0, 0]);
s = phaseAt(box, 2);
assert.equal(s.kind, 'in'); assert.ok(Math.abs(s.open - 0.5) < 1e-9); assert.equal(s.left, 2);
s = phaseAt(box, 5); assert.deepEqual([s.kind, s.open], ['hold', 1]);
s = phaseAt(box, 10); assert.equal(s.kind, 'out'); assert.ok(Math.abs(s.open - 0.5) < 1e-9);
s = phaseAt(box, 13); assert.deepEqual([s.kind, s.open], ['rest', 0]);
s = phaseAt(box, 16); assert.deepEqual([s.kind, s.cycle], ['in', 1]);
s = phaseAt(box, 16 * 3 + 4.5); assert.deepEqual([s.kind, s.cycle], ['hold', 3]);
assert.equal(phaseAt(box, -3).kind, 'in');

const c = patternById('coherent');
assert.equal(phaseAt(c, 5.4).kind, 'in');
assert.equal(phaseAt(c, 5.6).kind, 'out');
assert.ok(phaseAt(c, 10.99).open < 0.01);

assert.equal(sessionCycles(c, 1), 5);
assert.equal(sessionCycles(box, 3), 11);
assert.equal(sessionCycles(patternById('478'), 0.1), 1);
assert.equal(sessionLength(box, 3), 176);

assert.equal(secLabel(3.2), '4'); assert.equal(secLabel(4), '4'); assert.equal(secLabel(0.01), '1'); assert.equal(secLabel(0), '1');
assert.equal(fmtClock(176), '2:56'); assert.equal(fmtClock(5.2), '0:06');

console.log('breath core ok');
