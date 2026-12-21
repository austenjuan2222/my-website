// 配色工作室的純邏輯：色彩轉換（sRGB ↔ OKLCH）、配色產生、對比、匯出。沒有 DOM，可在 node 測試。

export const MODES = [
  { id: 'random', label: '隨機' },
  { id: 'analogous', label: '類似色' },
  { id: 'complement', label: '互補' },
  { id: 'triad', label: '三角' },
  { id: 'split', label: '分割互補' },
  { id: 'mono', label: '單色' },
];

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeHex(str) {
  if (typeof str !== 'string') return null;
  let s = str.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(s)) s = s.split('').map(c => c + c).join('');
  return /^[0-9a-f]{6}$/.test(s) ? '#' + s : null;
}

export function hexToRgb(hex) {
  const h = normalizeHex(hex) || '#000000';
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
}

export function rgbToHex(rgb) {
  return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

const toLin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const fromLin = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255;

export function rgbToOklch(rgb) {
  const [r, g, b] = rgb.map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(A, B);
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h: c < 1e-4 ? 0 : h };
}

function oklchToLinear({ l, c, h }) {
  const hr = (h * Math.PI) / 180;
  const A = c * Math.cos(hr), B = c * Math.sin(hr);
  const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s_ = (l - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

const inGamut = lin => lin.every(v => v >= -1e-4 && v <= 1 + 1e-4);

// 超出 sRGB 時保留亮度與色相，二分搜尋降彩度
export function oklchToRgb(lch) {
  let { l, c, h } = lch;
  l = Math.max(0, Math.min(1, l));
  if (!inGamut(oklchToLinear({ l, c, h }))) {
    let lo = 0, hi = c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ l, c: mid, h }))) lo = mid; else hi = mid;
    }
    c = lo;
  }
  return oklchToLinear({ l, c, h }).map(v => Math.max(0, Math.min(255, Math.round(fromLin(Math.max(0, Math.min(1, v)))))));
}

const lchHex = lch => rgbToHex(oklchToRgb(lch));
const hexLch = hex => rgbToOklch(hexToRgb(hex));

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export function textOn(hex) {
  return contrast(hex, '#ffffff') >= contrast(hex, '#111111') ? '#ffffff' : '#111111';
}

export function grade(ratio) {
  return ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA 大字' : '不足';
}

const wrapH = h => ((h % 360) + 360) % 360;

function hueSet(mode, h0, n, rng) {
  const j = () => (rng() - 0.5) * 12;
  switch (mode) {
    case 'analogous': { const step = 16 + rng() * 14; return Array.from({ length: n }, (_, i) => h0 + (i - (n - 1) / 2) * step + j()); }
    case 'complement': return Array.from({ length: n }, (_, i) => h0 + (i % 2 ? 180 : 0) + j());
    case 'triad': return Array.from({ length: n }, (_, i) => h0 + (i % 3) * 120 + j());
    case 'split': return Array.from({ length: n }, (_, i) => h0 + [0, 150, 210][i % 3] + j());
    case 'mono': return Array.from({ length: n }, () => h0 + j() * 0.3);
    default: return Array.from({ length: n }, () => rng() * 360);
  }
}

// locked：與 count 等長的陣列，有值的位置保留原色
export function generate({ mode = 'random', count = 5, base = null, locked = [], rng = Math.random } = {}) {
  const n = Math.max(2, Math.min(7, count | 0));
  const keep = Array.from({ length: n }, (_, i) => normalizeHex(locked[i] || ''));
  const anchor = normalizeHex(base || '') || keep.find(Boolean);
  const h0 = anchor ? hexLch(anchor).h : rng() * 360;
  const cmax = mode === 'mono' ? 0.09 + rng() * 0.08 : 0.11 + rng() * 0.11;
  const top = 0.93 + rng() * 0.04, bottom = 0.22 + rng() * 0.1;
  // 色相隨機分配到各亮度，讓強色不總是落在同一格
  const hues = hueSet(mode, h0, n, rng);
  if (mode !== 'mono' && mode !== 'analogous') for (let i = hues.length - 1; i > 0; i--) { const k = Math.floor(rng() * (i + 1)); [hues[i], hues[k]] = [hues[k], hues[i]]; }
  const fresh = hues.map((h, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const l = top + (bottom - top) * t + (mode === 'mono' ? 0 : (rng() - 0.5) * 0.05);
    const c = cmax * Math.max(0.18, 1 - Math.abs(l - 0.62) * 1.6);
    return { l, c, h: wrapH(h) };
  });
  fresh.sort((a, b) => b.l - a.l);
  return keep.map((k, i) => k || lchHex(fresh[i]));
}

export function encode(hexes) {
  return hexes.map(h => normalizeHex(h).slice(1)).join('-');
}

