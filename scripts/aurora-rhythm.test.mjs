import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAT, HIT_WINDOW, LEAD_IN, createChart, detectBeatPhase, nearestNote } from '../lab/aurora-rhythm-core.js';

test('the five-lane chart has a four-beat count-in and chronological note times', () => {
  const notes = createChart();
  assert.equal(notes[0].time, LEAD_IN);
  assert.equal(notes[1].time, LEAD_IN + BEAT);
  assert.ok(notes.every((note, index) => note.lane >= 0 && note.lane < 5 &&
    (index === 0 || note.time > notes[index - 1].time)));
});

test('judgment rejects the wrong lane, out-of-window taps and already-scored notes', () => {
  const notes = createChart();
  const first = notes[0];
  assert.equal(nearestNote(notes, 0, first.time + 0.04).result, 'perfect');
  assert.equal(nearestNote(notes, 0, first.time - 0.14).result, 'good');
  assert.equal(nearestNote(notes, 1, first.time), undefined);
  assert.equal(nearestNote(notes, 0, first.time + 0.2), undefined);
  first.result = 'perfect';
  assert.equal(nearestNote(notes, 0, first.time), undefined);
  assert.equal(createChart()[0].result, '');
});

test('a full-length recording uses the calibrated phase through the last bar', () => {
  const phase = 0.14;
  const duration = 163.002;
  const notes = createChart({ phase, duration });
  assert.equal(notes[0].time, LEAD_IN + phase);
  assert.ok(notes.at(-1).time > 162 && notes.at(-1).time + HIT_WINDOW < duration);
  assert.ok(notes.every(note => Math.abs((note.time - phase) / BEAT * 2 -
    Math.round((note.time - phase) / BEAT * 2)) < 1e-8));
});

test('beat calibration finds a displaced kick and rejects silence', () => {
  const rate = 8000;
  const phase = 0.14;
  const samples = new Float32Array(rate * 12);
  assert.equal(detectBeatPhase(samples, rate), null);
  for (let index = 0; index < samples.length; index++) {
    const time = index / rate - phase;
    if (time < 0) continue;
    const pulse = time % BEAT;
    if (pulse < 0.07) samples[index] = Math.sin(2 * Math.PI * 70 * pulse) * Math.exp(-45 * pulse);
  }
  assert.ok(Math.abs(detectBeatPhase(samples, rate) - phase) < 0.04);
});
