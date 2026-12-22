// 極光琴：Canvas 2D 光弦＋粒子流場，Web Audio 即時合成
import { SCALES, pitchAt, midiToHz, hueFor, loopDue, curl, capParticles, encodeLoop, decodeLoop } from './aurora-core.js';
import { createRhythmMode } from './aurora-rhythm.js?v=20261222-vocals';

const $ = (id) => document.getElementById(id);
const canvas = $('sky'), ctx = canvas.getContext('2d');
const hero = $('hero'), toast = $('toast');
const stage = $('stage'), dock = stage.querySelector('.dock');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const OCT = 3;
const MAX_P = reduced ? 300 : coarse ? 900 : 2200;
const LOOP_LEN = 8 * 60 / 84; // 8 拍，84 BPM

let mood = SCALES[0];
let W = 0, H = 0, DPR = 1;
let NOTES = mood.steps.length * OCT;

// ---------- 畫布尺寸 ----------
function resize() {
  DPR = Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1);
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = mood.palette.bg; ctx.fillRect(0, 0, W, H);
  const box = canvas.getBoundingClientRect();
  botPad = Math.max(40, box.bottom - dock.getBoundingClientRect().top + 18);
  topPad = stage.classList.contains('rhythm-active') ? 106 : W < 760 ? 64 : 76;
  stage.style.setProperty('--rhythm-rail-bottom', botPad + 'px');
  stage.style.setProperty('--rhythm-status-bottom', (botPad - 12) + 'px');
  makeStars();
}

// ---------- 發光貼圖（依色相快取） ----------
const sprites = new Map();
function sprite(hue, light = 62, px = 64) {
  const key = (Math.round(hue / 4) * 4) + ':' + light + ':' + px;
  let s = sprites.get(key);
  if (s) return s;
  const R = px / 2;
  s = document.createElement('canvas'); s.width = s.height = px;
  const g = s.getContext('2d'), gr = g.createRadialGradient(R, R, 0, R, R, R);
  gr.addColorStop(0, `hsla(${hue},100%,92%,1)`);
  gr.addColorStop(0.18, `hsla(${hue},100%,${light}%,.85)`);
  gr.addColorStop(0.5, `hsla(${hue},95%,${light - 12}%,.22)`);
  gr.addColorStop(1, `hsla(${hue},90%,40%,0)`);
  g.fillStyle = gr; g.fillRect(0, 0, px, px);
  sprites.set(key, s);
  return s;
}

// ---------- 星空與極光背景 ----------
let stars = [];
function makeStars() {
  const n = Math.round((W * H) / 9000);
  stars = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.85, r: Math.random() * 1.1 + 0.2, p: Math.random() * 6.28 }));
}
const blobs = Array.from({ length: 5 }, (_, i) => ({ k: i, sx: Math.random() * 6.28, sy: Math.random() * 6.28 }));

// ---------- 光弦 ----------
let strings = [];
function makeStrings() {
  NOTES = mood.steps.length * OCT;
  strings = Array.from({ length: NOTES }, (_, i) => ({ i, amp: 0, x: 0.5, ph: 0, glow: 0 }));
}
let topPad = 70, botPad = 90;
const stringY = (i) => topPad + (H - topPad - botPad) * (1 - (i + 0.5) / NOTES);

// ---------- 粒子 ----------
const parts = [];
const ripples = [];
function burst(x, y, idx, vel = 1) {
  const hue = hueFor(idx, mood, NOTES);
  const n = Math.round((reduced ? 10 : coarse ? 26 : 46) * vel);
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, sp = (0.4 + Math.random() * 2.4) * (reduced ? 0.3 : 1);
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 0, max: 2.2 + Math.random() * 3.4, size: 6 + Math.random() * 16, hue: hue + (Math.random() - 0.5) * 24 });
  }
  const drop = capParticles(parts.length, MAX_P);
  if (drop) parts.splice(0, drop);
  ripples.push({ x, y, r: 4, a: 0.9, hue });
  if (ripples.length > 40) ripples.shift();
}

