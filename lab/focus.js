// 專注時鐘（FOCUS TIDE）畫面：計時、杯中潮水 canvas、背景音合成、通知與本機紀錄。
import { PHASES, clampMins, formatTime, nextPhase, remainingSec, progress, dayKey, weekSummary, streak, pruneLog, cleanTask, minsLabel } from './focus-core.js?v=20261221a';

const $ = (id) => document.getElementById(id);
const body = document.body;
const KEY_STATE = 'focus-tide-state', KEY_SET = 'focus-tide-settings', KEY_LOG = 'focus-tide-log';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const load = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 私密模式：不存也能用 */ } };

const settings = Object.assign({ focus: 25, short: 5, long: 15, longEvery: 4, auto: true, chime: true, sound: 'off' }, load(KEY_SET, {}));
for (const p of ['focus', 'short', 'long']) settings[p] = clampMins(p, settings[p]);
settings.longEvery = Math.min(8, Math.max(2, Math.round(settings.longEvery) || 4));
let log = pruneLog(load(KEY_LOG, []));

const fresh = (phase) => ({ phase, running: false, endAt: null, leftSec: settings[phase] * 60, totalSec: settings[phase] * 60, done: state?.done ?? 0, task: state?.task ?? '' });
let state = null;
state = Object.assign(fresh('focus'), load(KEY_STATE, {}));
if (!PHASES[state.phase]) state = fresh('focus');

const els = {
  time: $('time'), label: $('phase-label'), sub: $('sub'), rounds: $('rounds'), task: $('task'),
  toggle: $('toggle'), toggleLabel: $('toggle-label'), reset: $('reset'), skip: $('skip'),
  modes: $('modes'), sounds: $('sounds'), notify: $('notify'), full: $('full'), toast: $('toast'),
  week: $('week'), list: $('log-list'), empty: $('log-empty'), clear: $('clear-log'), sum: $('settings-sum'),
  auto: $('auto'), chime: $('chime'), canvas: $('tide'), glass: $('timer'),
};

/* ───────── 聲音：結束鈴聲＋背景白噪音（全部即時合成） ───────── */
let ctx = null, master = null, amb = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function chime(kind = 'end') {
  if (!settings.chime || !audio()) return;
  const t0 = ctx.currentTime + 0.02;
  const notes = kind === 'end' ? [76, 79, 84] : [84, 79];
  notes.forEach((m, i) => {
    const f = 440 * 2 ** ((m - 69) / 12), t = t0 + i * 0.16;
    for (const [mul, g] of [[1, 0.22], [2.76, 0.05], [5.4, 0.02]]) {
      const o = ctx.createOscillator(), v = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mul;
      v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / mul + 0.4);
      o.connect(v).connect(master); o.start(t); o.stop(t + 3);
    }
  });
}
function noiseBuffer(type) {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      else { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
    }
  }
  return buf;
}
const bufs = {};
function startAmbient(kind) {
  stopAmbient();
  if (kind === 'off' || !audio()) return;
  const src = ctx.createBufferSource();
  src.buffer = bufs[kind === 'brown' || kind === 'waves' ? 'brown' : 'pink'] ||= noiseBuffer(kind === 'brown' || kind === 'waves' ? 'brown' : 'pink');
  src.loop = true;
  const out = ctx.createGain(); out.gain.value = 0;
  const nodes = [src, out];
  let chain = src;
  if (kind === 'rain') {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    chain.connect(hp); hp.connect(lp); chain = lp; nodes.push(hp, lp);
  } else if (kind === 'waves') {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const swell = ctx.createGain(); swell.gain.value = 0.55;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 0.085; depth.gain.value = 0.45; lfo.connect(depth).connect(swell.gain); lfo.start();
    chain.connect(lp); lp.connect(swell); chain = swell; nodes.push(lp, swell, lfo, depth);
  } else {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    chain.connect(lp); chain = lp; nodes.push(lp);
  }
  chain.connect(out); out.connect(master);
  const vol = { rain: 0.32, waves: 0.55, brown: 0.5 }[kind] || 0.4;
  out.gain.setTargetAtTime(vol, ctx.currentTime, 0.6);
  src.start();
  amb = { kind, out, nodes };
}
function stopAmbient() {
  if (!amb || !ctx) return;
  const a = amb; amb = null;
  a.out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  setTimeout(() => a.nodes.forEach((n) => { try { n.stop?.(); } catch { /* 已停 */ } try { n.disconnect(); } catch { /* 已斷 */ } }), 1200);
}
function syncAmbient() {
  const want = state.running && state.phase === 'focus' ? settings.sound : 'off';
  if ((amb?.kind || 'off') !== want) want === 'off' ? stopAmbient() : startAmbient(want);
}

