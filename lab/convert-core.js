// 圖檔轉換的純邏輯：檔名、輸出格式判斷、大小顯示。不碰 DOM，方便 node:test 直接測。

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

// 換成輸出格式的副檔名；沒有副檔名就補上，沒有檔名就用 image
export function outputName(original, mime) {
  const name = String(original ?? '');
  const slash = name.lastIndexOf('/');
  const dot = name.lastIndexOf('.');
  const hasExt = dot > 0 && dot > slash;
  const base = (hasExt ? name.slice(0, dot) : name) || 'image';
  return `${base}.${EXT[mime] || 'png'}`;
}

// canvas.toDataURL 不支援要求的格式時會退回 PNG，這裡判斷是否要提示使用者
export function pickMime(requested, dataUrl) {
  const m = typeof dataUrl === 'string' ? /^data:([^;,]+)[;,]/.exec(dataUrl) : null;
  if (!m) return { mime: 'image/png', fallback: true };
  const actual = m[1];
  return { mime: actual, fallback: actual !== requested };
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