export function decode(str) {
  if (typeof str !== 'string') return null;
  const parts = str.replace(/^#/, '').split('-').map(normalizeHex);
  if (parts.length < 2 || parts.length > 7 || parts.some(p => !p)) return null;
  return parts;
}

export const toCss = p => `:root {\n${p.map((h, i) => `  --color-${i + 1}: ${h};`).join('\n')}\n}`;
export const toTailwind = p => `// tailwind.config.js → theme.extend.colors\ncolors: {\n${p.map((h, i) => `  'brand-${i + 1}': '${h}',`).join('\n')}\n}`;
export const toJson = p => JSON.stringify(p, null, 2);

export function scale(hex) {
  const { c, h } = hexLch(hex);
  return Array.from({ length: 10 }, (_, i) => {
    const l = 0.97 - i * 0.085;
    return lchHex({ l, c: c * Math.max(0.25, 1 - Math.abs(l - 0.6) * 1.3), h });
  });
}

export function nameOf(hex) {
  const { l, c, h } = hexLch(hex);
  if (c < 0.03) return l > 0.96 ? '白' : l > 0.75 ? '淺灰' : l > 0.45 ? '灰' : l > 0.2 ? '深灰' : '黑';
  const fam = h >= 350 || h < 40 ? '紅' : h < 70 ? '橘' : h < 110 ? (l < 0.6 ? '橄欖' : '黃') : h < 165 ? '綠' : h < 215 ? '青' : h < 275 ? '藍' : h < 320 ? '紫' : '洋紅';
  return (l > 0.86 ? '淺' : l < 0.42 ? '深' : '') + fam;
}

// ── 從圖片取色：在 OKLab 空間做 k-means（k-means++ 初始化），回傳淺到深 ──
const oklab = (rgb) => { const { l, c, h } = rgbToOklch(rgb); const r = (h * Math.PI) / 180; return [l, c * Math.cos(r), c * Math.sin(r)]; };
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export function extractPalette(pixels, count = 5, rng = Math.random, maxSamples = 5000) {
  const total = Math.floor(pixels.length / 4);
  const step = Math.max(1, Math.floor(total / maxSamples));
  const pts = [], rgbs = [];
  for (let i = 0; i < total; i += step) {
    if (pixels[i * 4 + 3] < 128) continue;
    const rgb = [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]];
    rgbs.push(rgb); pts.push(oklab(rgb));
  }
  if (!pts.length) return [];
  const k = Math.min(count, pts.length);
  const cent = [pts[Math.floor(rng() * pts.length)]];
  while (cent.length < k) {
    const dist = pts.map((p) => Math.min(...cent.map((c) => d2(p, c))));
    const sum = dist.reduce((a, b) => a + b, 0);
    if (sum === 0) break;
    let r = rng() * sum, i = 0;
    while (i < dist.length - 1 && (r -= dist[i]) > 0) i++;
    cent.push(pts[i]);
  }
  let assign = new Array(pts.length).fill(0);
  for (let it = 0; it < 16; it++) {
    assign = pts.map((p) => { let best = 0, bd = Infinity; cent.forEach((c, j) => { const d = d2(p, c); if (d < bd) { bd = d; best = j; } }); return best; });
    const acc = cent.map(() => [0, 0, 0, 0]);
    pts.forEach((p, i) => { const a = acc[assign[i]]; a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; a[3]++; });
    acc.forEach((a, j) => { if (a[3]) cent[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  const sums = cent.map(() => [0, 0, 0, 0]);
  rgbs.forEach((c, i) => { const s = sums[assign[i]]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++; });
  const hexes = [...new Set(sums.filter((s) => s[3]).map((s) => rgbToHex([s[0] / s[3], s[1] / s[3], s[2] / s[3]])))];
  return hexes.sort((a, b) => hexLch(b).l - hexLch(a).l);
}

// ── 色覺模擬（Machado 2009，嚴重度 1.0，作用在線性 RGB） ──
export const CVD = [
  { id: 'none', label: '一般' },
  { id: 'protan', label: '紅色盲' },
  { id: 'deutan', label: '綠色盲' },
  { id: 'tritan', label: '藍色盲' },
];
const CVD_M = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export function simulateCvd(hex, type) {
  const m = CVD_M[type];
  if (!m) return normalizeHex(hex);
  const lin = hexToRgb(hex).map(toLin);
  return rgbToHex(m.map((row) => fromLin(Math.max(0, Math.min(1, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])))));
}

// ── 微調滑桿 ──
export const fromLch = (lch) => lchHex(lch);
export const RANGES = { l: [0, 1], c: [0, 0.37], h: [0, 360] };
export function trackGradient(lch, ch, stops = 13) {
  const [a, b] = RANGES[ch];
  const parts = Array.from({ length: stops }, (_, i) => {
    const t = i / (stops - 1);
    const hex = lchHex({ ...lch, [ch]: a + (b - a) * t });
    return `${hex} ${+(t * 100).toFixed(2)}%`;
  });
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}
