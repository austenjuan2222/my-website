import { CHART, TRACK } from './pulse-tiles-chart.js?v=holds';

export const HIT_WINDOW = 0.19;
const PERFECT_WINDOW = 0.085;
const RELEASE_GRACE = 0.07;

export function makeRound(kind, audioDuration = TRACK.duration) {
  const start = kind === 'trial' ? TRACK.previewStart : 0;
  const end = Math.min(audioDuration, kind === 'trial' ? TRACK.previewEnd : TRACK.duration);
  const notes = CHART.filter(([time, , duration = 0]) => time >= start + 1 && time + duration + HIT_WINDOW < end)
    .map(([time, lane, duration = 0]) => ({ time, lane, duration, result: null }));
  return { start, end, notes, holds: new Map(), cursor: 0, perfect: 0, good: 0, mistakes: 0, missed: 0, combo: 0, best: 0 };
}

function award(round, note, result) {
  note.result = result;
  round[result]++;
  round.combo++;
  round.best = Math.max(round.best, round.combo);
}

function completeHold(round, note) {
  round.holds.delete(note.lane);
  award(round, note, note.judgment);
}

export function advance(round, time) {
  for (const note of round.holds.values()) {
    if (time >= note.time + note.duration) completeHold(round, note);
  }
  while (round.cursor < round.notes.length && round.notes[round.cursor].time < time - HIT_WINDOW) {
    const note = round.notes[round.cursor++];
    if (note.result) continue;
    note.result = 'missed';
    round.missed++;
    round.combo = 0;
  }
}

export function strike(round, lane, time) {
  advance(round, time);
  let closest;
  let difference = HIT_WINDOW;
  for (let index = round.cursor; index < round.notes.length; index++) {
    const note = round.notes[index];
    if (note.time > time + HIT_WINDOW) break;
    const gap = Math.abs(note.time - time);
    if (!note.result && note.lane === lane && gap <= difference) {
      closest = note;
      difference = gap;
    }
  }
  if (!closest) {
    round.mistakes++;
    round.combo = 0;
    return 'miss';
  }
  const result = difference <= PERFECT_WINDOW ? 'perfect' : 'good';
  if (closest.duration) {
    closest.result = 'holding';
    closest.judgment = result;
    round.holds.set(lane, closest);
    return 'hold';
  }
  award(round, closest, result);
  return result;
}

export function release(round, lane, time) {
  const note = round.holds.get(lane);
  if (!note) return;
  if (time >= note.time + note.duration - RELEASE_GRACE) {
    completeHold(round, note);
    return note.result;
  }
  round.holds.delete(lane);
  note.result = 'missed';
  round.missed++;
  round.combo = 0;
  return 'early';
}
