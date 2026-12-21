// 影像帶 / 球形兩個作品集版型共用：作品資料（來自 lab/works.js 正規十一件）、
// 海報 canvas（圖片＋標題列，背側鏡像版供翻面可讀）、動態預覽影片池（限制同時解碼數）。
import { works } from './works.js?v=20261221f';

// 只有這些作品有錄好的動態預覽（lab/img/motion-previews/<id>.mp4）；其餘只顯示海報。
const HAS_PREVIEW = new Set(['aiot', 'fitting', 'fighter', 'rps', 'weather', 'pet', 'table']);

export const MOTION_WORKS = works.map((w) => ({
  ...w,
  href: `../${w.href}`,
  img: `../${w.img}`,
  preview: HAS_PREVIEW.has(w.id) ? `../lab/img/motion-previews/${w.id}.mp4` : null,
}));

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isPhoneLayout = () => window.matchMedia('(max-width: 760px)').matches;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** x 介於 [a,b] 的 0..1 進度（夾住）。 */
export const range01 = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
export const smooth01 = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

const POSTER_W = 640;
const POSTER_H = 402;

/**
 * 載入作品海報圖，畫成「圖片＋底部標題列」的 canvas（卡片正反面共用）。
 * 圖片載入失敗時改畫純色底＋代碼文字，絕不丟例外讓頁面死掉。
 */
export function loadPosterCanvas(work) {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = POSTER_W;
    canvas.height = POSTER_H;
    const ctx = canvas.getContext('2d');
    const finish = (img) => {
      ctx.fillStyle = '#16161d';
      ctx.fillRect(0, 0, POSTER_W, POSTER_H);
      if (img) {
        // cover 裁切
        const scale = Math.max(POSTER_W / img.width, POSTER_H / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (POSTER_W - dw) / 2, (POSTER_H - dh) / 2, dw, dh);
      }
      // 標題列：底部漸層＋代碼＋標題（保證卡片上讀得到作品名）
      const grad = ctx.createLinearGradient(0, POSTER_H * 0.52, 0, POSTER_H);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.82)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, POSTER_H * 0.52, POSTER_W, POSTER_H * 0.48);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '500 19px ui-monospace, Consolas, monospace';
      ctx.fillText(work.code, 18, POSTER_H - 58);
      ctx.font = '700 34px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#fff';
      let title = work.title;
      while (title.length > 2 && ctx.measureText(title).width > POSTER_W - 36) title = title.slice(0, -1);
      ctx.fillText(title, 18, POSTER_H - 18);
      // 左上代碼小徽章
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(14, 14, 150, 30);
      ctx.fillStyle = '#fff';
      ctx.font = '500 17px ui-monospace, Consolas, monospace';
      ctx.fillText(work.code, 22, 36);
      resolve(canvas);
    };
    const img = new Image();
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = work.img;
  });
}

/** 鏡像版 canvas：背側材質用它，3D 卡片翻面時文字不反字、可讀。 */
export function makeMirroredCanvas(source) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  ctx.translate(source.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

/**
 * 動態預覽影片池：每件作品一份 <video>+VideoTexture，按優先序只啟用前 N 支，
 * 其餘維持海報貼圖；載入失敗的作品自動剔除（海報仍在），不重試、不卡頁面。
 * entry 形狀：{ work, frontMat, posterTex }
 */
export class PreviewPool {
  constructor(THREE, { getMax }) {
    this.THREE = THREE;
    this.getMax = getMax;
    this.byId = new Map(); // id -> { video, tex, failed }
    this.attached = new Map(); // id -> Set<entry>（同作品多面共用同一支影片）
    this.suspended = false;
  }

  ensure(id, work) {
    let rec = this.byId.get(id);
    if (rec) return rec;
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.poster = work.img;
    video.src = work.preview;
    const tex = new this.THREE.VideoTexture(video);
    tex.colorSpace = this.THREE.SRGBColorSpace;
    tex.minFilter = this.THREE.LinearFilter;
    tex.generateMipmaps = false;
    rec = { video, tex, failed: false };
    video.addEventListener('error', () => {
      rec.failed = true;
      const set = this.attached.get(id);
      if (set) [...set].forEach((entry) => this.detach(entry));
    }, { once: true });
    video.addEventListener('canplay', () => {
      const set = this.attached.get(id);
      if (set && !this.suspended) set.forEach((entry) => this.apply(entry, rec));
    });
    this.byId.set(id, rec);
    return rec;
  }

  apply(entry, rec) {
    if (entry.frontMat.map !== rec.tex) {
      entry.frontMat.map = rec.tex;
      entry.frontMat.needsUpdate = true;
    }
    rec.tex.needsUpdate = true;
  }

  detach(entry) {
    if (entry.frontMat.map !== entry.posterTex) {
      entry.frontMat.map = entry.posterTex;
      entry.frontMat.needsUpdate = true;
    }
    const set = this.attached.get(entry.work.id);
    if (set) {
      set.delete(entry);
      if (set.size === 0) {
        this.attached.delete(entry.work.id);
        const rec = this.byId.get(entry.work.id);
        if (rec && !rec.video.paused) rec.video.pause();
      }
    }
  }

  /** list：[{entry, score}] 已由呼叫端排序（高分先）。只啟用前 getMax() 支。 */
  update(list) {
    if (this.suspended) return;
    const max = this.getMax();
    const desired = [];
    const seen = new Set();
    for (const { entry } of list) {
      if (desired.length >= max) break;
      if (seen.has(entry.work.id)) continue;
      seen.add(entry.work.id);
      if (!entry.work.preview) continue;
      const rec = this.ensure(entry.work.id, entry.work);
      if (rec.failed || rec.video.error) continue;
      desired.push({ entry, rec });
    }
    const desiredById = new Map(desired.map((d) => [d.entry.work.id, d.entry]));
    for (const [id, set] of [...this.attached.entries()]) {
      for (const entry of [...set]) {
        if (desiredById.get(id) !== entry) this.detach(entry);
      }
    }
    for (const { entry, rec } of desired) {
      if (!this.attached.has(entry.work.id)) this.attached.set(entry.work.id, new Set());
      this.attached.get(entry.work.id).add(entry);
      if (rec.video.readyState >= 2) this.apply(entry, rec);
      if (rec.video.paused) rec.video.play().catch(() => { /* 自動播放被擋時維持海報 */ });
    }
  }

  pauseAll() {
    for (const rec of this.byId.values()) {
      if (!rec.video.paused) rec.video.pause();
    }
  }

  setSuspended(suspended) {
    this.suspended = suspended;
    if (suspended) this.pauseAll();
  }
}

// 頁面上「N 件作品」的字樣跟著作品數走，新增作品時不必再改 HTML（data-work-count）
const ZH = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const zhCount = (n) => (n <= 10 ? ZH[n] : n < 20 ? '十' + ZH[n - 10] : n < 100 ? ZH[Math.floor(n / 10)] + '十' + (n % 10 ? ZH[n % 10] : '') : String(n));
if (typeof document !== 'undefined') {
  for (const el of document.querySelectorAll('[data-work-count]')) el.textContent = zhCount(MOTION_WORKS.length);
}
