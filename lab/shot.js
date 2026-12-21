// 截圖工作台：放圖、背景外框、標註、輸出。全部在本機 Canvas 處理，不上傳。
import { classifyDevice, computeLayout, cropToSource, createHistory, autoPalette } from './shot-core.js?v=20261218c';
import { saveSession, loadSession, clearSession } from './shot-store.js?v=20261218c';

const $ = (s) => document.querySelector(s);
const cv = $('#cv'), ctx = cv.getContext('2d');
const board = $('#board'), drop = $('#drop'), statusEl = $('#status'), tray = $('#tray'), textInput = $('#text-input');

const BGS = [
  { id: 'auto', c: null },
  { id: 'rose', c: ['#ff5fa8', '#7a5cff'] },
  { id: 'sea', c: ['#1f9bff', '#16d6b8'] },
  { id: 'dusk', c: ['#ffa15c', '#ff4f6d'] },
  { id: 'leaf', c: ['#c3f06a', '#2fb68b'] },
  { id: 'night', c: ['#24213a', '#45386b'] },
  { id: 'paper', c: ['#f6f2ea', '#e2dccd'] },
  { id: 'ink', c: ['#0f0e14'] },
  { id: 'white', c: ['#ffffff'] },
  { id: 'sky', c: ['#cfe8ff', '#f4dcff'] },
  { id: 'clear', c: [] },
];
const COLORS = ['#ff3b6b', '#ffcc00', '#2fd27a', '#2f8bff', '#111111', '#ffffff'];
const STYLE_KEY = 'shot-style-v1';
const defaults = { mode: 'single', bg: 'rose', custom: '#ff86c8', padding: 64, radius: 14, shadow: 45, frame: 'auto', ratio: 'auto', cols: 'auto', scale: 2, caption: '', labels: true, color: '#ff3b6b', size: 1 };
let style = { ...defaults };
try { Object.assign(style, JSON.parse(localStorage.getItem(STYLE_KEY) || '{}')); } catch { /* 壞資料就用預設 */ }
style.caption = '';
style.mode = 'single';

let images = []; // {id,name,src(bitmap),w,h,crop,kind,url,blob}
let active = -1;
let tool = 'select';
let modeTouched = false;
const annStore = new Map(); // key -> {list, hist}
let layout = null, pv = 1, selected = -1, drag = null, nextId = 1;

const say = (t, err) => { statusEl.textContent = t; statusEl.classList.toggle('error', !!err); };
const saveStyle = () => { const { caption, mode, ...keep } = style; try { localStorage.setItem(STYLE_KEY, JSON.stringify(keep)); } catch { /* 無痕模式 */ } };

// ---------- 標註資料 ----------
const docKey = () => (style.mode === 'duo' || style.mode === 'grid' ? style.mode : images[active] ? 'img' + images[active].id : 'none');
function doc() {
  const k = docKey();
  if (!annStore.has(k)) annStore.set(k, { list: [], hist: createHistory([]) });
  return annStore.get(k);
}
function commit() { const d = doc(); d.hist.push(d.list); syncButtons(); }
function setList(list) { doc().list = list; selected = -1; render(); syncButtons(); }

// ---------- 版面 ----------
function docImages() {
  return images.map((im) => ({ w: im.crop.sw, h: im.crop.sh, kind: im.kind }));
}
function layoutFor(key) {
  if (!images.length) return null;
  if (key === 'grid') return computeLayout({ images: docImages(), mode: 'grid', cols: style.cols, ratio: style.ratio, padding: style.padding, frame: style.frame, caption: style.caption });
  if (key === 'duo') return computeLayout({ images: docImages(), mode: 'duo', ratio: style.ratio, padding: style.padding, frame: style.frame, caption: style.caption });
  const i = images.findIndex((im) => 'img' + im.id === key);
  const im = images[i];
  const L = computeLayout({ images: [{ w: im.crop.sw, h: im.crop.sh, kind: im.kind }], mode: 'single', ratio: style.ratio, padding: style.padding, frame: style.frame, caption: style.caption });
  L.slots.forEach((s) => (s.index = i));
  return L;
}

// ---------- 繪製 ----------
const autoCache = new Map();
function autoColors() {
  const im = images[style.mode === 'single' && active >= 0 ? active : 0];
  if (!im) return ['#ff5fa8', '#7a5cff'];
  const k = im.id + ':' + im.crop.sx + ':' + im.crop.sy + ':' + im.crop.sw;
  if (!autoCache.has(k)) {
    const t = document.createElement('canvas'); t.width = t.height = 48;
    const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(im.src, im.crop.sx, im.crop.sy, im.crop.sw, im.crop.sh, 0, 0, 48, 48);
    autoCache.set(k, autoPalette(x.getImageData(0, 0, 48, 48).data));
  }
  return autoCache.get(k);
}
const bgDef = () => (style.bg === 'auto' ? { id: 'auto', c: autoColors() } : BGS.find((b) => b.id === style.bg) || { id: 'custom', c: [style.custom] });
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
const bgIsLight = () => { const c = bgDef().c; return c.length ? luminance(c[0]) > 0.6 : false; };