// ---------- 聲音 ----------
let ac = null, master, wet, delay, fb, padGain, padOsc = [], comp;
let soundOn = true;
function audio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  // iOS 17+：讓網頁聲音走「播放」通道，靜音開關打開也會出聲
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ac = new AC();
  comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ac.createGain(); master.gain.value = soundOn ? 0.8 : 0;
  master.connect(comp).connect(ac.destination);
  // 程式產生的殘響
  const rev = ac.createConvolver(), len = ac.sampleRate * 3.2, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  rev.buffer = ir;
  wet = ac.createGain(); wet.gain.value = 0.55;
  wet.connect(rev).connect(master);
  // 帶濾波的回音
  delay = ac.createDelay(2); delay.delayTime.value = (60 / 84) * 0.75;
  fb = ac.createGain(); fb.gain.value = 0.36;
  const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
  delay.connect(dlp).connect(fb).connect(delay);
  dlp.connect(master); dlp.connect(wet);
  startPad();
  return ac;
}
function startPad() {
  if (!ac) return;
  padOsc.forEach((o) => { try { o.stop(); } catch {} });
  padOsc = [];
  if (padGain) padGain.disconnect();
  padGain = ac.createGain(); padGain.gain.value = 0;
  padGain.gain.linearRampToValueAtTime(0.05, ac.currentTime + 3);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.4;
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 220;
  lfo.connect(lg).connect(lp.frequency); lfo.start();
  padGain.connect(lp).connect(master); lp.connect(wet);
  for (const [semi, det] of [[-12, -6], [-5, 5], [0, 3]]) {
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.value = midiToHz(mood.root + semi); o.detune.value = det;
    o.connect(padGain); o.start(); padOsc.push(o);
  }
  padOsc.push(lfo);
}
let voices = 0;
function pluck(midi, pan = 0, vel = 1) {
  if (!ac || !soundOn || voices > 28) return;
  const t = ac.currentTime, f = midiToHz(midi);
  const g = ac.createGain(), lp = ac.createBiquadFilter(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  lp.type = 'lowpass'; lp.Q.value = 2;
  const bright = mood.wave === 'sawtooth' ? 2.2 : 3.5;
  lp.frequency.setValueAtTime(Math.min(12000, f * 9 * bright), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.6), t + 1.4);
  const peak = 0.17 * vel * (mood.wave === 'sawtooth' ? 0.55 : 1);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.006);
  g.gain.exponentialRampToValueAtTime(peak * 0.28, t + 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
  const o1 = ac.createOscillator(), o2 = ac.createOscillator();
  o1.type = mood.wave; o1.frequency.value = f;
  o2.type = 'sine'; o2.frequency.value = f * 2; o2.detune.value = 4;
  const g2 = ac.createGain(); g2.gain.value = 0.35;
  o1.connect(lp); o2.connect(g2).connect(lp);
  lp.connect(g);
  let out = g;
  if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
  out.connect(master); out.connect(wet); out.connect(delay);
  o1.start(t); o2.start(t); o1.stop(t + 2.7); o2.stop(t + 2.7);
  voices++;
  o1.onended = () => { voices--; out.disconnect(); };
}

// ---------- 彈奏 ----------
let started = false;
function idxAt(y) {
  // 依光弦實際位置找最近的一條
  let best = 0, bd = Infinity;
  for (let i = 0; i < NOTES; i++) { const d = Math.abs(stringY(i) - y); if (d < bd) { bd = d; best = i; } }
  return best;
}
function play(idx, x, vel = 1, fromLoop = false) {
  const y01 = 1 - (idx + 0.5) / NOTES;
  const { midi } = pitchAt(y01, mood, OCT);
  pluck(midi, (x / W) * 1.6 - 0.8, vel);
  lightString(idx, x, vel, fromLoop ? 0.7 : vel);
  if (recording && !fromLoop) recordEvent(idx, x / W);
}
function lightString(idx, x, vel = 1, burstStrength = vel) {
  const s = strings[idx];
  if (s) { s.amp = Math.min(26, s.amp + 18 * vel); s.x = x / W; s.glow = 1; }
  burst(x, stringY(idx), idx, burstStrength);
}
function wake() {
  audio();
  if (!started) { started = true; hero.classList.add('gone'); setAuto(false); }
}