/* ───────── 畫面同步 ───────── */
let toastTimer = 0;
function toast(msg) {
  els.toast.textContent = msg; els.toast.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => els.toast.classList.remove('on'), 2600);
}
const clock = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function renderStatic() {
  body.dataset.phase = state.phase;
  body.classList.toggle('running', state.running);
  els.label.textContent = PHASES[state.phase].name;
  for (const b of els.modes.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.phase === state.phase));
  for (const b of els.sounds.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.sound === settings.sound));
  els.toggle.setAttribute('aria-pressed', String(state.running));
  $('breath-link').hidden = state.phase === 'focus';
  const left = remainingSec(state, Date.now());
  els.toggleLabel.textContent = state.running ? '暫停' : left < state.totalSec - 0.5 ? '繼續' : '開始';
  const every = settings.longEvery, inCycle = state.done % every || (state.done && state.phase === 'long' ? every : 0);
  els.rounds.innerHTML = Array.from({ length: every }, (_, i) => `<i class="${i < inCycle ? 'on' : ''}"></i>`).join('');
  els.rounds.setAttribute('aria-label', `這一輪完成 ${inCycle} 次專注，共 ${every} 次後長休`);
  els.sum.textContent = `${settings.focus} / ${settings.short} / ${settings.long} 分`;
  for (const row of document.querySelectorAll('.settings .row[data-key]')) row.querySelector('output').textContent = settings[row.dataset.key];
  els.auto.checked = settings.auto; els.chime.checked = settings.chime;
  els.notify.setAttribute('aria-pressed', String(settings.notify && 'Notification' in window && Notification.permission === 'granted'));
}

let lastShown = '';
function renderTime() {
  const left = remainingSec(state, Date.now());
  const txt = formatTime(left);
  if (txt !== lastShown) {
    lastShown = txt;
    els.time.textContent = txt;
    document.title = state.running ? `${txt} · ${PHASES[state.phase].short}｜專注時鐘` : '專注時鐘 | Meng-Chieh';
  }
  const sub = state.running ? `${clock(state.endAt)} 結束${state.task && state.phase === 'focus' ? `・${state.task}` : ''}`
    : left < state.totalSec - 0.5 ? '已暫停' : state.phase === 'focus' ? '按開始，水會慢慢漲滿' : '起來走走，水會慢慢退';
  if (els.sub.textContent !== sub) els.sub.textContent = sub;
  return left;
}

function renderStats() {
  const week = weekSummary(log);
  const today = week[6];
  $('stat-mins').textContent = today.mins;
  $('stat-count').textContent = today.count;
  $('stat-streak').textContent = streak(log);
  const max = Math.max(settings.focus * 4, ...week.map((d) => d.mins));
  const dows = '日一二三四五六';
  els.week.innerHTML = week.map((d, i) => `<div class="day${d.mins ? ' has' : ''}${i === 6 ? ' today' : ''}"><div class="col"><div class="fill" style="height:${Math.max(3, (d.mins / max) * 100).toFixed(1)}%">${d.mins ? `<span class="val">${d.mins}</span>` : ''}</div></div><span class="lab">${i === 6 ? '今' : dows[d.dow]}</span></div>`).join('');
  els.week.setAttribute('aria-label', '最近 7 天專注：' + week.map((d, i) => `${i === 6 ? '今天' : '週' + dows[d.dow]} ${d.mins} 分`).join('、'));
  const todays = log.filter((e) => e.phase === 'focus' && dayKey(e.at) === today.key).slice(-30).reverse();
  els.list.innerHTML = '';
  for (const [i, e] of todays.entries()) {
    const li = document.createElement('li');
    if (i === 0 && e.at > Date.now() - 4000) li.className = 'new';
    const t = document.createElement('time'); t.textContent = clock(e.at); t.dateTime = new Date(e.at).toISOString();
    const n = document.createElement('span'); n.className = 't' + (e.task ? '' : ' none'); n.textContent = e.task || '未命名的專注';
    const m = document.createElement('span'); m.className = 'm'; m.textContent = minsLabel(e.mins);
    li.append(t, n, m); els.list.append(li);
  }
  els.empty.hidden = todays.length > 0;
  els.clear.hidden = log.length === 0;
}