function rr(c, x, y, w, h, r) { c.beginPath(); rrPath(c, x, y, w, h, r); }
function rrPath(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.roundRect ? c.roundRect(x, y, w, h, r) : (c.moveTo(x + r, y), c.arcTo(x + w, y, x + w, y + h, r), c.arcTo(x + w, y + h, x, y + h, r), c.arcTo(x, y + h, x, y, r), c.arcTo(x, y, x + w, y, r), c.closePath());
}

function paint(c, L, list, opts = {}) {
  const W = L.width, H = L.height, unit = Math.max(W, H) / 1000;
  c.clearRect(0, 0, W, H);
  const bg = bgDef();
  if (bg.c.length === 1) { c.fillStyle = bg.c[0]; c.fillRect(0, 0, W, H); }
  else if (bg.c.length === 2) { const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, bg.c[0]); g.addColorStop(1, bg.c[1]); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  const light = bgIsLight();
  for (const s of L.slots) {
    const im = images[s.index]; if (!im) continue;
    const r = style.radius * unit * 1.2;
    const sh = style.shadow / 100;
    if (s.kind === 'phone' && s.bezel) {
      const b = s.bezel, ox = s.x - b, oy = s.y - b, ow = s.w + b * 2, oh = s.h + b * 2, orad = Math.max(r, ow * 0.13);
      c.save(); c.shadowColor = `rgba(0,0,0,${0.55 * sh})`; c.shadowBlur = 60 * unit * sh; c.shadowOffsetY = 18 * unit * sh;
      rr(c, ox, oy, ow, oh, orad); c.fillStyle = '#0b0b10'; c.fill(); c.restore();
      rr(c, ox + 1, oy + 1, ow - 2, oh - 2, orad - 1); c.strokeStyle = '#4a4858'; c.lineWidth = Math.max(1, b * 0.18); c.stroke();
      c.save(); rr(c, s.x, s.y, s.w, s.h, Math.max(4, orad - b)); c.clip();
      c.drawImage(im.src, im.crop.sx, im.crop.sy, im.crop.sw, im.crop.sh, s.x, s.y, s.w, s.h); c.restore();
    } else {
      const ch = s.chrome || 0, fh = s.h + ch;
      c.save(); c.shadowColor = `rgba(0,0,0,${0.5 * sh})`; c.shadowBlur = 70 * unit * sh; c.shadowOffsetY = 22 * unit * sh;
      rr(c, s.x, s.y, s.w, fh, r); c.fillStyle = ch ? (light ? '#ffffff' : '#1d1c25') : '#000'; c.fill(); c.restore();
      c.save(); rr(c, s.x, s.y, s.w, fh, r); c.clip();
      if (ch) {
        c.fillStyle = light ? '#efedf3' : '#24232e'; c.fillRect(s.x, s.y, s.w, ch);
        const d = ch * 0.2;
        ['#8a8799', '#8a8799', '#8a8799'].forEach((col, k) => { c.beginPath(); c.arc(s.x + ch * 0.55 + k * d * 2.6, s.y + ch / 2, d * 0.75, 0, 7); c.fillStyle = col; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1; });
        const pw = Math.min(s.w * 0.5, s.w - ch * 4), px = s.x + (s.w - pw) / 2;
        rr(c, px, s.y + ch * 0.2, pw, ch * 0.6, ch * 0.3); c.fillStyle = light ? '#ffffff' : '#15141c'; c.fill();
      }
      c.drawImage(im.src, im.crop.sx, im.crop.sy, im.crop.sw, im.crop.sh, s.x, s.y + ch, s.w, s.h);
      c.restore();
    }
    if (style.labels && L.mode === 'duo' && L.slots.length > 1) {
      const fs = 15 * unit * 1.4, text = s.kind === 'phone' ? '手機' : '桌機';
      c.font = `600 ${fs}px system-ui, "Noto Sans TC", sans-serif`;
      const tw = c.measureText(text).width, padx = fs * 0.7, bh = fs * 1.8;
      const lx = s.kind === 'phone' ? s.x + s.w / 2 - (tw + padx * 2) / 2 : s.x + fs * 0.8;
      const ly = s.kind === 'phone' ? s.y - (s.bezel || 0) - bh - fs * 0.5 : s.y + (s.chrome || 0) + fs * 0.8;
      rr(c, lx, ly, tw + padx * 2, bh, bh / 2); c.fillStyle = 'rgba(15,14,20,.82)'; c.fill();
      c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(text, lx + padx, ly + bh / 2);
    }
  }
  if (L.captionY) {
    c.font = `600 ${L.captionSize}px system-ui, "Noto Sans TC", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = bgDef().c.length ? (light ? '#17151f' : '#ffffff') : '#17151f';
    c.fillText(style.caption, W / 2, L.captionY, W - 40);
    c.textAlign = 'start';
  }
  const preview = !opts.clean && drag && drag.preview ? drag.preview : null;
  const all = preview ? [...list, preview] : list;
  const base = all.some((a) => a.type === 'mag') ? copyCanvas(c.canvas) : null;
  if (base) {
    // The lens samples a redacted copy regardless of annotation order.
    const source = base.getContext('2d');
    source.setTransform(c.getTransform());
    for (const a of all) if (a.type === 'blur') drawAnn(source, a, unit, null);
  }
  const spots = all.filter((a) => a.type === 'spot');
  if (spots.length) {
    c.save(); c.beginPath(); c.rect(0, 0, W, H);
    for (const s of spots) { const b = norm(s); rrPath(c, b.x, b.y, b.w, b.h, 10 * unit); }
    c.fillStyle = 'rgba(8,8,12,.58)'; c.fill('evenodd'); c.restore();
  }
  let step = 0;
  list.forEach((a, i) => { if (a.type === 'step') a.n = ++step; drawAnn(c, a, unit, base); if (!opts.clean && i === selected) drawSel(c, a, unit); });
  if (preview) drawAnn(c, preview, unit, base);
}

function bounds(a) {
  if (a.type === 'arrow') return { x: Math.min(a.x1, a.x2), y: Math.min(a.y1, a.y2), w: Math.abs(a.x2 - a.x1), h: Math.abs(a.y2 - a.y1) };
  if (a.type === 'step') return { x: a.x - a.r, y: a.y - a.r, w: a.r * 2, h: a.r * 2 };
  if (a.type === 'text') return { x: a.x, y: a.y - a.fs * 0.2, w: a.tw || a.fs * a.text.length, h: a.fs * 1.4 };
  return norm(a);
}
const norm = (a) => ({ x: a.w < 0 ? a.x + a.w : a.x, y: a.h < 0 ? a.y + a.h : a.y, w: Math.abs(a.w), h: Math.abs(a.h) });

function copyCanvas(src) { const t = document.createElement('canvas'); t.width = src.width; t.height = src.height; t.getContext('2d').drawImage(src, 0, 0); return t; }
function drawAnn(c, a, unit, base) {
  const lw = 5 * unit * (a.size || 1);
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (a.type === 'arrow') {
    const ang = Math.atan2(a.y2 - a.y1, a.x2 - a.x1), head = lw * 4.2;
    c.strokeStyle = c.fillStyle = a.color; c.lineWidth = lw;
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = lw;
    c.beginPath(); c.moveTo(a.x1, a.y1); c.lineTo(a.x2 - Math.cos(ang) * head * 0.6, a.y2 - Math.sin(ang) * head * 0.6); c.stroke();
    c.beginPath(); c.moveTo(a.x2, a.y2);
    c.lineTo(a.x2 - head * Math.cos(ang - 0.45), a.y2 - head * Math.sin(ang - 0.45));
    c.lineTo(a.x2 - head * Math.cos(ang + 0.45), a.y2 - head * Math.sin(ang + 0.45)); c.closePath(); c.fill();
  } else if (a.type === 'rect') {
    const b = norm(a); c.strokeStyle = a.color; c.lineWidth = lw; c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = lw;
    rr(c, b.x, b.y, b.w, b.h, lw * 1.5); c.stroke();
  } else if (a.type === 'hl') {
    const b = norm(a); c.globalAlpha = 0.38; c.fillStyle = a.color; c.fillRect(b.x, b.y, b.w, b.h);
  } else if (a.type === 'text') {
    c.font = `700 ${a.fs}px system-ui, "Noto Sans TC", sans-serif`; c.textBaseline = 'top';
    a.tw = c.measureText(a.text).width;
    c.lineWidth = a.fs * 0.18; c.strokeStyle = luminance(a.color) > 0.5 ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.9)';
    c.strokeText(a.text, a.x, a.y); c.fillStyle = a.color; c.fillText(a.text, a.x, a.y);
  } else if (a.type === 'step') {
    c.fillStyle = a.color; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = a.r * 0.4;
    c.beginPath(); c.arc(a.x, a.y, a.r, 0, 7); c.fill(); c.shadowBlur = 0;
    c.lineWidth = a.r * 0.12; c.strokeStyle = '#fff'; c.stroke();
    c.fillStyle = luminance(a.color) > 0.6 ? '#111' : '#fff'; c.font = `700 ${a.r * 1.1}px system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(a.n || 1), a.x, a.y + a.r * 0.04);
  } else if (a.type === 'mag') {
    const b = norm(a), r = Math.min(b.w, b.h) / 2; if (r < 4 || !base) { c.restore(); return; }
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, k = c.getTransform().a, ring = Math.max(3, 4 * unit);
    c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 24 * unit; c.shadowOffsetY = 8 * unit;
    c.beginPath(); c.arc(cx, cy, r + ring, 0, 7); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent';
    c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
    c.drawImage(base, (cx - r / 2) * k, (cy - r / 2) * k, r * k, r * k, cx - r, cy - r, r * 2, r * 2); c.restore();
  } else if (a.type === 'spot') {
    // 暗幕已在 paint 統一畫好
  } else if (a.type === 'blur') {
    const b = norm(a); if (b.w < 2 || b.h < 2) { c.restore(); return; }
    const m = c.getTransform(); const k = m.a; // 畫布真實像素倍率
    const dx = Math.round(b.x * k), dy = Math.round(b.y * k), dw = Math.max(1, Math.round(b.w * k)), dh = Math.max(1, Math.round(b.h * k));
    const cell = Math.max(6, Math.round(14 * unit * k));
    const t = document.createElement('canvas'); t.width = Math.max(1, Math.ceil(dw / cell)); t.height = Math.max(1, Math.ceil(dh / cell));
    const tc = t.getContext('2d'); tc.imageSmoothingEnabled = true; tc.drawImage(c.canvas, dx, dy, dw, dh, 0, 0, t.width, t.height);
    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(t, 0, 0, t.width, t.height, dx, dy, dw, dh);
  }
  c.restore();
}
function drawSel(c, a, unit) {
  const b = bounds(a), p = 6 * unit;
  c.save(); c.setLineDash([8 * unit, 6 * unit]); c.lineWidth = 2 * unit; c.strokeStyle = '#ffffff'; c.shadowColor = '#000'; c.shadowBlur = 4 * unit;
  c.strokeRect(b.x - p, b.y - p, b.w + p * 2, b.h + p * 2); c.restore();
}