const pointers = new Map();
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (rhythm.active) { rhythm.pressAt(e.offsetY, e.offsetX); return; }
  wake();
  canvas.setPointerCapture?.(e.pointerId);
  const idx = idxAt(e.offsetY);
  pointers.set(e.pointerId, { idx, x: e.offsetX, y: e.offsetY });
  play(idx, e.offsetX, 1);
  if (e.pointerType === 'touch') navigator.vibrate?.(6);
});
let hoverIdx = -1;
canvas.addEventListener('pointerleave', () => { hoverIdx = -1; });
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (e.pointerType === 'mouse') hoverIdx = idxAt(e.offsetY);
  if (!p) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of evs) {
    const idx = idxAt(ev.offsetY);
    if (idx !== p.idx) {
      // 快速滑過時，中間經過的每條弦都要響
      const step = idx > p.idx ? 1 : -1;
      for (let i = p.idx + step; i !== idx + step; i += step) play(i, ev.offsetX, 0.75);
      p.idx = idx;
    }
    // 拖曳軌跡也留下少量光點
    if (!reduced && Math.random() < 0.5) parts.push({ x: ev.offsetX, y: ev.offsetY, vx: 0, vy: 0, life: 0, max: 1.4, size: 8, hue: hueFor(p.idx, mood, NOTES) });
    p.x = ev.offsetX; p.y = ev.offsetY;
  }
});
const lift = (e) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('lostpointercapture', lift);

// ---------- 循環錄音 ----------
let loopEvents = [], recording = false, loopStart = 0, prevPhase = 0;
const recBtn = $('rec'), clearBtn = $('clear'), prog = $('prog'), recLabel = $('rec-label');
const now = () => performance.now() / 1000;
const phaseNow = () => (((now() - loopStart) % LOOP_LEN) + LOOP_LEN) % LOOP_LEN / LOOP_LEN;
function recordEvent(idx, x01) {
  let t = phaseNow();
  if (t === 0) t = 1e-6;
  loopEvents.push({ t, idx, x: x01, born: now() });
  if (loopEvents.length > 160) loopEvents.shift();
  clearBtn.disabled = false;
  syncShare();
}
function setRecording(on) {
  wake();
  recording = on;
  if (on && !loopEvents.length) { loopStart = now(); prevPhase = 0; }
  recBtn.setAttribute('aria-pressed', on);
  recBtn.classList.toggle('looping', loopEvents.length > 0 || on);
  recLabel.textContent = on ? '錄音中' : loopEvents.length ? '疊錄' : '錄循環';
  if (!on && loopEvents.length) say(`循環 ${loopEvents.length} 個音，會一直重播`);
}
recBtn.addEventListener('click', () => setRecording(!recording));
clearBtn.addEventListener('click', () => {
  loopEvents = []; clearBtn.disabled = true; syncShare();
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (recording) setRecording(false);
  recBtn.classList.remove('looping'); recLabel.textContent = '錄循環';
  prog.style.strokeDashoffset = 94.25;
  say('已清除循環');
});

// ---------- 自動演奏 ----------
let auto = true, autoNext = 0, walk = 5;
const autoBtn = $('auto');
function setAuto(on) { auto = on; autoBtn.setAttribute('aria-pressed', on); autoNext = now() + 0.4; }
autoBtn.addEventListener('click', () => { const next = !auto; wake(); setAuto(next); say(auto ? '自動演奏開啟' : '自動演奏關閉'); });
function autoTick(t) {
  if (!auto || t < autoNext) return;
  walk = Math.max(0, Math.min(NOTES - 1, walk + Math.round((Math.random() - 0.5) * 4)));
  if (Math.random() < 0.12) walk = Math.floor(Math.random() * NOTES);
  const x = W * (0.15 + Math.random() * 0.7);
  play(walk, x, 0.55 + Math.random() * 0.35, true);
  if (Math.random() < 0.25) play(Math.max(0, walk - mood.steps.length + 2), x + (Math.random() - 0.5) * 120, 0.4, true);
  autoNext = t + [0.36, 0.36, 0.72, 0.18, 1.08][Math.floor(Math.random() * 5)];
}

