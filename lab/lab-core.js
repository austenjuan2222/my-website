// 作品實驗室的純函式：幾何、捲動換算、亂碼標題（瀏覽器與 node 測試共用）
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const wrap = (x, span) => ((((x + span / 2) % span) + span) % span) - span / 2;

// uX：卡片中心離畫面中心的距離（以視窗寬度為單位）
export function cardBounds(uX, H, mobile) {
  const k = mobile ? 1.6 : 1, d = Math.abs(uX) * k;
  const top = H * ((mobile ? 0.26 : 0.217) - 0.03 * smoothstep(0.30, 0.45, d));
  const bottom = H * ((mobile ? 0.60 : 0.659) - 0.135 * smoothstep(0.12, 0.39, d));
  return { top, bottom };
}

export function centerIndex(xs) {
  let best = -1, min = Infinity;
  xs.forEach((x, i) => { if (Math.abs(x) < min) { min = Math.abs(x); best = i; } });
  return best;
}

export const ease = (pos, target, dt) => pos + (target - pos) * (1 - (1 - 0.12) ** (dt * 30));

const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const block = (rand, n) => Array.from({ length: n }, () => CH[Math.floor(rand() * CH.length) % CH.length]).join('');
export const randomCode = rand => block(rand, 2 + (rand() < 0.5 ? 0 : 1)) + ' ' + block(rand, 3 + (rand() < 0.5 ? 0 : 1));

export const progressToPos = (p, count) => Math.min(1, Math.max(0, p)) * (count - 1);

// 滾輪（任一軸）→ 目標位置的增量；手機 ×2
export const wheelDelta = (dy, dx, mobile) => (Math.abs(dy) >= Math.abs(dx) ? dy : dx) * 0.00042 * (mobile ? 2 : 1);

// LIST/GRID：第 i 張卡在置中 5×2 格裡的矩形（CSS 像素），卡寬 .13W、比例 .68
export function gridRect(i, W, H, count = 8) {
  const gx = 0.012 * W, gy = 0.03 * H, wMax = (W < 760 ? .22 : .13) * W;
  // 作品變多時多開幾欄，讓卡片不要被高度擠得太小（寬度要放得下；同樣大小時欄數少的優先）
  let columns = W < 760 ? 3 : 5, w = 0;
  for (const c of W < 760 ? [3, 4, 5] : [5, 6, 7, 8]) {
    const r = Math.ceil(count / c);
    const cw = Math.min(wMax, .68 * (H * .68 - (r - 1) * gy) / r);
    if (c > (W < 760 ? 3 : 5) && c * cw + (c - 1) * gx > .94 * W) continue;
    if (cw > w + 0.5) { w = cw; columns = c; }
  }
  const rows = Math.ceil(count / columns), h = w / .68;
  const col = i % columns, row = Math.floor(i / columns);
  const x0 = (W - (columns * w + (columns - 1) * gx)) / 2, y0 = (H - (rows * h + (rows - 1) * gy)) / 2;
  return { x: x0 + col * (w + gx), y: y0 + row * (h + gy), w, h };
}

// 點十字：往前跳 3–6 張
export const crossJump = rand => 3 + Math.min(3, Math.floor(rand() * 4));

// LIST/GRID 進度的逼近
export const gridEase = (p, target, dt) => p + (target - p) * (1 - 0.88 ** (dt * 60));

// 最新消息：只收 http(s) 連結與字串標題，最多 max 則，日期壞掉就給空字串
export function pickNews(items, max = 3) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const item of items) {
    if (out.length >= max) break;
    if (!item || typeof item.title !== 'string' || !item.title.trim() || typeof item.link !== 'string') continue;
    let url; try { url = new URL(item.link); } catch { continue; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
    const d = new Date(item.date);
    out.push({ title: item.title.trim(), href: url.href, date: Number.isNaN(+d) ? '' : d.toISOString().slice(0, 10) });
  }
  return out;
}