function render() {
  const has = images.length > 0;
  cv.hidden = !has; drop.hidden = has;
  if (!has) { layout = null; syncButtons(); return; }
  layout = layoutFor(docKey());
  pv = Math.min(1, 2400 / Math.max(layout.width, layout.height));
  const w = Math.round(layout.width * pv), h = Math.round(layout.height * pv);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  ctx.setTransform(pv, 0, 0, pv, 0, 0);
  paint(ctx, layout, doc().list, { scale: pv });
  const out = Math.min(style.scale, 8192 / Math.max(layout.width, layout.height));
  persistSoon();
  $('#size-note').textContent = `輸出尺寸 ${Math.round(layout.width * out)} × ${Math.round(layout.height * out)} px・PNG`;
}

// ---------- 輸出 ----------
function renderKey(key) {
  const L = layoutFor(key), list = annStore.get(key)?.list || [];
  const k = Math.min(style.scale, 8192 / Math.max(L.width, L.height));
  const c = document.createElement('canvas'); c.width = Math.round(L.width * k); c.height = Math.round(L.height * k);
  const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.imageSmoothingQuality = 'high';
  paint(x, L, structuredClone(list), { clean: true, scale: k });
  return c;
}
const toBlob = (c) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
function saveBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const fileName = (n) => `shot-${stamp()}${n ? '-' + n : ''}.png`;