const persist = () => save(KEY_STATE, state);
const saveSettings = () => save(KEY_SET, settings);

/* ───────── 計時邏輯 ───────── */
function setPhase(phase, { keepRunning = false } = {}) {
  const done = state.done, task = state.task;
  state = { phase, running: false, endAt: null, leftSec: settings[phase] * 60, totalSec: settings[phase] * 60, done, task };
  persist(); renderStatic(); renderTime(); syncAmbient(); releaseWake();
  if (keepRunning) start(false);
}
function start(sound = true) {
  if (state.running) return;
  const left = remainingSec(state, Date.now()) || state.totalSec;
  state.running = true; state.endAt = Date.now() + left * 1000; state.leftSec = left;
  if (sound) audio();
  persist(); renderStatic(); syncAmbient(); holdWake();
}
function pause() {
  if (!state.running) return;
  state.leftSec = remainingSec(state, Date.now()); state.running = false; state.endAt = null;
  persist(); renderStatic(); renderTime(); syncAmbient(); releaseWake();
}
function reset() {
  state.running = false; state.endAt = null; state.leftSec = state.totalSec;
  persist(); renderStatic(); renderTime(); syncAmbient(); releaseWake();
}
function complete({ away = false } = {}) {
  const ended = state.phase, mins = Math.round(state.totalSec / 60);
  if (ended === 'focus') {
    state.done += 1;
    log.push({ phase: 'focus', mins, at: away && state.endAt ? state.endAt : Date.now(), task: state.task });
    log = pruneLog(log); save(KEY_LOG, log);
    renderStats();
  }
  const next = nextPhase(ended, state.done, settings.longEvery);
  const msg = ended === 'focus' ? `專注 ${mins} 分完成，休息 ${settings[next]} 分吧` : '休息結束，回來專注';
  if (!away) { chime(ended === 'focus' ? 'end' : 'back'); navigator.vibrate?.([60, 80, 60]); }
  notify(msg);
  toast(away ? `你離開時完成了一段：${msg}` : msg);
  setPhase(next, { keepRunning: settings.auto && !away });
}
function tick() {
  if (state.running && remainingSec(state, Date.now()) <= 0) complete();
  renderTime();
}

