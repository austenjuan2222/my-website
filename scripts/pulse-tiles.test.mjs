import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSamples, chartFingerprint } from '../lab/pulse-tiles-analyzer.js';
import { HIT_WINDOW, advance, makeRound, release, strike } from '../lab/pulse-tiles-core.js';

function synth({ duration, bpm, rate = 8000, seed = 7 }) {
  const samples = new Float32Array(Math.floor(duration * rate));
  const period = 60 / bpm;
  let noise = seed;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    noise = (noise * 1664525 + 1013904223) >>> 0;
    const random = noise / 4294967296 * 2 - 1;
    const phase = t % period;
    const kick = Math.exp(-phase * 24) * Math.sin(2 * Math.PI * 65 * phase) * 0.45;
    const half = t % (period / 2);
    const hat = Math.exp(-half * 110) * random * 0.05;
    const padAt = 6 * period;
    const padAge = t - padAt;
    const pad = padAge >= 0 && padAge < 1.4
      ? Math.sin(2 * Math.PI * 220 * padAge) * 0.18
      : 0;
    samples[i] = kick + hat + pad;
  }
  return { samples, rate };
}

test('a generated chart follows different local tempos instead of a fixed song chart', () => {
  const fast = synth({ duration: 12, bpm: 120 });
  const slow = synth({ duration: 14, bpm: 80, seed: 19 });
  const a = analyzeSamples(fast.samples, fast.rate);
  const b = analyzeSamples(slow.samples, slow.rate);

  assert.ok(a.bpm > 112 && a.bpm < 128, `Fast BPM was ${a.bpm}`);
  assert.ok(b.bpm > 74 && b.bpm < 86, `Slow BPM was ${b.bpm}`);
  assert.ok(a.chart.length > 8);
  assert.ok(b.chart.length > 8);
  assert.notEqual(chartFingerprint(a.chart), chartFingerprint(b.chart));
  for (const chart of [a.chart, b.chart]) {
    assert.ok(chart.every(([time, lane], index) =>
      time >= 1.6 && lane >= 0 && lane < 4 && (!index || time > chart[index - 1][0])));
  }
});

test('silent and too-short files produce no playable chart', () => {
  const silent = new Float32Array(80000);
  assert.equal(analyzeSamples(silent, 8000).chart.length, 0);
  const tiny = synth({ duration: 1.5, bpm: 120 });
  assert.equal(analyzeSamples(tiny.samples, tiny.rate).chart.length, 0);
});

test('a round is not capped at 269 seconds', () => {
  const chart = [[31, 0], [270.2, 2], [271.4, 1, 0.375]];
  const round = makeRound('full', chart, 272);
  assert.equal(round.end, 272);
  assert.ok(round.notes.some(note => note.time > 269));
  assert.equal(makeRound('trial', chart, 272).notes.length, 0);
});

test('short taps, holds and early release score once against the supplied media time', () => {
  const chart = [[2, 0], [3, 1], [4, 2, 0.75], [6, 3]];
  const round = makeRound('full', chart, 10);
  assert.equal(strike(round, 0, 2), 'perfect');
  assert.equal(strike(round, 0, 2.025), 'miss');
  assert.equal(round.combo, 0);
  assert.equal(strike(round, 1, 3.13), 'good');
  assert.equal(strike(round, 2, 4), 'hold');
  assert.equal(round.perfect, 1);
  advance(round, 4.75);
  assert.equal(round.perfect, 2);
  assert.equal(strike(round, 3, 6), 'perfect');
  assert.equal(points(round), 365);

  const holds = makeRound('full', [[2, 0, 0.75], [4, 1]], 10);
  assert.equal(strike(holds, 0, 2), 'hold');
  assert.equal(release(holds, 0, 2.2), 'early');
  assert.equal(holds.holds.size, 0);
  assert.equal(holds.missed, 1);
});

function points(round) {
  return round.perfect * 100 + round.good * 65;
}

test('piano tone starts bright, decays like a struck string, and stays finite', async () => {
  const { renderPiano, noteFrequency } = await import('../lab/pulse-tiles-piano.js');
  assert.equal(Math.round(noteFrequency(69)), 440);
  const rate = 22050;
  const data = renderPiano(440, rate);
  const rms = (from, to) => Math.sqrt(data.slice(from * rate, to * rate).reduce((sum, value) => sum + value * value, 0) / ((to - from) * rate));
  assert.ok(data.every(Number.isFinite));
  assert.ok(Math.max(...data.map(Math.abs)) <= 0.9001);
  assert.ok(rms(0.05, 0.15) > rms(1.0, 1.1) * 3, 'note decays');
  assert.ok(rms(2.0, 2.1) > 0.005, 'note rings out instead of clicking off');
});
