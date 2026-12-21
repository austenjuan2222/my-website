import assert from 'node:assert/strict';
import { PHASES, clampMins, formatTime, nextPhase, remainingSec, progress, dayKey, weekSummary, streak, pruneLog, cleanTask, minsLabel } from '../lab/focus-core.js';

assert.deepEqual(Object.keys(PHASES), ['focus', 'short', 'long']);
assert.equal(clampMins('focus', 3), 5);
assert.equal(clampMins('focus', 200), 90);
assert.equal(clampMins('short', 4.6), 5);
assert.equal(clampMins('long', 'abc'), 15);

assert.equal(formatTime(0), '00:00');
assert.equal(formatTime(-5), '00:00');
assert.equal(formatTime(0.2), '00:01');
assert.equal(formatTime(25 * 60), '25:00');
assert.equal(formatTime(59.01), '01:00');
assert.equal(formatTime(3661), '1:01:01');

assert.equal(nextPhase('focus', 1), 'short');
assert.equal(nextPhase('focus', 3), 'short');
assert.equal(nextPhase('focus', 4), 'long');
assert.equal(nextPhase('focus', 8), 'long');
assert.equal(nextPhase('focus', 2, 2), 'long');
assert.equal(nextPhase('short', 4), 'focus');
assert.equal(nextPhase('long', 4), 'focus');

assert.equal(remainingSec({ running: true, endAt: 10_000 }, 4_000), 6);
assert.equal(remainingSec({ running: true, endAt: 10_000 }, 12_000), 0);
assert.equal(remainingSec({ running: false, leftSec: 42 }, 99_999), 42);
assert.equal(remainingSec(null, 0), 0);

assert.equal(progress(100, 100), 0);
assert.equal(progress(100, 25), 0.75);
assert.equal(progress(100, -5), 1);
assert.equal(progress(0, 0), 0);

const today = new Date(2026, 11, 21, 20, 0);
assert.equal(dayKey(today), '2026-12-21');
assert.equal(dayKey(new Date(2026, 0, 3, 1)), '2026-01-03');

const at = (d, h = 10) => new Date(2026, 11, d, h).getTime();
const log = [
  { phase: 'focus', mins: 25, at: at(21) },
  { phase: 'focus', mins: 25, at: at(21, 15) },
  { phase: 'short', mins: 5, at: at(21) },
  { phase: 'focus', mins: 50, at: at(20) },
  { phase: 'focus', mins: 25, at: at(19) },
  { phase: 'focus', mins: 25, at: at(10) },
  null,
];
const w = weekSummary(log, today);
assert.equal(w.length, 7);
assert.equal(w[6].key, '2026-12-21');
assert.equal(w[6].mins, 50);
assert.equal(w[6].count, 2);
assert.equal(w[5].mins, 50);
assert.equal(w[0].key, '2026-12-15');
assert.equal(w.reduce((s, d) => s + d.mins, 0), 125, '7 天外的紀錄不算、休息不算');

assert.equal(streak(log, today), 3);
assert.equal(streak(log, new Date(2026, 11, 22, 9)), 3, '今天還沒專注不算斷');
assert.equal(streak(log, new Date(2026, 11, 24, 9)), 0);
assert.equal(streak([], today), 0);

const now = at(21);
assert.equal(pruneLog([{ at: now - 61 * 864e5 }, { at: now - 864e5 }, { at: NaN }, null], now).length, 1);
assert.equal(pruneLog(Array.from({ length: 700 }, (_, i) => ({ at: now - i })), now).length, 600);

assert.equal(cleanTask('  寫\n期末   報告 '), '寫 期末 報告');
assert.equal(cleanTask('x'.repeat(60)).length, 40);
assert.equal(cleanTask(undefined), '');

assert.equal(minsLabel(25), '25 分');
assert.equal(minsLabel(60), '1 小時');
assert.equal(minsLabel(135), '2 小時 15 分');

console.log('focus core ok');
