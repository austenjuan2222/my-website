// 本機音檔分析：只讀使用者選取的檔案，不發出網路請求。
// 純函式可在本機 Node 測試；decodeAudioFile 只在瀏覽器呼叫。

const FRAME_SECONDS = 0.02;
const LOWPASS_HZ = 180;
const MIN_BPM = 70;
const MAX_BPM = 180;
const LOCAL_HIT_WINDOW = 0.19;
export const LEAD_IN = 1.6;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const frameIndex = (time, frameRate, length) =>
  clamp(Math.round(time * frameRate), 0, Math.max(0, length - 1));

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  return sorted[clamp(Math.floor((sorted.length - 1) * ratio), 0, sorted.length - 1)];
}

// 20ms frames: total RMS, low-band RMS and high-band RMS. Sampling inside each
// frame keeps a several-minute file linear and cheap enough for a phone.
export function createEnvelope(samples, sampleRate) {
  const frame = Math.max(1, Math.round(sampleRate * FRAME_SECONDS));
  const stride = Math.max(1, Math.floor(frame / 48));
  const count = Math.ceil(samples.length / frame);
  const rms = new Float32Array(count);
  const low = new Float32Array(count);
  const high = new Float32Array(count);
  const coefficient = 1 - Math.exp(-2 * Math.PI * LOWPASS_HZ / sampleRate);
  let lowPass = 0;

  for (let block = 0; block < count; block++) {
    const start = block * frame;
    const end = Math.min(start + frame, samples.length);
    let sum = 0;
    let lowSum = 0;
    let highSum = 0;
    let n = 0;
    for (let i = start; i < end; i += stride) {
      const value = samples[i];
      lowPass += coefficient * (value - lowPass);
      const highPart = value - lowPass;
      sum += value * value;
      lowSum += lowPass * lowPass;
      highSum += highPart * highPart;
      n++;
    }
    if (n) {
      rms[block] = Math.sqrt(sum / n);
      low[block] = Math.sqrt(lowSum / n);
      high[block] = Math.sqrt(highSum / n);
    }
  }
  return { rms, low, high, frameRate: sampleRate / frame, frame };
}

function onsetEnvelope({ rms, high }) {
  const onset = new Float32Array(rms.length);
  for (let i = 1; i < rms.length; i++) {
    const total = Math.max(0, rms[i] - rms[i - 1]);
    const transient = Math.max(0, high[i] - high[i - 1]);
    onset[i] = transient * 1.25 + total * 0.75;
  }
  return onset;
}

function normalizedCorrelation(onset, lag) {
  let dot = 0;
  let left = 0;
  let right = 0;
  for (let i = lag; i < onset.length; i++) {
    dot += onset[i] * onset[i - lag];
    left += onset[i] * onset[i];
    right += onset[i - lag] * onset[i - lag];
  }
  return dot / Math.sqrt(left * right + 1e-12);
}

export function detectTempo(onset, frameRate) {
  if (onset.length < 24) return { bpm: 120, confidence: 0, lag: frameRate / 2, offset: 0 };
  const minLag = Math.max(2, Math.round(frameRate * 60 / MAX_BPM));
  const maxLag = Math.min(onset.length - 2, Math.round(frameRate * 60 / MIN_BPM));
  let best = { score: -1, lag: Math.round(frameRate / 2) };

  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = normalizedCorrelation(onset, lag);
    const double = lag * 2;
    if (double <= maxLag) score += 0.35 * normalizedCorrelation(onset, double);
    if (score > best.score) best = { score, lag };
  }

  const lag = best.lag;
  let offset = 0;
  let bestOffset = -1;
  for (let candidate = 0; candidate < lag; candidate++) {
    let sum = 0;
    for (let i = candidate; i < onset.length; i += lag) {
      sum += Math.max(onset[i - 1] || 0, onset[i] || 0, onset[i + 1] || 0);
    }
    if (sum > bestOffset) {
      bestOffset = sum;
      offset = candidate;
    }
  }
  return {
    bpm: 60 * frameRate / lag,
    confidence: clamp(best.score, 0, 1),
    lag,
    offset,
  };
}

