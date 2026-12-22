import assert from 'node:assert/strict';
import { isDanceRequest, dancePose, DANCE_SECONDS } from '../lab/pudding-core.js';
for (const q of ['跳舞', '跳支舞給我看', 'dance', 'Dance!', '可以跳個舞嗎', '來跳一段', '布丁龍跳舞']) assert.ok(isDanceRequest(q), q);
for (const q of ['Austen 是誰', '有哪些作品', '舞蹈作品有哪些', '', 'abundance']) assert.ok(!isDanceRequest(q), q);
assert.equal(DANCE_SECONDS, 6);
const p0 = dancePose(0, false);
assert.ok(Math.abs(p0.y) < 0.01 && Math.abs(p0.spin) < 0.01, 'start calm');
let maxY = 0, maxSpin = 0;
for (let t = 0; t <= DANCE_SECONDS; t += 0.02) { const p = dancePose(t, false); maxY = Math.max(maxY, p.y); maxSpin = Math.max(maxSpin, Math.abs(p.spin)); }
assert.ok(maxY > 0.2, 'hops'); assert.ok(maxSpin > 3, 'spins');
for (let t = 0; t <= DANCE_SECONDS; t += 0.05) { const p = dancePose(t, true); assert.equal(p.spin, 0); assert.ok(Math.abs(p.y) < 0.05); }
const pe = dancePose(DANCE_SECONDS, false);
assert.ok(Math.abs(pe.y) < 0.01 && Math.abs(pe.spin % (Math.PI * 2)) < 0.01, 'ends calm');
console.log('pudding ok');
