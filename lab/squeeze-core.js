// 圖片壓縮（SQUEEZE）純邏輯：縮放尺寸、檔名、大小顯示、省下比例。沒有 DOM。

export const FORMATS = [
  { id: 'webp', mime: 'image/webp', ext: 'webp', name: 'WebP', lossy: true },
  { id: 'jpeg', mime: 'image/jpeg', ext: 'jpg', name: 'JPEG', lossy: true },
  { id: 'png', mime: 'image/png', ext: 'png', name: 'PNG', lossy: false },
];
export const formatById = (id) => FORMATS.find((f) => f.id === id) || FORMATS[0];
export const SIZES = [0, 3840, 2560, 1920, 1280, 1080, 800];

// 等比縮到長邊不超過 max（0 = 原尺寸；不會放大）
export function fit(w, h, max) {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  if (!max || Math.max(w, h) <= max) return { w: Math.round(w), h: Math.round(h) };
  const k = max / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export function fmtBytes(n) {
  if (!(n >= 0)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1048576).toFixed(n < 10485760 ? 2 : 1)} MB`;
}

// 省下多少（負數代表變大了）
export function saved(before, after) {
  if (!(before > 0) || !(after >= 0)) return 0;
  return Math.round((1 - after / before) * 100);
}

// photo.HEIC.jpeg → photo-HEIC.webp；去掉不能用在檔名的字
export function outName(name, fmt) {
  const base = String(name || 'image').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\.+/g, '-').trim() || 'image';
  return `${base}.${formatById(fmt).ext}`;
}

// 0~100 的品質滑桿 → toBlob 的 0~1
export const q01 = (q) => Math.min(1, Math.max(0.05, (Number(q) || 0) / 100));

// 檔案太大時提醒（瀏覽器記憶體）：超過 40MB 或 8000 萬像素
export function tooBig(bytes, w, h) {
  return bytes > 40 * 1048576 || w * h > 80e6;
}