// ---------- 情緒 ----------
const moodsEl = $('moods');
SCALES.forEach((m, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'mood'; b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', i === 0); b.title = `${m.name}（${i + 1}）`;
  const h1 = hueFor(0, m), h2 = hueFor(14, m);
  b.style.setProperty('--g', `linear-gradient(135deg,hsl(${h1},95%,62%),hsl(${h2},95%,64%))`);
  b.style.setProperty('--c', `hsl(${hueFor(7, m)},95%,60%)`);
  const dot = document.createElement('i'), label = document.createElement('b');
  label.textContent = m.name; b.append(dot, label);
  b.addEventListener('click', () => setMood(i));
  moodsEl.append(b);
});
function setMood(i, quiet = false) {
  if (SCALES[i] === mood) return;
  mood = SCALES[i];
  [...moodsEl.children].forEach((b, k) => b.setAttribute('aria-checked', k === i));
  document.querySelector('meta[name=theme-color]').content = mood.palette.bg;
  document.documentElement.style.setProperty('--bg', mood.palette.bg);
  document.documentElement.style.setProperty('--accent', `hsl(${hueFor(7, mood)},90%,74%)`);
  makeStrings();
  if (ac) startPad();
  // 換情緒時掃一次弦
  if (!quiet) for (let k = 0; k < NOTES; k += 2) setTimeout(() => play(k, W * (0.2 + k / NOTES * 0.6), 0.45, true), k * 40);
}

// ---------- 聲音、存圖、提示 ----------
const soundBtn = $('sound');
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn; soundBtn.setAttribute('aria-pressed', soundOn);
  const c = audio();
  if (c) master.gain.setTargetAtTime(soundOn ? 0.8 : 0, c.currentTime, 0.05);
  say(soundOn ? '聲音開啟' : '已靜音');
});
// 輸出選單
const outBtn = $('out'), outMenu = $('out-menu');
function menu(open) { outMenu.hidden = !open; outBtn.setAttribute('aria-expanded', open); if (open) outMenu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }
outBtn.addEventListener('click', (e) => { e.stopPropagation(); menu(outMenu.hidden); });
document.addEventListener('pointerdown', (e) => { if (!outMenu.hidden && !e.target.closest('.out-wrap')) menu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !outMenu.hidden) { menu(false); outBtn.focus(); } });

$('save').addEventListener('click', () => {
  menu(false);
  const out = document.createElement('canvas');
  out.width = canvas.width; out.height = canvas.height;
  const o = out.getContext('2d');
  o.drawImage(canvas, 0, 0);
  o.font = `${12 * DPR}px ui-monospace,monospace`; o.fillStyle = '#ffffff88'; o.textAlign = 'right';
  o.fillText(`AURORA LOOM · ${mood.name} · MC`, out.width - 20 * DPR, out.height - 20 * DPR);
  out.toBlob((blob) => {
    if (!blob) return say('存圖失敗，請再試一次');
    download(blob, 'png');
    say('已存成圖片');
  }, 'image/png');
});
// 錄影：畫布＋合成聲音
const videoBtn = $('video'), recpill = $('recpill'), rectime = $('rectime');
const canRecord = typeof MediaRecorder !== 'undefined' && !!canvas.captureStream;
const mime = canRecord ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '' : '';
if (!canRecord) { videoBtn.disabled = true; videoBtn.querySelector('small').textContent = '這個瀏覽器不支援錄影'; }
let recorder = null, recTimer = 0;
function download(blob, ext) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `aurora-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.${ext}`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
function stopVideo() { if (recorder && recorder.state !== 'inactive') recorder.stop(); }
videoBtn.addEventListener('click', () => {
  menu(false);
  if (recorder) return;
  wake();
  const stream = canvas.captureStream(30);
  if (ac && comp) {
    const dest = ac.createMediaStreamDestination();
    comp.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    stream._dest = dest;
  }
  const chunks = [];
  try { recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : undefined); }
  catch { recorder = null; return say('這個瀏覽器無法錄影'); }
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    clearInterval(recTimer); recpill.hidden = true;
    stream.getTracks().forEach((t) => t.stop());
    if (stream._dest) try { comp.disconnect(stream._dest); } catch {}
    const type = recorder.mimeType || mime || 'video/webm';
    recorder = null;
    if (!chunks.length) return say('錄影失敗，請再試一次');
    download(new Blob(chunks, { type }), type.includes('mp4') ? 'mp4' : 'webm');
    say('影片已存好');
  };
  recorder.start(500);
  let left = 10;
  rectime.textContent = `錄影中 ${left}s`; recpill.hidden = false;
  if (!auto && !loopEvents.length) say('邊錄邊彈吧');
  recTimer = setInterval(() => { left--; rectime.textContent = `錄影中 ${left}s`; if (left <= 0) stopVideo(); }, 1000);
});
$('recstop').addEventListener('click', stopVideo);

