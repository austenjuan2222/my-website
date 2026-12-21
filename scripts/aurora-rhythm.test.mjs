import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAT, LEAD_IN, createChart, nearestNote } from '../lab/aurora-rhythm-core.js';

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
