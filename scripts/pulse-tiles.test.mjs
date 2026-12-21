import test from 'node:test';
import assert from 'node:assert/strict';
import { CHART, TRACK } from '../lab/pulse-tiles-chart.js';
import { HIT_WINDOW, advance, makeRound, release, strike } from '../lab/pulse-tiles-core.js';

test('the supplied song has an ordered four-lane chart and a 30-second preview', () => {
  assert.ok(CHART.every(([time, lane], index) =>
    time < TRACK.duration && lane >= 0 && lane < 4 && (!index || time > CHART[index - 1][0])));
  const preview = makeRound('trial');
  assert.equal(preview.end - preview.start, 30);
  assert.ok(preview.notes.length > 30);
  assert.ok(preview.notes.every(note => note.time >= preview.start + 1 && note.time + HIT_WINDOW < preview.end));
  assert.equal(makeRound('full').notes.length, CHART.length);
});

test('a tile can score once and wrong or late taps break the combo', () => {
  const round = makeRound('trial');
  const [first, second, third] = round.notes;
  assert.equal(strike(round, first.lane, first.time), 'perfect');
  assert.equal(strike(round, first.lane, first.time + 0.025), 'miss');
  assert.equal(round.combo, 0);
  assert.equal(strike(round, second.lane, second.time + 0.13), 'good');
  advance(round, third.time + HIT_WINDOW + 0.01);
  assert.equal(round.missed, 1);
  assert.equal(round.combo, 0);
});

test('holds score at the tail and a clearly early release misses', () => {
  const round = makeRound('trial');
  const [first, second] = round.notes.filter(note => note.duration > 0);
  assert.equal(strike(round, first.lane, first.time), 'hold');
  assert.equal(round.perfect, 0);
  advance(round, first.time + first.duration);
  assert.equal(first.result, 'perfect');
  assert.equal(round.perfect, 1);
  assert.equal(strike(round, second.lane, second.time), 'hold');
  assert.equal(release(round, second.lane, second.time + 0.1), 'early');
  assert.equal(second.result, 'missed');
  assert.equal(round.perfect, 1);
  assert.equal(round.holds.size, 0);
  assert.deepEqual(new Set(CHART.flatMap(([, , duration]) => duration ? [duration] : [])), new Set([0.375, 0.75]));
});
