// 聲景混音台（SOUND SCAPE）純邏輯：聲音圖層、預設組合、分享碼、定時淡出。沒有 DOM、沒有 Web Audio。

export const LAYERS = [
  { id: 'rain', name: '雨', hint: '落在窗上的細雨', hue: 205 },
  { id: 'thunder', name: '遠雷', hint: '偶爾滾過的低沉雷聲', hue: 250 },
  { id: 'waves', name: '海浪', hint: '一來一回的浪', hue: 190 },
  { id: 'wind', name: '風', hint: '忽強忽弱的風', hue: 170 },
  { id: 'fire', name: '營火', hint: '木柴劈啪', hue: 22 },
  { id: 'stream', name: '溪流', hint: '石頭間的流水', hue: 160 },
  { id: 'birds', name: '鳥鳴', hint: '清晨的幾聲鳥叫', hue: 95 },
  { id: 'cafe', name: '咖啡廳', hint: '遠處的人聲與杯子', hue: 35 },
];
export const layerById = (id) => LAYERS.find((l) => l.id === id);

export const PRESETS = [
  { id: 'study', name: '雨夜書房', mix: { rain: 0.6, thunder: 0.25, fire: 0.3 } },
  { id: 'beach', name: '海邊午後', mix: { waves: 0.7, wind: 0.25, birds: 0.15 } },
  { id: 'camp', name: '森林營火', mix: { fire: 0.6, stream: 0.35, wind: 0.2, birds: 0.2 } },
  { id: 'cafe', name: '街角咖啡', mix: { cafe: 0.6, rain: 0.25 } },
];

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

// 只留認得的圖層、音量夾在 0~1、四捨五入到 0.05
export function normalize(mix) {
  const out = {};
  for (const l of LAYERS) {
    const v = Math.round(clamp01(mix?.[l.id]) * 20) / 20;
    if (v > 0) out[l.id] = v;
  }
  return out;
}

// 分享碼：每個圖層一個字元 0-9a-k（0~20 對應 0~1），例：rain=0.6 → 'c'
const DIGITS = '0123456789abcdefghijk';
export function encodeMix(mix) {
  const m = normalize(mix);
  return LAYERS.map((l) => DIGITS[Math.round((m[l.id] || 0) * 20)]).join('');
}
export function decodeMix(code) {
  const s = String(code || '').toLowerCase();
  if (!/^[0-9a-k]+$/.test(s) || s.length !== LAYERS.length) return null;
  const mix = {};
  LAYERS.forEach((l, i) => { const v = DIGITS.indexOf(s[i]) / 20; if (v > 0) mix[l.id] = v; });
  return mix;
}

// 定時：剩餘秒數；最後 60 秒線性淡出，回傳總音量倍率
export function fadeGain(endAt, now, fade = 60) {
  if (!Number.isFinite(endAt)) return 1;
  const left = (endAt - now) / 1000;
  if (left <= 0) return 0;
  return left >= fade ? 1 : left / fade;
}

// 人耳對音量是對數感受：滑桿 0~1 轉成實際增益
export const perceptual = (v) => (v <= 0 ? 0 : Math.pow(clamp01(v), 2));

export function isEmpty(mix) {
  return Object.keys(normalize(mix)).length === 0;
}

export function presetMatch(mix) {
  const code = encodeMix(mix);
  return PRESETS.find((p) => encodeMix(p.mix) === code)?.id || null;
}