// 分享旋律：循環編進網址 #m=
const shareBtn = $('share'), shareNote = $('share-note');
function syncShare() {
  shareBtn.disabled = !loopEvents.length;
  shareNote.textContent = loopEvents.length ? `${loopEvents.length} 個音，朋友打開就會播` : '先錄一段循環再分享';
}
shareBtn.addEventListener('click', async () => {
  menu(false);
  const url = `${location.origin}${location.pathname}#m=${encodeLoop(SCALES.indexOf(mood), loopEvents)}`;
  history.replaceState(null, '', url);
  if (navigator.share) {
    try { await navigator.share({ title: '極光琴', text: '聽聽我在極光琴彈的旋律', url }); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); say('連結已複製，貼給朋友吧'); }
  catch { say('請複製網址列的連結分享'); }
});
function loadShared() {
  const m = /[#&]m=([A-Za-z0-9_-]+)/.exec(location.hash);
  const got = m && decodeLoop(m[1], SCALES.length);
  if (!got || !got.events.length) return;
  setMood(got.mood, true);
  loopEvents = got.events.map((e) => ({ ...e, born: -1e9 }));
  loopStart = now(); prevPhase = 0;
  clearBtn.disabled = false; syncShare();
  recBtn.classList.add('looping'); recLabel.textContent = '疊錄';
  setAuto(false);
  hero.querySelector('.kicker').textContent = 'A MELODY FOR YOU';
  hero.querySelector('.lede').textContent = `有人在「${mood.name}」彈了一段 ${loopEvents.length} 個音的旋律給你，已經在畫面上重播。點一下畫面就聽得到聲音，也可以跟著一起彈。`;
  hero.querySelector('.tap').lastChild.textContent = '點畫面聽聲音';
}

let toastTimer;
function say(msg) {
  toast.textContent = msg; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
}

// ---------- 鍵盤 ----------
const KEYS = 'asdfghjkl';
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.target.closest && e.target.closest('input,textarea')) return;
  const k = e.key.toLowerCase();
  if (rhythm.setupOpen) return;
  if (rhythm.active) { rhythm.pressKey(k, W); return; }
  const n = KEYS.indexOf(k);
  if (n >= 0) {
    wake();
    const idx = Math.min(NOTES - 1, Math.round(n * (NOTES - 1) / (KEYS.length - 1)));
    play(idx, W * (0.2 + 0.6 * n / (KEYS.length - 1)), 1);
  } else if (k >= '1' && k <= '4') { wake(); setMood(+k - 1); }
  else if (e.code === 'Space' && document.activeElement === document.body) { e.preventDefault(); setRecording(!recording); }
});

const rhythm = createRhythmMode({
  stringY, notes: () => NOTES, reduced, instrumentAudio: audio,
  hit: (index, x, velocity) => play(index, x, velocity, true),
  setActive(active) {
    pointers.clear();
    stage.classList.toggle('rhythm-active', active);
    dock.inert = active;
    if (padGain) {
      padGain.gain.cancelScheduledValues(ac.currentTime);
      padGain.gain.setTargetAtTime(active ? 0 : 0.05, ac.currentTime, 0.08);
    }
    prevPhase = phaseNow();
    resize();
  },
});
// 首頁的 REDRED 入口帶 ?mode=redred，直接打開節奏設定
if (new URLSearchParams(location.search).get('mode') === 'redred') $('rhythm-open').click();