$('#download').addEventListener('click', async () => {
  try { saveBlob(await toBlob(renderKey(docKey())), fileName()); say('已下載 PNG。'); } catch { say('輸出失敗，圖片可能太大，試試把倍率改成 1x。', true); }
});
$('#copy').addEventListener('click', async () => {
  const c = renderKey(docKey());
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('no clipboard');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(c) })]);
    say('已複製，可以直接貼到 LINE、Slack 或文件裡。');
  } catch {
    saveBlob(await toBlob(c), fileName()); say('這個瀏覽器不能直接複製圖片，已改成下載。');
  }
});
const shareBtn = $('#share');
if (navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] })) shareBtn.hidden = false;
shareBtn.addEventListener('click', async () => {
  try {
    const file = new File([await toBlob(renderKey(docKey()))], fileName(), { type: 'image/png' });
    await navigator.share({ files: [file], title: '截圖' });
  } catch (e) { if (e.name !== 'AbortError') say('分享失敗，改用下載。', true); }
});
$('#batch').addEventListener('click', async () => {
  for (let i = 0; i < images.length; i++) {
    say(`輸出中 ${i + 1} / ${images.length}…`);
    saveBlob(await toBlob(renderKey('img' + images[i].id)), fileName(i + 1));
    await new Promise((r) => setTimeout(r, 350));
  }
  say(`已下載 ${images.length} 張，用的是同一套樣式。`);
});

// ---------- 放圖 ----------
async function addFiles(files) {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) { say('沒有找到圖片檔。', true); return; }
  for (const f of list) {
    try {
      const src = await (window.createImageBitmap ? createImageBitmap(f) : loadImg(f));
      addImage(src, f.name || '貼上的圖片', URL.createObjectURL(f), f);
    } catch { say(`「${f.name}」讀不出來，換一張試試。`, true); }
  }
}
function loadImg(blob) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); }); }
function addImage(src, name, url, blob) {
  if (images.length >= 12) { say('最多放 12 張，先移除幾張再加。', true); return; }
  const w = src.width, h = src.height;
  images.push({ id: nextId++, name, src, w, h, url, blob, crop: { sx: 0, sy: 0, sw: w, sh: h }, kind: classifyDevice(w, h) });
  active = images.length - 1;
  const kinds = new Set(images.map((i) => i.kind));
  if (!modeTouched && kinds.has('phone') && kinds.has('desktop') && style.mode !== 'duo') { style.mode = 'duo'; say('偵測到桌機＋手機各一張，已切成雙機身。'); }
  else say(`已放入 ${images.length} 張。`);
  syncAll();
}
document.addEventListener('paste', (e) => {
  if (e.target.closest?.('input,textarea')) return;
  const files = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean);
  if (files.length) { e.preventDefault(); addFiles(files); }
});
$('#file').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); board.classList.add('dragging'); } }));
['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (e) => { if (t === 'dragleave' && e.relatedTarget) return; board.classList.remove('dragging'); }));
document.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

const capBtn = $('#capture');
if (navigator.mediaDevices?.getDisplayMedia && matchMedia('(pointer:fine)').matches) capBtn.hidden = false;
capBtn.addEventListener('click', async () => {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const v = document.createElement('video'); v.srcObject = stream; v.muted = true; await v.play();
    await new Promise((r) => setTimeout(r, 250));
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
    const blob = await toBlob(c);
    addImage(await createImageBitmap(c), '擷取畫面', URL.createObjectURL(blob), blob);
  } catch (e) { if (e.name !== 'NotAllowedError') say('擷取畫面失敗，改用截圖後貼上。', true); }
  finally { stream?.getTracks().forEach((t) => t.stop()); }
});

