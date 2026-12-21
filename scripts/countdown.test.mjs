import assert from 'node:assert/strict';
import { THEMES, themeById, diffParts, parseLocal, nextYearly, resolveTarget, waited, cleanName, sanitizeEvent, encodeEvent, decodeEvent, defaultEvents, formatDate, badge } from '../lab/countdown-core.js';

assert.equal(THEMES.length, 6);
assert.equal(themeById('nope').id, 'aurora');

const now = new Date(2026, 11, 21, 20, 0, 0).getTime();
let p = diffParts(now + ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000, now);
assert.deepEqual([p.past, p.days, p.hours, p.minutes, p.seconds], [false, 2, 3, 4, 5]);
p = diffParts(now + 400, now);
assert.equal(p.seconds, 1, '剩 0.4 秒顯示 1 秒');
p = diffParts(now - 90_000, now);
assert.deepEqual([p.past, p.days, p.minutes, p.seconds], [true, 0, 1, 30]);
assert.equal(diffParts(now, now).seconds, 0);

assert.equal(parseLocal('2027-02-06').getTime(), new Date(2027, 1, 6).getTime());
assert.equal(parseLocal('2027-02-06', '09:30').getHours(), 9);
assert.equal(parseLocal('2027-02-30'), null);
assert.equal(parseLocal('2027-13-01'), null);
assert.equal(parseLocal('abc'), null);
assert.equal(parseLocal('2027-01-01', '25:00'), null);

const nowD = new Date(now);
assert.equal(nextYearly(12, 25, 0, 0, nowD).getFullYear(), 2026);
assert.equal(nextYearly(12, 20, 0, 0, nowD).getFullYear(), 2027, '今年已過就排明年');
const leap = nextYearly(2, 29, 0, 0, nowD);
assert.deepEqual([leap.getFullYear(), leap.getMonth(), leap.getDate()], [2027, 1, 28], '平年 2/29 改 2/28');

assert.equal(resolveTarget({ date: '2020-12-25', time: '00:00', yearly: true }, now).getFullYear(), 2026);
assert.equal(resolveTarget({ date: '2020-12-25', time: '00:00', yearly: false }, now).getFullYear(), 2020);
assert.equal(resolveTarget({ date: 'x' }, now), null);

assert.equal(waited(0, 100, 50), 0.5);
assert.equal(waited(0, 100, 150), 1);
assert.equal(waited(100, 100, 50), 0);

assert.equal(cleanName('  期末\n考 '), '期末 考');
assert.equal(sanitizeEvent({ name: '', date: '2027-01-01' }), null);
assert.equal(sanitizeEvent({ name: 'a', date: '2027-02-31' }), null);
const ev = sanitizeEvent({ name: '畢業典禮 🎓', date: '2027-06-12', time: '9:05', yearly: false, theme: 'ocean' });
assert.equal(ev.time, '09:05');
assert.equal(ev.theme, 'ocean');

const code = encodeEvent(ev);
assert.match(code, /^[A-Za-z0-9_-]+$/, 'base64url 不含 + / =');
const back = decodeEvent(code);
assert.deepEqual([back.name, back.date, back.time, back.yearly, back.theme], [ev.name, ev.date, ev.time, false, 'ocean']);
assert.equal(decodeEvent('%%%'), null);
assert.equal(decodeEvent(Buffer.from('{"n":"x","d":"bad"}').toString('base64')), null);

const defs = defaultEvents(nowD);
assert.deepEqual(defs.map((e) => e.name), ['聖誕節', '新年', '春節'], '依日期排序');
assert.equal(new Set(defs.map((e) => e.id)).size, 3);
assert.deepEqual(defaultEvents(new Date(2027, 2, 1)).map((e) => e.name), ['聖誕節', '新年'], '春節過了就不放');

assert.equal(formatDate(new Date(2027, 1, 6)), '2027 年 2 月 6 日（六）');
assert.equal(formatDate(new Date(2027, 1, 6, 9, 5)), '2027 年 2 月 6 日（六） 09:05');

assert.equal(badge(new Date(2026, 11, 25).getTime(), now), 'D-4');
assert.equal(badge(new Date(2026, 11, 21, 23).getTime(), now), '今天');
assert.equal(badge(new Date(2026, 11, 21, 8).getTime(), now), '就是今天');
assert.equal(badge(new Date(2026, 11, 18).getTime(), now), '已過 3 天');

console.log('countdown core ok');