/* 螢幕常亮：專注時避免手機自動鎖屏 */
let wake = null;
async function holdWake() { try { if (!wake && 'wakeLock' in navigator && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch { wake = null; } }
function releaseWake() { try { wake?.release(); } catch { /* 已釋放 */ } wake = null; }

/* 通知：只有使用者按鈴鐺開啟後，而且頁面在背景時才跳 */
function notify(msg) {
  if (!settings.notify || !('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
  try { new Notification('專注時鐘', { body: msg, icon: 'favicon.png', tag: 'focus-tide' }); } catch { /* 部分手機只允許 service worker 通知 */ }
}

/* ───────── 杯中潮水 ───────── */
const cv = els.canvas, g = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, shown = 0, bubbles = [], raf = 0, colors = null;
function readColors() {
  const cs = getComputedStyle(body);
  colors = { a: cs.getPropertyValue('--a').trim(), b: cs.getPropertyValue('--b').trim(), c: cs.getPropertyValue('--c').trim(), phase: state.phase };
}
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = els.glass.getBoundingClientRect();
  W = Math.round(r.width * dpr); H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
}
function hexA(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function draw(t) {
  if (!W) resize();
  if (!colors || colors.phase !== state.phase) readColors();
  const left = remainingSec(state, Date.now());
  const p = progress(state.totalSec, left);
  // 專注時水漲滿，休息時水慢慢退：兩段接起來水位是連續的
  const target = state.phase === 'focus' ? p : 1 - p;
  shown += (target - shown) * (reduced.matches ? 1 : 0.06);
  const level = H * (0.9 - shown * 0.82);
  const time = reduced.matches ? 0 : t / 1000;
  const amp = (state.running ? 7 : 4.5) * dpr;
  g.clearRect(0, 0, W, H);

  const wave = (k, speed, phase, a) => {
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 6 * dpr) {
      const y = level + Math.sin(x / W * Math.PI * k + time * speed + phase) * a + Math.sin(x / W * Math.PI * (k * 2.3) - time * speed * 0.7) * a * 0.35;
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.closePath();
  };
  // 後浪
  wave(2.2, 0.9, 1.7, amp * 1.1);
  g.fillStyle = hexA(colors.a, 0.22); g.fill();
  // 前浪：上亮下深的漸層
  wave(1.6, 1.3, 0, amp);
  const grd = g.createLinearGradient(0, level - amp, 0, H);
  grd.addColorStop(0, hexA(colors.a, 0.85)); grd.addColorStop(0.45, hexA(colors.c, 0.62)); grd.addColorStop(1, hexA(colors.b, 0.75));
  g.fillStyle = grd; g.fill();
  // 水面亮線
  g.save(); g.clip();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5 * dpr;
  g.beginPath();
  for (let x = 0; x <= W; x += 6 * dpr) {
    const y = level + Math.sin(x / W * Math.PI * 1.6 + time * 1.3) * amp + Math.sin(x / W * Math.PI * 3.68 - time * 0.91) * amp * 0.35 + 2 * dpr;
    x ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  // 氣泡：專注進行時才冒
  if (!reduced.matches && state.running && bubbles.length < 26 && Math.random() < 0.18) {
    bubbles.push({ x: W * (0.2 + Math.random() * 0.6), y: H + 10 * dpr, r: (1.5 + Math.random() * 3.5) * dpr, v: (0.4 + Math.random() * 0.9) * dpr, w: Math.random() * 6 });
  }
  g.fillStyle = 'rgba(255,255,255,.5)';
  bubbles = bubbles.filter((b) => {
    b.y -= b.v; b.x += Math.sin(time * 2 + b.w) * 0.25 * dpr;
    if (b.y < level + 4 * dpr) return false;
    g.globalAlpha = Math.min(1, (b.y - level) / (40 * dpr)) * 0.7;
    g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
    return true;
  });
  g.globalAlpha = 1;
  g.restore();

  // 外圈進度弧
  const cx = W / 2, cy = H / 2, R = W / 2 - 5 * dpr;
  g.lineWidth = 3 * dpr; g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.08)';
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  if (p > 0.001) {
    g.strokeStyle = hexA(colors.a, 0.95);
    g.shadowColor = colors.a; g.shadowBlur = 12 * dpr;
    g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.stroke();
    g.shadowBlur = 0;
  }
}
function loop(t) {
  raf = 0;
  if (document.visibilityState !== 'visible') return;
  draw(t);
  // 減少動態：只在秒數變化時重畫，不跑連續動畫
  if (reduced.matches) return;
  raf = requestAnimationFrame(loop);
}
const kick = () => { if (!raf && document.visibilityState === 'visible') raf = requestAnimationFrame(loop); };

/* ───────── 事件 ───────── */
els.toggle.addEventListener('click', () => (state.running ? pause() : start()));
els.reset.addEventListener('click', reset);
els.skip.addEventListener('click', () => {
  const next = nextPhase(state.phase, state.phase === 'focus' ? state.done + 1 : state.done, settings.longEvery);
  if (state.phase === 'focus') state.done += 1;
  setPhase(next);
  toast(`跳到${PHASES[next].name}`);
});
els.modes.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-phase]');
  if (b && b.dataset.phase !== state.phase) setPhase(b.dataset.phase);
});
els.sounds.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-sound]');
  if (!b) return;
  settings.sound = b.dataset.sound; saveSettings(); renderStatic();
  if (settings.sound !== 'off') {
    audio();
    if (!(state.running && state.phase === 'focus')) toast('專注計時開始後才會播放');
  }
  syncAmbient();
});
els.task.value = state.task || '';
els.task.addEventListener('input', () => { state.task = cleanTask(els.task.value); persist(); });
els.task.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); els.task.blur(); if (!state.running) start(); } });