$('#demo').addEventListener('click', () => {
  const desk = demoShot(1440, 900, false), phone = demoShot(390, 844, true);
  addImage(desk, '範例・桌機', desk.toDataURL()); addImage(phone, '範例・手機', phone.toDataURL());
  const [di, pi] = [images[images.length - 2], images[images.length - 1]];
  toBlob(desk).then((b) => { di.blob = b; persistSoon(); }); toBlob(phone).then((b) => { pi.blob = b; persistSoon(); });
  doc().list = [
    { type: 'arrow', x1: layout.width * 0.2, y1: layout.height * 0.82, x2: layout.width * 0.36, y2: layout.height * 0.56, color: '#ffcc00', size: 1 },
    { type: 'step', x: layout.width * 0.16, y: layout.height * 0.86, r: Math.max(layout.width, layout.height) / 1000 * 22, color: '#ff3b6b', size: 1 },
  ];
  commit(); render();
});
function demoShot(w, h, phone) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#0f0e14'; x.fillRect(0, 0, w, h);
  const u = w / (phone ? 390 : 1440), m = 24 * u;
  x.fillStyle = '#efedf7'; x.font = `600 ${(phone ? 18 : 22) * u}px system-ui, "Noto Sans TC"`; x.fillText('MC / EXPERIMENTS', m, 44 * u);
  x.fillStyle = '#ff86c8'; x.font = `${12 * u}px ui-monospace`; x.fillText('SHOT STUDIO / DEMO', m, 110 * u);
  x.fillStyle = '#efedf7'; x.font = `500 ${(phone ? 40 : 72) * u}px system-ui, "Noto Sans TC"`; x.fillText('我的作品集', m, (phone ? 165 : 190) * u);
  const cols = phone ? 2 : 4, gap = 14 * u, cw = (w - m * 2 - gap * (cols - 1)) / cols, top = (phone ? 210 : 260) * u;
  const hues = ['#ff5fa8', '#1f9bff', '#ffa15c', '#2fb68b', '#7a5cff', '#ffcc00', '#16d6b8', '#ff4f6d'];
  for (let i = 0; i < cols * 2; i++) {
    const cx = m + (i % cols) * (cw + gap), cy = top + Math.floor(i / cols) * (cw * 1.15 + gap);
    const g = x.createLinearGradient(cx, cy, cx + cw, cy + cw * 1.15); g.addColorStop(0, hues[i % 8]); g.addColorStop(1, '#17151f');
    x.fillStyle = g; rr(x, cx, cy, cw, cw * 1.15, 10 * u); x.fill();
  }
  return c;
}

// ---------- 畫標註 ----------
function toDoc(e) {
  const r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * cv.width / pv, y: ((e.clientY - r.top) / r.height) * cv.height / pv };
}
function hit(p) {
  const list = doc().list, pad = Math.max(layout.width, layout.height) / 100;
  for (let i = list.length - 1; i >= 0; i--) {
    const b = bounds(list[i]);
    if (p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad) return i;
  }
  return -1;
}
const unitNow = () => Math.max(layout.width, layout.height) / 1000;

cv.addEventListener('pointerdown', (e) => {
  if (!layout || (e.pointerType === 'mouse' && e.button !== 0) || drag) return;
  if (!textInput.hidden) { finishText(); return; }
  const p = toDoc(e);
  if (tool === 'select') {
    selected = hit(p);
    if (selected >= 0) { drag = { mode: 'move', start: p, orig: structuredClone(doc().list[selected]), moved: false }; cv.setPointerCapture(e.pointerId); }
    render(); syncButtons(); return;
  }
  if (tool === 'text') { openText(p); return; }
  if (tool === 'step') {
    doc().list.push({ type: 'step', x: p.x, y: p.y, r: 22 * unitNow() * style.size, color: style.color, size: style.size });
    commit(); render(); return;
  }
  cv.setPointerCapture(e.pointerId);
  drag = { mode: 'draw', start: p, preview: null };
});
cv.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const p = toDoc(e), s = drag.start;
  if (drag.mode === 'move') {
    const dx = p.x - s.x, dy = p.y - s.y, o = drag.orig, a = doc().list[selected];
    if (Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true;
    if (o.type === 'arrow') { a.x1 = o.x1 + dx; a.y1 = o.y1 + dy; a.x2 = o.x2 + dx; a.y2 = o.y2 + dy; } else { a.x = o.x + dx; a.y = o.y + dy; }
    render(); return;
  }
  const base = { color: style.color, size: style.size };
  if (tool === 'arrow') drag.preview = { type: 'arrow', x1: s.x, y1: s.y, x2: p.x, y2: p.y, ...base };
  else if (tool === 'crop') drag.preview = { type: 'rect', x: s.x, y: s.y, w: p.x - s.x, h: p.y - s.y, color: '#ffffff', size: 0.6 };
  else drag.preview = { type: tool, x: s.x, y: s.y, w: p.x - s.x, h: p.y - s.y, ...base };
  render();
});
function endDrag() {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.mode === 'move') { if (d.moved) commit(); render(); return; }
  const a = d.preview; if (!a) { render(); return; }
  const min = 6 * unitNow();
  const big = a.type === 'arrow' ? Math.hypot(a.x2 - a.x1, a.y2 - a.y1) > min : Math.abs(a.w) > min && Math.abs(a.h) > min;
  if (!big) { render(); return; }
  if (tool === 'crop') { applyCrop(norm(a)); return; }
  doc().list.push(a); selected = doc().list.length - 1; commit(); render();
}
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', () => { drag = null; render(); });
cv.addEventListener('dblclick', (e) => {
  const i = hit(toDoc(e)); const a = doc().list[i];
  if (a?.type === 'text') { selected = i; openText({ x: a.x, y: a.y }, a); }
});