export function buildChart({ rms, high, onset, frameRate, lag, offset }, trackDuration) {
  const beats = [];
  for (let beat = 0, time = offset / frameRate; time < trackDuration - 0.55; beat++, time += lag / frameRate) {
    if (time >= LEAD_IN) beats.push({ time, beat });
  }
  if (!beats.length) return [];

  const strengthAt = time => {
    const index = frameIndex(time, frameRate, onset.length);
    let strength = 0;
    for (let step = -3; step <= 3; step++) strength = Math.max(strength, onset[index + step] || 0);
    return strength;
  };
  const strengths = beats.map(note => strengthAt(note.time));
  const peak = strengths.reduce((max, value) => Math.max(max, value), 0);
  const threshold = Math.max(0.004, percentile(strengths, 0.1));
  let candidates = beats
    .map((note, index) => ({ ...note, strength: strengths[index] }))
    .filter(note => note.strength >= threshold || note.strength >= peak * 0.35);
  if (candidates.length < 4) {
    candidates = beats
      .map((note, index) => ({ ...note, strength: strengths[index] }))
      .sort((a, b) => b.strength - a.strength)
      .slice(0, Math.min(4, beats.length))
      .sort((a, b) => a.time - b.time);
  }

  const beatInterval = lag / frameRate;
  const freeAt = [0, 0, 0, 0];
  const chart = [];
  let previousLane = -1;
  let lastLongBeat = -99;

  for (const note of candidates) {
    const index = frameIndex(note.time, frameRate, rms.length);
    const energy = rms[index] || 0;
    const bright = high[index] / (energy + 1e-6);
    let lane = (Math.floor(clamp(bright, 0, 0.999) * 4) + note.beat + Math.floor(note.strength * 1000)) % 4;
    if (lane === previousLane) lane = (lane + 1) % 4;

    const holdWindow = Math.round(Math.min(0.9, Math.max(0.4, beatInterval)) * frameRate);
    const window = [];
    for (let step = 0; step <= holdWindow; step++) window.push(rms[index + step] || 0);
    const floor = percentile(window, 0.3);
    let sustain = 0;
    for (let step = 1; step <= holdWindow; step++) {
      if ((rms[index + step] || 0) < floor * 0.7) break;
      sustain = step / frameRate;
    }

    let duration = 0;
    if (note.beat - lastLongBeat >= 8 && floor > 0.02) {
      const wanted = beatInterval >= 0.68 ? 0.75 : 0.375;
      if (sustain >= wanted * 0.9) duration = wanted;
    }

    let chosen = -1;
    for (let attempt = 0; attempt < 4; attempt++) {
      const candidate = (lane + attempt) % 4;
      if (note.time >= freeAt[candidate] - 0.02) {
        chosen = candidate;
        break;
      }
    }
    if (chosen < 0 || note.time + duration + LOCAL_HIT_WINDOW >= trackDuration - 0.05) continue;

    const time = Math.round(note.time * 1000) / 1000;
    chart.push(duration ? [time, chosen, duration] : [time, chosen]);
    freeAt[chosen] = note.time + duration + 0.12;
    previousLane = chosen;
    if (duration) lastLongBeat = note.beat;
  }
  return chart;
}

export function analyzeSamples(samples, sampleRate) {
  const duration = samples.length / sampleRate;
  const envelope = createEnvelope(samples, sampleRate);
  const onset = onsetEnvelope(envelope);
  let sum = 0;
  let max = 0;
  for (const value of envelope.rms) {
    sum += value;
    if (value > max) max = value;
  }
  const meanRms = envelope.rms.length ? sum / envelope.rms.length : 0;
  const silent = max < 0.012 || meanRms < 0.002;
  const tempo = detectTempo(onset, envelope.frameRate);
  const chart = silent || duration < 4
    ? []
    : buildChart({ ...envelope, onset, ...tempo }, duration);
  return {
    chart,
    bpm: tempo.bpm,
    confidence: tempo.confidence,
    duration,
    meanRms,
    maxRms: max,
    silent,
    frames: envelope.rms.length,
  };
}

export function chartFingerprint(chart) {
  const text = JSON.stringify(chart);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function monoChannel(buffer) {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const mono = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) mono[i] = (left[i] + right[i]) * 0.5;
  return mono;
}

export async function decodeAudioFile(file, onStatus) {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context) throw new Error('瀏覽器不支援本機音檔解碼。');
  const context = new Context();
  try {
    onStatus?.('正在解碼音檔…');
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    onStatus?.('正在分析節拍與瞬態…');
    await new Promise(resolve => setTimeout(resolve, 0));
    const result = analyzeSamples(monoChannel(buffer), buffer.sampleRate);
    return {
      ...result,
      duration: buffer.duration || result.duration,
      name: file.name,
      size: file.size,
    };
  } finally {
    try { await context.close(); } catch { /* A closed context is fine. */ }
  }
}
