import assert from 'node:assert/strict';
import { SCALES, pitchAt, midiToHz, hueFor, loopDue, quantize, curl, capParticles } from '../lab/aurora-core.js';

assert.equal(SCALES.length, 4);
for (const s of SCALES) for (const k of ['id', 'name', 'steps', 'root', 'palette', 'wave']) assert.ok(s[k] !== undefined, `${s.id} 缺 ${k}`);

const m = SCALES[0];
const top = pitchAt(0, m), bot = pitchAt(1, m), mid = pitchAt(0.5, m);
assert.ok(top.midi > mid.midi && mid.midi > bot.midi, '上高下低');
assert.equal(bot.midi, m.root);
for (let y = 0; y <= 1; y += 0.03) {
  const p = pitchAt(y, m);
  assert.ok(m.steps.includes(((p.midi - m.root) % 12 + 12) % 12), `音 ${p.midi} 不在音階`);
}
assert.ok(pitchAt(-1, m).midi === top.midi && pitchAt(2, m).midi === bot.midi, '超界夾住');

assert.equal(midiToHz(69), 440);
assert.ok(Math.abs(midiToHz(81) - 880) < 1e-9);

const h0 = hueFor(0, m), h9 = hueFor(9, m);
assert.ok(h0 >= 0 && h0 < 360 && h9 >= 0 && h9 < 360 && h0 !== h9);

const ev = [{ t: 0.05 }, { t: 0.5 }, { t: 0.95 }];
assert.deepEqual(loopDue(ev, 0.9, 0.1, 1).map(e => e.t).sort(), [0.05, 0.95]);
assert.deepEqual(loopDue(ev, 0.4, 0.6, 1).map(e => e.t), [0.5]);
assert.deepEqual(loopDue(ev, 0.6, 0.6, 1), []);

assert.equal(quantize(0.26, 1, 8), 0.25);
assert.equal(quantize(0.99, 1, 8), 0);

for (let i = 0; i < 50; i++) {
  const [dx, dy] = curl(Math.random() * 10, Math.random() * 10, i);
  assert.ok(Number.isFinite(dx) && Number.isFinite(dy));
}
assert.equal(capParticles(100, 80), 20);
assert.equal(capParticles(10, 80), 0);
console.log('aurora ok');

// 旋律分享連結：編碼後解碼要還原（t 量化到 1/64，x 量化到 1/16）
import { encodeLoop, decodeLoop } from '../lab/aurora-core.js';
const loop = [{ t: 0.03, idx: 4, x: 0.2 }, { t: 0.5, idx: 14, x: 0.93 }, { t: 0.9999, idx: 0, x: 0 }];
const code = encodeLoop(2, loop);
assert.match(code, /^[A-Za-z0-9_-]+$/, '網址安全字元');
const back = decodeLoop(code);
assert.equal(back.mood, 2);
assert.equal(back.events.length, 3);
for (let i = 0; i < 3; i++) {
  assert.equal(back.events[i].idx, loop[i].idx);
  assert.ok(Math.abs(back.events[i].t - loop[i].t) <= 1 / 64 || loop[i].t > 0.99, `t ${back.events[i].t}`);
  assert.ok(back.events[i].t > 0 && back.events[i].t < 1);
  assert.ok(Math.abs(back.events[i].x - loop[i].x) <= 1 / 16);
}
assert.equal(decodeLoop('!!!'), null, '亂碼回 null');
assert.equal(decodeLoop(''), null);
assert.equal(decodeLoop(encodeLoop(9, loop)), null, '情緒超界回 null');
assert.ok(encodeLoop(0, Array.from({ length: 200 }, (_, i) => ({ t: i / 200, idx: i % 15, x: 0.5 }))).length < 700, '最多 160 個音，長度合理');
console.log('aurora share ok');