function applyCrop(rect) {
  const slot = layout.slots.find((s) => rect.x < s.x + s.w && rect.x + rect.w > s.x && rect.y < s.y + (s.chrome || 0) + s.h && rect.y + rect.h > s.y + (s.chrome || 0));
  if (!slot) { say('裁切框要框在截圖上。', true); render(); return; }
  const im = images[slot.index], next = cropToSource(rect, slot, im.crop);
  if (!next) { say('裁切範圍太小。', true); render(); return; }
  im.crop = next;
  const d = doc(); d.list = []; d.hist = createHistory([]); selected = -1;
  setTool('select');
  say('已裁切。標註會跟著清空；想回到原圖，按縮圖下的「原圖」。');
  syncAll();
}

let editing = null;
function openText(p, existing) {
  editing = { p, existing };
  const r = cv.getBoundingClientRect(), br = board.getBoundingClientRect();
  const sx = r.width / (cv.width / pv);
  textInput.style.left = Math.min(br.width - 230, Math.max(4, r.left - br.left + p.x * sx)) + 'px';
  textInput.style.top = Math.min(br.height - 48, Math.max(4, r.top - br.top + p.y * sx)) + 'px';
  textInput.value = existing ? existing.text : '';
  textInput.hidden = false; textInput.focus();
}
function finishText() {
  if (!editing) return;
  const t = textInput.value.trim(), { p, existing } = editing; editing = null; textInput.hidden = true;
  if (existing) { if (t) existing.text = t; else doc().list.splice(doc().list.indexOf(existing), 1); commit(); render(); return; }
  if (!t) return;
  doc().list.push({ type: 'text', x: p.x, y: p.y, text: t, fs: 30 * unitNow() * style.size, color: style.color, size: style.size });
  selected = doc().list.length - 1; commit(); render();
}
textInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finishText(); } if (e.key === 'Escape') { editing = null; textInput.hidden = true; } });
textInput.addEventListener('blur', () => setTimeout(finishText, 0));

function undo() { const d = doc(); if (!d.hist.canUndo()) return; setList(d.hist.undo()); }
function redo() { const d = doc(); if (!d.hist.canRedo()) return; setList(d.hist.redo()); }
function delSel() { if (selected < 0) return; doc().list.splice(selected, 1); selected = -1; commit(); render(); }
$('#undo').addEventListener('click', undo); $('#redo').addEventListener('click', redo); $('#del').addEventListener('click', delSel);

const KEYS = { v: 'select', a: 'arrow', r: 'rect', h: 'hl', t: 'text', n: 'step', b: 'blur', c: 'crop', s: 'spot', m: 'mag' };
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,textarea,select')) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (mod || e.altKey) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && selected >= 0) { e.preventDefault(); delSel(); return; }
  if (e.key === 'Escape') { selected = -1; render(); syncButtons(); return; }
  const t = KEYS[e.key.toLowerCase()]; if (t && images.length) setTool(t);
});

// ---------- 控制面板 ----------
function setTool(t) {
  tool = t; cv.dataset.tool = t;
  document.querySelectorAll('#tools button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
  if (t !== 'select') { selected = -1; render(); syncButtons(); }
}
document.querySelectorAll('#tools button').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

const colorsEl = $('#colors');
COLORS.forEach((c) => {
  const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--c', c); b.dataset.v = c; b.setAttribute('aria-label', '顏色 ' + c);
  b.addEventListener('click', () => {
    style.color = c; saveStyle(); syncSwatches();
    const a = doc().list[selected]; if (a) { a.color = c; commit(); render(); }
  });
  colorsEl.appendChild(b);
});
const syncSwatches = () => colorsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === style.color)));

