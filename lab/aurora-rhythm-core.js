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

export function createChart({ phase = 0, duration = LEAD_IN + BARS.length * 4 * BEAT } = {}) {
  const firstNote = LEAD_IN + phase;
  const bars = Math.max(0, Math.ceil((duration - firstNote) / (4 * BEAT)));
  return Array.from({ length: bars }, (_, index) => BARS[index % BARS.length].flatMap((key, eighth) => {
    const time = firstNote + (index * 4 + eighth / 2) * BEAT;
    return key && time + HIT_WINDOW < duration ? [{ lane: key - 1, time, result: '' }] : [];
  })).flat();
}

// The track tempo is known. Use low-frequency energy increases to estimate
// where its beats fall within one period of the selected recording.
export function detectBeatPhase(samples, sampleRate) {
  const stride = Math.max(1, Math.round(sampleRate / 4000));
  const rate = sampleRate / stride;
  const windowSize = Math.round(rate * 0.01);
  const secondsPerWindow = windowSize / rate;
  const envelope = [];
  const smoothing = 1 - Math.exp(-2 * Math.PI * 105 / rate);
  const limit = Math.min(samples.length, 22 * sampleRate);
  let low = 0;
  let energy = 0;
  let count = 0;
  for (let index = 0; index < limit; index += stride) {
    low += smoothing * (samples[index] - low);
    energy += low * low;
    if (++count === windowSize) {
      envelope.push(Math.sqrt(energy / count));
      count = 0;
      energy = 0;
    }
  }
  const novelty = envelope.map((value, index) => Math.max(0, value - (envelope[index - 2] || 0)));
  const peaks = novelty.flatMap((value, index) =>
    index > 1 && value > novelty[index - 1] && value >= novelty[index + 1]
      ? [{ time: (index + 0.5) * secondsPerWindow, weight: value }]
      : []);
  if (peaks.length < 8) return null;
  peaks.sort((a, b) => b.weight - a.weight);
  const strongest = peaks.slice(0, 44);
  const cap = strongest[Math.floor(strongest.length / 3)].weight;
  let x = 0;
  let y = 0;
  let weightSum = 0;
  for (const peak of strongest) {
    const angle = peak.time / BEAT * 2 * Math.PI;
    const weight = Math.min(peak.weight, cap);
    x += Math.cos(angle) * weight;
    y += Math.sin(angle) * weight;
    weightSum += weight;
  }
  if (weightSum === 0 || Math.hypot(x, y) / weightSum < 0.27) return null;
  const phase = Math.atan2(y, x) / (2 * Math.PI) * BEAT;
  return phase - 0.012;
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
