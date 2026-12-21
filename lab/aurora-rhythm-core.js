export const BPM = 121;
export const BEAT = 60 / BPM;
export const LEAD_IN = 4 * BEAT;
export const PERFECT = 0.09;
export const HIT_WINDOW = 0.18;

// Each row is one four-beat bar in eighth notes. Zero is a rest.
export const BARS = [
  [1, 0, 2, 0, 3, 0, 4, 0],
  [5, 0, 4, 0, 3, 0, 2, 0],
  [1, 0, 2, 3, 0, 0, 4, 0],
  [5, 0, 4, 3, 0, 0, 2, 0],
  [3, 0, 1, 0, 4, 0, 5, 0],
  [3, 0, 5, 4, 0, 0, 2, 0],
  [1, 2, 0, 3, 4, 0, 5, 0],
  [5, 0, 4, 2, 3, 0, 1, 0],
  [2, 0, 3, 0, 5, 4, 0, 3],
  [1, 0, 3, 0, 5, 2, 0, 3],
  [4, 5, 0, 4, 3, 0, 2, 0],
  [2, 1, 0, 2, 3, 0, 4, 0],
  [5, 0, 3, 1, 2, 0, 3, 0],
  [1, 0, 3, 5, 4, 0, 3, 0],
  [1, 2, 0, 3, 4, 5, 0, 4],
  [5, 0, 4, 2, 3, 0, 1, 0],
];

export function createChart() {
  return BARS.flatMap((bar, index) => bar.flatMap((key, eighth) =>
    key ? [{ lane: key - 1, time: LEAD_IN + (index * 4 + eighth / 2) * BEAT, result: '' }] : [],
  ));
}

export function nearestNote(notes, lane, time) {
  let nearest;
  let distance = HIT_WINDOW;
  for (const note of notes) {
    if (note.time > time + HIT_WINDOW) break;
    const delta = Math.abs(note.time - time);
    if (!note.result && note.lane === lane && delta <= distance) {
      nearest = note;
      distance = delta;
    }
  }
  return nearest && { note: nearest, result: distance <= PERFECT ? 'perfect' : 'good' };
}
