// 截圖工作台的純邏輯：版面、比例、裁切換算、復原堆疊（無 DOM，可在 node 測試）
export const MAX_EDGE = 8192;

export const RATIOS = {
  auto: null,
  '16:9': { r: 16 / 9 },
  '1:1': { r: 1 },
  '4:5': { r: 4 / 5 },
  '9:16': { r: 9 / 16 },
  og: { w: 1200, h: 630 },
};

export function classifyDevice(w, h) {
  return h / w >= 1.3 ? 'phone' : 'desktop';
}

export function fitRect(srcW, srcH, boxW, boxH) {
  const s = Math.min(boxW / srcW, boxH / srcH);
  const w = srcW * s, h = srcH * s;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

export const chromeHeight = (w) => Math.round(Math.max(28, Math.min(64, w * 0.035)));
export const bezelSize = (w) => Math.round(Math.max(8, w * 0.045));

export function gridCols(n, cols) {
  if (cols !== 'auto' && cols != null) return Math.max(1, Math.min(n, Math.round(+cols) || 1));
  if (n <= 3) return n;
  if (n === 4) return 2;
  if (n <= 9) return 3;
  return 4;
}

// 拼圖：每列等高、左右對齊；最後一列不放大、置中
function arrangeGrid(images, frame, cols) {
  const items = images.map((im, index) => {
    const browser = frame === 'browser' || (frame === 'auto' && im.kind === 'desktop');
    const bz = frame === 'auto' && im.kind === 'phone' ? bezelSize(im.w) : 0;
    const ch = browser && !bz ? chromeHeight(im.w) : 0;
    const ow = im.w + bz * 2, oh = im.h + ch + bz * 2;
    return { im, index, bz, ch, ow, oh, aspect: ow / oh };
  });
  const n = items.length, c = gridCols(n, cols);
  const widths = items.map((i) => i.ow).sort((a, b) => a - b);
  const Wt = Math.min(7000, Math.max(1200, widths[Math.floor(widths.length / 2)] * c));
  const gap = Wt * 0.025;
  const slots = [];
  let y = 0, prevH = Infinity;
  for (let r = 0; r * c < n; r++) {
    const row = items.slice(r * c, r * c + c);
    let hr = (Wt - gap * (row.length - 1)) / row.reduce((a, i) => a + i.aspect, 0);
    if (r > 0 && hr > prevH) hr = prevH;
    const rowW = row.reduce((a, i) => a + i.aspect * hr, 0) + gap * (row.length - 1);
    let x = (Wt - rowW) / 2;
    for (const it of row) {
      const k = hr / it.oh, w = it.ow * k;
      const slot = { x: x + it.bz * k, y: y + it.bz * k, w: it.im.w * k, h: it.im.h * k, kind: it.im.kind, index: it.index, chrome: it.ch * k };
      if (it.bz) slot.bezel = it.bz * k;
      slots.push(slot);
      x += w + gap;
    }
    y += hr + gap; prevH = hr;
  }
  return { W: Wt, H: y - gap, slots };
}

// 把內容（數個方塊）擺好，回傳內容框尺寸與相對位置
function arrangeContent(images, mode, frame, cols) {
  const framed = frame !== 'none';
  if (mode === 'grid') return arrangeGrid(images, frame, cols);
  if (mode === 'duo') {
    const di = images.findIndex((i) => i.kind === 'desktop');
    const pi = images.findIndex((i) => i.kind === 'phone');
    if (di >= 0 && pi >= 0) {
      const D = images[di], P = images[pi];
      const chrome = framed ? chromeHeight(D.w) : 0;
      const dOuterH = D.h + chrome;
      // 手機高度約桌機框的 78%，最多不超過原圖
      const ph = Math.min(P.h * 3, dOuterH * 0.78);
      const pw = P.w * (ph / P.h);
      const bz = framed ? bezelSize(pw) : 0;
      const pOuterW = pw + bz * 2, pOuterH = ph + bz * 2;
      const px = D.w - pOuterW * 0.65;
      const py = dOuterH - pOuterH * 0.88;
      const W = Math.max(D.w, px + pOuterW);
      const H = Math.max(dOuterH, py + pOuterH);
      const slots = [
        { x: 0, y: 0, w: D.w, h: D.h, kind: 'desktop', index: di, chrome },
        { x: px + bz, y: py + bz, w: pw, h: ph, kind: 'phone', index: pi, chrome: 0, bezel: bz },
      ];
      return { W, H, slots };
    }
    const only = images[di >= 0 ? di : Math.max(pi, 0)];
    const idx = images.indexOf(only);
    return single(only, idx, framed, true);
  }
  return single(images[0], 0, frame === 'browser' || (frame === 'auto' && images[0].kind === 'desktop'), frame === 'auto');
}

function single(img, index, browser, deviceAware) {
  if (img.kind === 'phone' && deviceAware) {
    const bz = bezelSize(img.w);
    return { W: img.w + bz * 2, H: img.h + bz * 2, slots: [{ x: bz, y: bz, w: img.w, h: img.h, kind: 'phone', index, chrome: 0, bezel: bz }] };
  }
  const chrome = browser ? chromeHeight(img.w) : 0;
  return { W: img.w, H: img.h + chrome, slots: [{ x: 0, y: 0, w: img.w, h: img.h, kind: img.kind, index, chrome }] };
}

export function computeLayout({ images, mode = 'single', ratio = 'auto', padding = 64, frame = 'none', caption = '', cols = 'auto' }) {
  const c = arrangeContent(images, mode, frame, cols);
  const capH = caption ? Math.round(Math.max(44, c.W * 0.07)) : 0;
  // 先算自動尺寸
  let W = c.W + padding * 2, H = c.H + padding * 2 + capH;
  let scale = 1;
  const R = RATIOS[ratio];
  if (R && R.w) {
    scale = Math.min((R.w - padding * 2) / c.W, (R.h - padding * 2 - capH) / c.H);
    W = R.w; H = R.h;
  } else if (R && R.r) {
    if (W / H < R.r) W = H * R.r; else H = W / R.r;
  }
  // 邊長上限
  let k = 1;
  if (Math.max(W, H) > MAX_EDGE) k = MAX_EDGE / Math.max(W, H);
  const s = scale * k;
  const cw = c.W * s, ch = c.H * s, cap = capH * (R && R.w ? 1 : k);
  const ox = (W * (R && R.w ? 1 : k) - cw) / 2;
  const oy = (H * (R && R.w ? 1 : k) - ch - cap) / 2;
  const fw = R && R.w ? W : W * k, fh = R && R.w ? H : H * k;
  const round = (n) => Math.round(n * 100) / 100;
  const slots = c.slots.map((sl) => {
    const out = { x: round(ox + sl.x * s), y: round(oy + sl.y * s), w: round(sl.w * s), h: round(sl.h * s), kind: sl.kind, index: sl.index, chrome: round(sl.chrome * s) };
    if (sl.bezel) out.bezel = round(sl.bezel * s);
    return out;
  });
  const out = { width: Math.round(fw), height: Math.round(fh), slots, scale: s, mode };
  if (capH) { out.captionY = round(oy + ch + cap / 2); out.captionSize = round(cap * 0.46); }
  return out;
}

// 畫布上的裁切框 → 原圖來源矩形；太小回傳 null
export function cropToSource(rect, slot, src) {
  const ix = slot.x, iy = slot.y + (slot.chrome || 0);
  const x1 = Math.max(rect.x, ix), y1 = Math.max(rect.y, iy);
  const x2 = Math.min(rect.x + rect.w, ix + slot.w), y2 = Math.min(rect.y + rect.h, iy + slot.h);
  if (x2 - x1 < 4 || y2 - y1 < 4) return null;
  const k = src.sw / slot.w;
  const r = (n) => Math.round(n);
  return { sx: r(src.sx + (x1 - ix) * k), sy: r(src.sy + (y1 - iy) * k), sw: r((x2 - x1) * k), sh: r((y2 - y1) * k) };
}

export function createHistory(initial, limit = 100) {
  let stack = [structuredClone(initial)], i = 0;
  return {
    current: () => structuredClone(stack[i]),
    push(state) {
      stack = stack.slice(0, i + 1);
      stack.push(structuredClone(state));
      if (stack.length > limit) stack.shift();
      i = stack.length - 1;
    },
    undo() { if (i > 0) i--; return structuredClone(stack[i]); },
    redo() { if (i < stack.length - 1) i++; return structuredClone(stack[i]); },
    canUndo: () => i > 0,
    canRedo: () => i < stack.length - 1,
  };
}

// 從截圖像素（RGBA）抓最鮮豔的主色，做成同色系漸層；灰階或空資料回傳中性深灰
export function hslHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
export function autoPalette(data) {
  const bins = new Float64Array(36), vx = new Float64Array(36), vy = new Float64Array(36);
  let count = 0, weight = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    count++;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    if (!d || l < 0.12 || l > 0.9) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    if (s < 0.25) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const bin = Math.floor(h / 10) % 36, w = s;
    bins[bin] += w; vx[bin] += Math.cos(h * Math.PI / 180) * w; vy[bin] += Math.sin(h * Math.PI / 180) * w; weight += 1;
  }
  if (!count || weight / count < 0.04) return ['#3b3946', '#16151d'];
  let best = 0; for (let i = 1; i < 36; i++) if (bins[i] > bins[best]) best = i;
  const h = (Math.atan2(vy[best], vx[best]) * 180 / Math.PI + 360) % 360;
  return [hslHex(h, 72, 62), hslHex(h + 35, 62, 36)];
}
