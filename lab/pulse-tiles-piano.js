// 鋼琴按鍵音：用加法合成預先算好每個音的波形，不需下載音色檔。
// 模型：琴弦泛音帶輕微不和諧（inharmonicity）、高泛音衰減較快、
// 兩段式衰減（先快後慢）、雙弦微走音產生拍音，再加極短的擊槌噪音。

const A4 = 440;
export const noteFrequency = midi => A4 * 2 ** ((midi - 69) / 12);

export function renderPiano(frequency, rate = 44100, seconds = 2.6) {
  const length = Math.floor(rate * seconds);
  const out = new Float32Array(length);
  const inharmonic = 0.00035;
  const pitch = Math.log2(frequency / 261.63);
  const slow = Math.max(0.6, 2.2 - pitch * 0.55);
  const fast = slow * 0.16;
  const partials = Math.max(4, Math.min(12, Math.floor(7000 / frequency)));
  const detune = [1, 1.0009];

  for (let n = 1; n <= partials; n++) {
    const base = n * frequency * Math.sqrt(1 + inharmonic * n * n);
    if (base > rate / 2.2) break;
    const amplitude = (n === 1 ? 1 : 0.62 / n ** 1.15) * (n === 2 ? 1.25 : 1);
    const damp = 1 + (n - 1) * 0.55;
    const k1 = Math.exp(-damp / fast / rate);
    const k2 = Math.exp(-damp / slow / rate);
    for (const ratio of detune) {
      // 正弦遞迴：y[n] = 2cos(w)·y[n-1] − y[n-2]，比逐點 Math.sin 快很多。
      const w = 2 * Math.PI * base * ratio / rate;
      const phase = n * 0.7 + ratio;
      const c = 2 * Math.cos(w);
      let previous = Math.sin(phase - w);
      let current = Math.sin(phase);
      let e1 = 0.68 * amplitude * 0.5;
      let e2 = 0.32 * amplitude * 0.5;
      for (let i = 0; i < length; i++) {
        out[i] += (e1 + e2) * current;
        const next = c * current - previous;
        previous = current;
        current = next;
        e1 *= k1;
        e2 *= k2;
      }
    }
  }

  let seed = Math.round(frequency * 13) >>> 0;
  let lowpass = 0;
  const hammer = Math.floor(rate * 0.018);
  for (let i = 0; i < hammer; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    lowpass += 0.25 * ((seed / 4294967296) * 2 - 1 - lowpass);
    out[i] += lowpass * 0.18 * Math.exp(-i / (rate * 0.004));
  }

  const attack = Math.floor(rate * 0.003);
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  const tail = Math.floor(rate * 0.25);
  for (let i = 0; i < tail; i++) out[length - 1 - i] *= i / tail;

  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0) for (let i = 0; i < length; i++) out[i] *= 0.9 / peak;
  return out;
}

// 每軌一個音，加上低八度根音讓長按聽起來更飽滿。
export function createPiano(context, midiNotes) {
  const cache = new Map();
  const buffer = midi => {
    if (!cache.has(midi)) {
      const data = renderPiano(noteFrequency(midi), context.sampleRate);
      const audioBuffer = context.createBuffer(1, data.length, context.sampleRate);
      audioBuffer.copyToChannel(data, 0);
      cache.set(midi, audioBuffer);
    }
    return cache.get(midi);
  };
  const output = context.createGain();
  output.gain.value = 0.5;
  output.connect(context.destination);

  return {
    warm(notes = midiNotes) { notes.forEach(buffer); },
    play(lane, long) {
      const now = context.currentTime;
      const gain = context.createGain();
      gain.gain.value = long ? 0.85 : 0.75;
      gain.connect(output);
      const sources = [midiNotes[lane]].concat(long ? [midiNotes[lane] - 12] : []).map((midi, index) => {
        const source = context.createBufferSource();
        source.buffer = buffer(midi);
        const level = context.createGain();
        level.gain.value = index ? 0.45 : 1;
        source.connect(level).connect(gain);
        source.start(now);
        return source;
      });
      return {
        stop(fade = 0.12) {
          const at = context.currentTime;
          gain.gain.cancelScheduledValues(at);
          gain.gain.setValueAtTime(gain.gain.value, at);
          gain.gain.setTargetAtTime(0.0001, at, fade / 3);
          for (const source of sources) {
            try { source.stop(at + fade + 0.05); } catch { /* already stopped */ }
          }
        },
      };
    },
  };
}
