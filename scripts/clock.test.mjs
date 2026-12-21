import assert from 'node:assert/strict';
import { CITIES, cityById, partsIn, offsetMin, fmtOffset, diffLabel, skyPhase, arcPos, isWork, overlapHours } from '../lab/clock-core.js';

assert.equal(new Set(CITIES.map((c) => c.id)).size, CITIES.length);
for (const c of CITIES) assert.doesNotThrow(() => new Intl.DateTimeFormat('en-US', { timeZone: c.tz }), c.tz);
assert.equal(cityById('tyo').name, '東京');

const t = Date.UTC(2026, 11, 21, 12, 30, 0); // 台北 20:30
const p = partsIn(t, 'Asia/Taipei');
assert.deepEqual([p.y, p.mo, p.d, p.h, p.mi, p.wd], [2026, 12, 21, 20, 30, 1]);
assert.equal(partsIn(t, 'America/New_York').h, 7);
assert.equal(partsIn(Date.UTC(2026, 11, 21, 23, 30), 'Asia/Taipei').d, 22, '跨日');

assert.equal(offsetMin(t, 'Asia/Taipei'), 480);
assert.equal(offsetMin(t, 'Asia/Kolkata'), 330);
assert.equal(offsetMin(t, 'America/New_York'), -300, '冬令');
assert.equal(offsetMin(Date.UTC(2026, 6, 1), 'America/New_York'), -240, '夏令');
assert.equal(offsetMin(t, 'Pacific/Auckland'), 780, '紐西蘭夏令');

assert.equal(fmtOffset(480), 'UTC+8');
assert.equal(fmtOffset(330), 'UTC+5:30');
assert.equal(fmtOffset(-300), 'UTC−5');
assert.equal(diffLabel(0), '同時間');
assert.equal(diffLabel(60), '快 1 小時');
assert.equal(diffLabel(-780), '慢 13 小時');
assert.equal(diffLabel(-150), '慢 2 小時30 分');

assert.equal(skyPhase(3), 'night'); assert.equal(skyPhase(6), 'dawn'); assert.equal(skyPhase(12), 'day');
assert.equal(skyPhase(18), 'dusk'); assert.equal(skyPhase(21), 'night'); assert.equal(skyPhase(-1), 'night');
assert.deepEqual(arcPos(12), { body: 'sun', t: 0.5 });
assert.deepEqual(arcPos(0), { body: 'moon', t: 0.5 });
assert.equal(arcPos(6).body, 'sun'); assert.equal(arcPos(18).body, 'moon');

assert.ok(isWork(9) && isWork(17) && !isWork(18) && !isWork(8));

// 台北＋東京：上班時間重疊 8 小時；台北＋紐約：一小時都沒有
const day = Date.UTC(2026, 11, 21, 16, 0); // 台北 00:00
assert.equal(overlapHours(day, ['Asia/Taipei', 'Asia/Tokyo']).length, 8);
assert.equal(overlapHours(day, ['Asia/Taipei', 'America/New_York']).length, 0);
assert.ok(overlapHours(day, ['Europe/London', 'Europe/Paris']).length >= 8);

console.log('clock core ok');