els.notify.addEventListener('click', async () => {
  if (!('Notification' in window)) { toast('這個瀏覽器不支援通知'); return; }
  if (settings.notify && Notification.permission === 'granted') { settings.notify = false; saveSettings(); renderStatic(); toast('已關閉時間到通知'); return; }
  let perm = Notification.permission;
  if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch { perm = 'denied'; } }
  settings.notify = perm === 'granted'; saveSettings(); renderStatic();
  toast(perm === 'granted' ? '時間到會跳通知（在別的分頁也收得到）' : '通知被瀏覽器擋下了，可以在網址列旁的設定打開');
});

function toggleZen() {
  const on = !body.classList.contains('zen');
  body.classList.toggle('zen', on);
  if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  if (!on && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  requestAnimationFrame(() => { resize(); kick(); });
}
els.full.addEventListener('click', toggleZen);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && body.classList.contains('zen')) { body.classList.remove('zen'); requestAnimationFrame(() => { resize(); kick(); }); } });

document.querySelector('.settings').addEventListener('click', (e) => {
  const b = e.target.closest('.step button');
  if (!b) return;
  const key = b.closest('.row').dataset.key, d = Number(b.dataset.d);
  if (key === 'longEvery') settings.longEvery = Math.min(8, Math.max(2, settings.longEvery + d));
  else settings[key] = clampMins(key, settings[key] + d);
  saveSettings();
  // 目前這段還沒開始，就直接換成新長度
  if (key === state.phase && !state.running && remainingSec(state, Date.now()) >= state.totalSec - 0.5) setPhase(key);
  renderStatic(); renderStats();
});
els.auto.addEventListener('change', () => { settings.auto = els.auto.checked; saveSettings(); });
els.chime.addEventListener('change', () => { settings.chime = els.chime.checked; saveSettings(); if (settings.chime) chime('back'); });

let clearArmed = 0;
els.clear.addEventListener('click', () => {
  if (!clearArmed) {
    els.clear.textContent = '再按一次清除全部'; els.clear.classList.add('warn');
    clearArmed = setTimeout(() => { clearArmed = 0; els.clear.textContent = '清除'; els.clear.classList.remove('warn'); }, 3000);
    return;
  }
  clearTimeout(clearArmed); clearArmed = 0;
  log = []; save(KEY_LOG, log); els.clear.textContent = '清除'; els.clear.classList.remove('warn');
  renderStats(); toast('紀錄已清除');
});

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) return;
  const k = e.key.toLowerCase();
  if (e.key === ' ' && !e.target.closest('button,summary,a')) { e.preventDefault(); state.running ? pause() : start(); }
  else if (k === 'r') reset();
  else if (k === 's') els.skip.click();
  else if (k === 'f') toggleZen();
  else if (k === 'escape' && body.classList.contains('zen')) toggleZen();
  else if (k === '1' || k === '2' || k === '3') { const ph = ['focus', 'short', 'long'][Number(k) - 1]; if (ph !== state.phase) setPhase(ph); }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { tick(); kick(); if (state.running) holdWake(); }
});
new ResizeObserver(() => { resize(); if (reduced.matches) draw(0); }).observe(els.glass);
reduced.addEventListener?.('change', kick);

/* ───────── 開場 ───────── */
// 重新整理或回來時：時間已到就結算一次（不響鈴），未到就接著跑
if (state.running && remainingSec(state, Date.now()) <= 0) complete({ away: true });
renderStatic(); renderTime(); renderStats();
shown = state.phase === 'focus' ? progress(state.totalSec, remainingSec(state, Date.now())) : 1 - progress(state.totalSec, remainingSec(state, Date.now()));
setInterval(() => { tick(); if (reduced.matches) draw(0); }, 250);
if (state.running) holdWake();
resize(); kick(); if (reduced.matches) draw(0);
