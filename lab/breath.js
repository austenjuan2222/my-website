// 呼吸練習（BREATH LOOP）畫面：光花開合、提示字、柔和音調、震動、今日練習分鐘。
import { PATTERNS, patternById, phaseAt, sessionLength, secLabel, fmtClock } from './breath-core.js?v=20261221a';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const KEY = 'breath-loop', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = load();
const st = { pattern: patternById(saved.pattern).id, mins: [1, 3, 5].includes(saved.mins) ? saved.mins : 3, sound: saved.sound !== false };
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), pattern: st.pattern, mins: st.mins, sound: st.sound })); } catch { /* 私密模式 */ } };

const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function todayMins() { const s = load(); return s.day === dayKey() ? s.todayMins || 0 : 0; }
function addToday(m) { const s = load(); const base = s.day === dayKey() ? s.todayMins || 0 : 0; try { localStorage.setItem(KEY, JSON.stringify({ ...s, day: dayKey(), todayMins: Math.round((base + m) * 10) / 10 })); } catch { /* 私密模式 */ } }

/* ───────── 控制列 ───────── */
$('patterns').innerHTML = PATTERNS.map((p) => `<button type="button" role="radio" data-p="${p.id}" aria-checked="false">${p.name}</button>`).join('');
function renderControls() {
  for (const b of $('patterns').querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.p === st.pattern));
  for (const b of $('mins').querySelectorAll('button')) b.setAttribute('aria-checked', String(Number(b.dataset.m) === st.mins));
  $('hint').textContent = patternById(st.pattern).hint;
  $('sound').setAttribute('aria-pressed', String(st.sound));
  const t = todayMins();
  $('today').textContent = t ? `今天已經練習 ${t} 分鐘` : '';
}
$('patterns').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || run) return; st.pattern = b.dataset.p; persist(); renderControls(); });
$('mins').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || run) return; st.mins = Number(b.dataset.m); persist(); renderControls(); });
$('sound').addEventListener('click', () => { st.sound = !st.sound; persist(); renderControls(); if (!st.sound) toneOff(); });

/* ───────── 音調：一個隨呼吸升降的柔和正弦波 ───────── */
let ctx = null, osc = null, gain = null, lp = null;
function toneOn() {
  if (!st.sound) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ||= new AC();
  if (ctx.state === 'suspended') ctx.resume();
  if (osc) return;
  osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 174;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 261.6; // 加一個五度的淡淡和聲
  const g2 = ctx.createGain(); g2.gain.value = 0.25;
  lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  gain = ctx.createGain(); gain.gain.value = 0;
  osc.connect(lp); o2.connect(g2).connect(lp); lp.connect(gain).connect(ctx.destination);
  osc.start(); o2.start(); osc._pair = o2;
}
function toneOff() {
  if (!osc || !ctx) return;
  const o = osc, g = gain; osc = null;
  g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  setTimeout(() => { try { o.stop(); o._pair.stop(); } catch { /* 已停 */ } }, 900);
}
function toneFollow(open) {
  if (!osc || !ctx) return;
  const t = ctx.currentTime;
  osc.frequency.setTargetAtTime(174 + open * 46, t, 0.08);
  osc._pair.frequency.setTargetAtTime(261.6 + open * 69, t, 0.08);
  gain.gain.setTargetAtTime(0.025 + open * 0.06, t, 0.12);
}

/* ───────── 練習 ───────── */
let run = null, raf = 0;
const flower = $('flower');
const setOpen = (o) => { flower.style.setProperty('--o', o.toFixed(4)); root.style.setProperty('--o', o.toFixed(3)); };

function start() {
  const p = patternById(st.pattern);
  run = { p, t0: performance.now(), total: sessionLength(p, st.mins), lastIdx: -1, lastCycle: 0 };
  document.body.classList.add('on');
  $('start').setAttribute('aria-pressed', 'true'); $('start-label').textContent = '停止';
  $('progress').hidden = false;
  toneOn();
  wakeOn();
  cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
}
function stop(done = false) {
  if (!run) return;
  const elapsed = done ? run.total : (performance.now() - run.t0) / 1000;
  const breaths = run.lastCycle + (done ? 1 : 0);
  if (elapsed > 20) addToday(Math.round((elapsed / 60) * 10) / 10);
  run = null;
  document.body.classList.remove('on');
  $('start').setAttribute('aria-pressed', 'false'); $('start-label').textContent = done ? '再一次' : '開始';
  $('progress').hidden = true;
  toneOff(); wakeOff();
  $('cue').textContent = done ? '完成' : '先到這裡';
  $('cue-sub').textContent = done ? `${fmtClock(elapsed)}・${breaths} 輪呼吸，感覺怎麼樣？` : `練習了 ${fmtClock(elapsed)}`;
  renderControls();
  cancelAnimationFrame(raf); raf = requestAnimationFrame(idle);
}

function frame(now) {
  if (!run) return;
  const t = (now - run.t0) / 1000;
  if (t >= run.total) { setOpen(0); stop(true); return; }
  const s = phaseAt(run.p, t);
  setOpen(s.open);
  toneFollow(s.open);
  if (s.index !== run.lastIdx) {
    run.lastIdx = s.index;
    $('cue').textContent = s.label;
    navigator.vibrate?.(s.kind === 'in' ? 18 : s.kind === 'out' ? [10, 60, 10] : 8);
  }
  run.lastCycle = s.cycle;
  const sub = `${secLabel(s.left)}・剩 ${fmtClock(run.total - t)}`;
  if ($('cue-sub').textContent !== sub) $('cue-sub').textContent = sub;
  $('bar').style.width = `${((t / run.total) * 100).toFixed(2)}%`;
  raf = requestAnimationFrame(frame);
}

// 還沒開始時，花慢慢地微微呼吸
function idle(now) {
  if (run) return;
  setOpen(reduced.matches ? 0.3 : 0.22 + Math.sin(now / 1800) * 0.1);
  if (!reduced.matches) raf = requestAnimationFrame(idle);
}

$('start').addEventListener('click', () => (run ? stop(false) : start()));
document.addEventListener('keydown', (e) => {
  if (e.key === ' ' && !e.target.closest('button,a,input')) { e.preventDefault(); run ? stop(false) : start(); }
  if (e.key === 'Escape' && run) stop(false);
});
// 切到背景時 rAF 會停：回來時直接接上正確的時間點；太久沒回來就結束
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !run) return;
  if ((performance.now() - run.t0) / 1000 >= run.total) stop(true);
  else { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
});

let wake = null;
async function wakeOn() { try { if ('wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); } catch { wake = null; } }
function wakeOff() { try { wake?.release(); } catch { /* 已釋放 */ } wake = null; }

renderControls();
raf = requestAnimationFrame(idle);
