// 極光琴的純函式：音階、頻率、配色、循環排程、流場（可在 node 測）
export const SCALES = [
  { id: 'aurora', name: '極光', steps: [0, 2, 4, 7, 9], root: 50, wave: 'triangle',
    palette: { hue: 150, spread: 150, bg: '#03060d' } },
  { id: 'abyss', name: '深海', steps: [0, 3, 5, 7, 10], root: 45, wave: 'sine',
    palette: { hue: 190, spread: 70, bg: '#01040b' } },
  { id: 'dusk', name: '夕燒', steps: [0, 2, 4, 6, 7, 11], root: 52, wave: 'sawtooth',
    palette: { hue: 330, spread: 75, bg: '#0b0408' } },
  { id: 'mist', name: '霧', steps: [0, 1, 5, 7, 8], root: 48, wave: 'sine',
    palette: { hue: 230, spread: 40, bg: '#05060a' } },
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// y01：0＝畫面頂端（最高音），1＝底部（最低音 = root）
export function pitchAt(y01, mood, octaves = 3) {
  const n = mood.steps.length * octaves;
  const index = Math.min(n - 1, Math.floor((1 - clamp01(y01)) * n));
  const oct = Math.floor(index / mood.steps.length);
  return { midi: mood.root + oct * 12 + mood.steps[index % mood.steps.length], index };
}

export const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function hueFor(index, mood, total = 15) {
  const h = mood.palette.hue + (index / Math.max(1, total - 1) - 0.5) * mood.palette.spread;
  return ((h % 360) + 360) % 360;
}

// 回傳相位落在 (prev, phase] 之間的事件；phase 跨過一圈時分兩段
export function loopDue(events, prev, phase, len = 1) {
  if (phase === prev) return [];
  if (phase > prev) return events.filter((e) => e.t > prev && e.t <= phase);
  return events.filter((e) => e.t > prev || e.t <= phase).filter((e) => e.t < len);
}

export function quantize(t, len, grid) {
  const step = len / grid;
  const q = Math.round(t / step) * step;
  return q >= len - 1e-9 ? 0 : q;
}

// 便宜的平滑 2D 雜訊＋旋度，給粒子流場
function noise(x, y, t) {
  return Math.sin(x * 1.7 + t * 0.6) * Math.cos(y * 1.3 - t * 0.4)
    + 0.5 * Math.sin((x + y) * 2.3 - t * 0.9) + 0.25 * Math.cos(x * 3.1 - y * 2.7 + t * 1.3);
}
export function curl(x, y, t, e = 0.01) {
  const dx = (noise(x, y + e, t) - noise(x, y - e, t)) / (2 * e);
  const dy = (noise(x + e, y, t) - noise(x - e, y, t)) / (2 * e);
  return [dx, -dy];
}

// 超過上限時要丟掉幾顆（最舊的）
export const capParticles = (n, max) => Math.max(0, n - max);

// 旋律分享：版本 1 位元組＋情緒 1 位元組＋每個音 2 位元組（t 6 bit、idx 5 bit、x 4 bit），base64url
export function encodeLoop(mood, events) {
  const list = events.slice(-160);
  const bytes = new Uint8Array(2 + list.length * 2);
  bytes[0] = 1; bytes[1] = mood;
  list.forEach((e, i) => {
    const t = Math.min(63, Math.max(0, Math.floor(e.t * 64)));
    const idx = Math.min(31, Math.max(0, e.idx | 0));
    const x = Math.min(15, Math.max(0, Math.round(e.x * 15)));
    const v = (t << 9) | (idx << 4) | x;
    bytes[2 + i * 2] = v >> 8; bytes[3 + i * 2] = v & 255;
  });
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeLoop(code, moods = 4) {
  if (!code || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
  let raw;
  try { raw = atob(code.replace(/-/g, '+').replace(/_/g, '/')); } catch { return null; }
  if (raw.length < 2 || raw.charCodeAt(0) !== 1 || (raw.length - 2) % 2) return null;
  const mood = raw.charCodeAt(1);
  if (mood >= moods) return null;
  const events = [];
  for (let i = 2; i < raw.length; i += 2) {
    const v = (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1);
    events.push({ t: ((v >> 9) + 0.5) / 64, idx: (v >> 4) & 31, x: (v & 15) / 15 });
  }
  return { mood, events };
}