document.querySelectorAll('#sizes button').forEach((b) => b.addEventListener('click', () => {
  style.size = +b.dataset.v; saveStyle(); syncSeg('#sizes', String(style.size));
}));
function syncSeg(sel, v) { document.querySelectorAll(sel + ' button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v))); }

document.querySelectorAll('#mode button').forEach((b) => b.addEventListener('click', () => {
  modeTouched = true; style.mode = b.dataset.v; selected = -1;
  if (style.mode === 'duo' && !(images.some((i) => i.kind === 'phone') && images.some((i) => i.kind === 'desktop'))) say('桌機＋手機需要一張橫的電腦截圖、一張直的手機截圖；縮圖下可以切換每張是桌機還是手機。');
  if (style.mode === 'grid' && images.length < 2) say('拼圖要放 2 張以上；用「選擇圖片」一次挑多張。');
  syncAll();
}));

const bgsEl = $('#bgs');
BGS.forEach((bg) => {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.v = bg.id;
  b.setAttribute('aria-label', bg.id === 'clear' ? '透明背景' : '背景 ' + bg.id);
  if (bg.id === 'clear') b.className = 'clear';
  else if (bg.id === 'auto') { b.className = 'auto'; b.textContent = '自動'; b.setAttribute('aria-label', '自動配色：從截圖抓主色'); }
  else b.style.setProperty('--c', bg.c.length === 2 ? `linear-gradient(135deg,${bg.c[0]},${bg.c[1]})` : bg.c[0]);
  b.addEventListener('click', () => { style.bg = bg.id; saveStyle(); syncBg(); render(); });
  bgsEl.appendChild(b);
});
const customLab = document.createElement('label'); customLab.title = '自訂顏色';
customLab.innerHTML = '<input type="color" aria-label="自訂背景顏色">';
const customInput = customLab.querySelector('input');
customInput.addEventListener('input', () => { style.bg = 'custom'; style.custom = customInput.value; saveStyle(); syncBg(); render(); });
bgsEl.appendChild(customLab);
function syncBg() {
  bgsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === style.bg)));
  customLab.classList.toggle('on', style.bg === 'custom'); customInput.value = style.custom;
  if (style.bg === 'custom') customLab.style.background = style.custom; else customLab.style.background = '';
  const [a1, a2] = autoColors(); bgsEl.querySelector('.auto')?.style.setProperty('--c', `linear-gradient(135deg,${a1},${a2})`);
}

for (const id of ['padding', 'radius', 'shadow']) {
  const el = $('#' + id), out = $('#' + id + '-v');
  el.value = style[id]; out.textContent = style[id];
  el.addEventListener('input', () => { style[id] = +el.value; out.textContent = el.value; render(); });
  el.addEventListener('change', saveStyle);
}
for (const id of ['frame', 'ratio', 'scale', 'cols']) {
  const el = $('#' + id); el.value = String(style[id]);
  el.addEventListener('change', () => { style[id] = id === 'scale' ? +el.value : el.value; saveStyle(); render(); });
}
$('#caption').addEventListener('input', (e) => { style.caption = e.target.value.trim(); render(); });
$('#labels').checked = style.labels;
$('#labels').addEventListener('change', (e) => { style.labels = e.target.checked; saveStyle(); render(); });

function renderTray() {
  tray.hidden = images.length === 0; tray.innerHTML = '';
  images.forEach((im, i) => {
    const wrap = document.createElement('div'); wrap.className = 'thumb';
    const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'pickimg';
    pick.setAttribute('aria-pressed', String(style.mode === 'single' && i === active)); pick.setAttribute('aria-label', `編輯第 ${i + 1} 張：${im.name}`);
    const img = document.createElement('img'); img.src = im.url; img.alt = ''; pick.appendChild(img);
    pick.addEventListener('click', () => { active = i; selected = -1; if (style.mode !== 'single') { style.mode = 'single'; modeTouched = true; } syncAll(); });
    const row = document.createElement('div'); row.className = 'row';
    const kind = document.createElement('button'); kind.type = 'button'; kind.textContent = im.kind === 'phone' ? '手機' : '桌機';
    kind.title = '切換這張是桌機還是手機';
    kind.addEventListener('click', () => { im.kind = im.kind === 'phone' ? 'desktop' : 'phone'; syncAll(); });
    const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = '原圖'; reset.title = '取消裁切';
    reset.disabled = im.crop.sw === im.w && im.crop.sh === im.h;
    reset.addEventListener('click', () => { im.crop = { sx: 0, sy: 0, sw: im.w, sh: im.h }; syncAll(); });
    const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', `移除第 ${i + 1} 張`);
    x.addEventListener('click', () => {
      annStore.delete('img' + im.id); images.splice(i, 1); active = Math.min(active, images.length - 1); selected = -1;
      if (!images.some((m) => m.kind === 'phone') || !images.some((m) => m.kind === 'desktop')) annStore.delete('duo');
      annStore.delete('grid');
      say(images.length ? `剩 ${images.length} 張。` : ''); syncAll();
    });
    row.append(kind, reset, x); wrap.append(pick, row); tray.appendChild(wrap);
  });
}