// ---------- 主迴圈 ----------
let last = now(), visible = true;
document.addEventListener('visibilitychange', () => {
  visible = !document.hidden;
  if (visible) { last = now(); prevPhase = phaseNow(); }
});
function frame() {
  requestAnimationFrame(frame);
  if (!visible) return;
  const t = now();
  let dt = t - last; last = t;
  if (dt > 0.25) { dt = 0.016; prevPhase = phaseNow(); }

  // 循環重播
  if (!rhythm.active && loopEvents.length) {
    const ph = phaseNow();
    for (const ev of loopDue(loopEvents, prevPhase, ph, 1)) {
      if (t - ev.born < LOOP_LEN * 0.5) continue; // 剛錄的這一圈不要重複響
      play(Math.min(NOTES - 1, ev.idx), ev.x * W, 0.8, true);
    }
    prevPhase = ph;
    prog.style.strokeDashoffset = 94.25 * (1 - ph);
  }
  if (rhythm.active) rhythm.frame(W);
  else autoTick(t);

  // 背景：殘影淡出
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = reduced ? 0.35 : 0.16;
  ctx.fillStyle = mood.palette.bg; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;

  ctx.globalCompositeOperation = 'lighter';
  // 極光色帶
  for (const b of blobs) {
    const hx = W * (0.5 + 0.45 * Math.sin(t * 0.05 + b.sx));
    const hy = H * (0.28 + 0.16 * Math.sin(t * 0.07 + b.sy));
    const sz = Math.max(W, H) * (0.55 + 0.1 * b.k);
    ctx.globalAlpha = 0.022;
    ctx.drawImage(sprite(hueFor(b.k * 3, mood, NOTES), 50, 256), hx - sz / 2, hy - sz / 4, sz, sz / 2);
  }
  // 星星
  ctx.fillStyle = '#fff';
  for (const s of stars) {
    ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.3 + s.p);
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }

  // 光弦
  const segs = coarse ? 36 : 64;
  for (const s of strings) {
    const y0 = stringY(s.i), hue = hueFor(s.i, mood, NOTES);
    s.ph += dt * 38; s.amp *= Math.pow(0.04, dt); s.glow *= Math.pow(0.12, dt);
    if (s.i === hoverIdx && s.glow < 0.22) s.glow = 0.22;
    ctx.globalAlpha = 0.11 + 0.65 * s.glow;
    ctx.strokeStyle = `hsl(${hue},95%,${60 + 25 * s.glow}%)`;
    ctx.lineWidth = 1 + 1.5 * s.glow;
    ctx.beginPath();
    for (let k = 0; k <= segs; k++) {
      const u = k / segs;
      const env = Math.exp(-Math.pow((u - s.x) * 3.2, 2)) * Math.sin(Math.PI * u);
      const y = y0 + (reduced ? 0 : s.amp * env * Math.sin(s.ph + u * 9));
      k ? ctx.lineTo(u * W, y) : ctx.moveTo(0, y);
    }
    ctx.stroke();
  }

  // 波紋
  ctx.lineWidth = 1.5;
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.r += dt * 160; r.a *= Math.pow(0.08, dt);
    if (r.a < 0.02) { ripples.splice(i, 1); continue; }
    ctx.globalAlpha = r.a;
    ctx.strokeStyle = `hsl(${r.hue},95%,70%)`;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // 粒子沿流場漂
  const sc = 1 / 260;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    if (p.life > p.max) { parts.splice(i, 1); continue; }
    if (!reduced) {
      const [fx, fy] = curl(p.x * sc, p.y * sc, t * 0.25);
      p.vx = p.vx * 0.965 + fx * 0.09;
      p.vy = p.vy * 0.965 + fy * 0.09 - 0.025;
      p.x += p.vx * dt * 60; p.y += p.vy * dt * 60;
    }
    const k = p.life / p.max;
    const fade = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9;
    const sz = p.size * (1 - k * 0.6);
    ctx.globalAlpha = fade * 0.85;
    ctx.drawImage(sprite(p.hue), p.x - sz / 2, p.y - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

makeStrings();
resize();
loadShared();
addEventListener('resize', resize);
autoNext = now() + 0.8;
requestAnimationFrame(frame);