function syncButtons() {
  const has = images.length > 0, d = has ? doc() : null;
  $('#undo').disabled = !d?.hist.canUndo(); $('#redo').disabled = !d?.hist.canRedo(); $('#del').disabled = selected < 0;
  for (const id of ['download', 'copy', 'share']) $('#' + id).disabled = !has;
  $('#clear-all').hidden = !has;
  const batch = $('#batch'); batch.hidden = !(style.mode === 'single' && images.length > 1); batch.textContent = `全部下載（${images.length} 張）`;
  document.querySelectorAll('#tools button').forEach((b) => (b.disabled = !has));
}
const MODE_HINT = {
  single: '一次編輯一張。放多張時點下面的縮圖切換，「全部下載」會用同一套樣式逐張輸出。',
  duo: '同一個網站的電腦畫面＋手機畫面放進同一張：需要一張橫的、一張直的截圖，手機會疊在電腦右下角。',
  grid: '把放進來的所有截圖排成一張（最多 12 張），每列等高、不裁切。欄數可以自己選。',
};
function syncAll() {
  syncBg();
  syncSeg('#mode', style.mode); $('#mode-hint').textContent = MODE_HINT[style.mode]; $('#cols-field').hidden = style.mode !== 'grid';
  renderTray(); render(); syncButtons();
}

// ---------- 記住上次 ----------
let persistTimer = 0, restoring = true;
function persistSoon() {
  if (restoring) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    if (!images.length) { clearSession().catch(() => {}); return; }
    const state = {
      v: 1, mode: style.mode, active, modeTouched, nextId, caption: style.caption,
      images: images.filter((im) => im.blob).map(({ id, name, blob, crop, kind }) => ({ id, name, blob, crop, kind })),
      notes: [...annStore].map(([k, d]) => [k, d.list]),
    };
    saveSession(state).catch(() => {});
  }, 600);
}
async function restore() {
  try {
    const s = await loadSession();
    if (!s || s.v !== 1 || !s.images?.length) return;
    for (const it of s.images) {
      try {
        const src = await createImageBitmap(it.blob);
        images.push({ id: it.id, name: it.name, src, w: src.width, h: src.height, url: URL.createObjectURL(it.blob), blob: it.blob, crop: it.crop, kind: it.kind });
      } catch { /* 單張壞掉就略過 */ }
    }
    if (!images.length) return;
    for (const [k, list] of s.notes || []) annStore.set(k, { list, hist: createHistory(list) });
    nextId = Math.max(s.nextId || 1, ...images.map((i) => i.id + 1));
    active = Math.min(Math.max(0, s.active ?? 0), images.length - 1);
    style.mode = s.mode || 'single'; modeTouched = !!s.modeTouched; style.caption = s.caption || ''; $('#caption').value = style.caption;
    say(`已接回上次的 ${images.length} 張圖。想重新開始，按「清空全部」。`);
  } catch { /* 無痕模式或不支援就跳過 */ }
}
const clearBtn = $('#clear-all');
let clearArmed = 0;
clearBtn.addEventListener('click', () => {
  if (!clearArmed) { clearBtn.textContent = '再按一次確認清空'; clearArmed = setTimeout(() => { clearArmed = 0; clearBtn.textContent = '清空全部'; }, 3000); return; }
  clearTimeout(clearArmed); clearArmed = 0; clearBtn.textContent = '清空全部';
  images = []; annStore.clear(); active = -1; selected = -1; modeTouched = false; style.mode = 'single';
  clearSession().catch(() => {}); resetView(); say('已清空。'); syncAll();
});

// ---------- 縮放（手機雙指、桌機 Ctrl＋滾輪） ----------
const view = { s: 1, x: 0, y: 0 }, touches = new Map();
let pinch = null;
const zoomReset = $('#zoom-reset');
function applyView() {
  cv.style.transform = view.s === 1 && !view.x && !view.y ? '' : `translate(${view.x}px,${view.y}px) scale(${view.s})`;
  zoomReset.hidden = view.s === 1 && !view.x && !view.y;
}
function resetView() { view.s = 1; view.x = view.y = 0; applyView(); }
zoomReset.addEventListener('click', resetView);
const mid = () => { const [a, b] = [...touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
cv.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    drag = null; render();
    const m = mid(); pinch = { ...m, s0: view.s, x0: view.x, y0: view.y };
    e.stopImmediatePropagation();
  }
}, true);
cv.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!pinch || touches.size < 2) return;
  const m = mid();
  view.s = Math.min(5, Math.max(1, pinch.s0 * (m.d / Math.max(1, pinch.d))));
  view.x = pinch.x0 + (m.x - pinch.x); view.y = pinch.y0 + (m.y - pinch.y);
  if (view.s === 1 && pinch.s0 === 1) { view.x = view.y = 0; }
  applyView(); e.stopImmediatePropagation();
}, true);
const lift = (e) => {
  if (!touches.delete(e.pointerId)) return;
  if (pinch) { if (touches.size < 2) pinch = null; e.stopImmediatePropagation(); }
};
cv.addEventListener('pointerup', lift, true); cv.addEventListener('pointercancel', lift, true);
board.addEventListener('wheel', (e) => {
  if (!e.ctrlKey || cv.hidden) return;
  e.preventDefault();
  view.s = Math.min(5, Math.max(1, view.s * Math.exp(-e.deltaY * 0.01)));
  if (view.s === 1) view.x = view.y = 0;
  applyView();
}, { passive: false });

syncSwatches(); syncSeg('#sizes', String(style.size)); setTool('select');
restore().finally(() => { restoring = false; syncAll(); persistSoon(); });
syncAll();
