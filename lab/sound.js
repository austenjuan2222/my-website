// 聲景混音台（SOUND SCAPE）：八種聲音全部用 Web Audio 即時合成（噪音＋濾波＋排程事件），不載任何音檔。
import { LAYERS, PRESETS, layerById, normalize, encodeMix, decodeMix, fadeGain, perceptual, isEmpty, presetMatch } from './sound-core.js?v=20261221a';

const $ = (id) => document.getElementById(id);
const KEY = 'sound-scape';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = load();
const fromHash = /#m=([0-9a-k]+)/i.exec(location.hash);
let mix = (fromHash && decodeMix(fromHash[1])) || (saved.mix && normalize(saved.mix)) || { ...PRESETS[0].mix };
let master = Number.isFinite(saved.master) ? Math.min(1, Math.max(0, saved.master)) : 0.8;
let playing = false, timerMins = 0, endAt = NaN;
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ mix, master })); } catch { /* 私密模式 */ } };

/* ───────── 圖示 ───────── */
const ICONS = {
  rain: '<path d="M7 15a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 8a3.5 3.5 0 0 1 .5 7"/><path d="M9 18l-1 2M13 18l-1 2M17 18l-1 2"/>',
  thunder: '<path d="M7 14a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 7a3.5 3.5 0 0 1 .5 7"/><path d="M13 12l-3 5h4l-2 4"/>',
  waves: '<path d="M3 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/><path d="M3 19h6"/>',
  fire: '<path d="M12 21c-4 0-6-2.6-6-6 0-4 4-6 4-10 2 1 3.5 3 3.5 5 1-1 1.5-2 1.5-3 2 2 3 4.5 3 7.5 0 3.6-2.4 6.5-6 6.5z"/><path d="M12 21c-1.6 0-2.6-1.2-2.6-2.7 0-1.8 1.6-2.6 2.6-4.3 1 1.7 2.6 2.5 2.6 4.3 0 1.5-1 2.7-2.6 2.7z"/>',
  stream: '<path d="M4 6c3 0 3 3 6 3s3-3 6-3 3 3 4 3"/><path d="M4 12c3 0 3 3 6 3s3-3 6-3 3 3 4 3"/><path d="M4 18c3 0 3 3 6 3"/>',
  birds: '<path d="M3 11c2-2 4-2 6 0 2-2 4-2 6 0"/><path d="M11 17c1.5-1.5 3-1.5 4.5 0 1.5-1.5 3-1.5 4.5 0"/>',
  cafe: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>',
};

/* ───────── Web Audio：共用噪音 ───────── */
let ctx = null, out = null;
const bufs = {};
function noise(kind) {
  if (bufs[kind]) return bufs[kind];
  const len = ctx.sampleRate * 6, b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.3; }
      else if (kind === 'pink') { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
      else if (kind === 'crackle') { d[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : 0; if (d[i - 1] && !d[i]) d[i] = d[i - 1] * 0.6; }
      else d[i] = w * 0.5;
    }
  }
  return (bufs[kind] = b);
}
let building = null;
function src(kind) { const s = ctx.createBufferSource(); building?.push(s); s.buffer = noise(kind); s.loop = true; s.loopStart = Math.random() * 2; s.start(0, Math.random() * 4); return s; }
function filt(type, f, q = 0.7) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; }
function chain(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
const rand = (a, b) => a + Math.random() * (b - a);

// 每個圖層：建立節點，回傳 { gain, stop }
const BUILD = {
  rain() {
    const g = ctx.createGain(), mod = ctx.createGain(); mod.gain.value = 1;
    chain(src('pink'), filt('highpass', 700), filt('lowpass', 9000), mod, g);
    const s2 = src('white'); const hp = filt('highpass', 4000); const g2 = ctx.createGain(); g2.gain.value = 0.25; chain(s2, hp, g2, g);
    const iv = setInterval(() => mod.gain.setTargetAtTime(rand(0.75, 1.05), ctx.currentTime, 0.3), 400);
    return { gain: g, scale: 0.9, stop: () => clearInterval(iv) };
  },
  thunder() {
    const g = ctx.createGain(), env = ctx.createGain(); env.gain.value = 0;
    chain(src('brown'), filt('lowpass', 140), env, g);
    let t = 0;
    const roll = () => {
      const now = ctx.currentTime, peak = rand(0.6, 1.4);
      env.gain.cancelScheduledValues(now); env.gain.setValueAtTime(env.gain.value, now);
      env.gain.linearRampToValueAtTime(peak, now + rand(0.4, 1.2));
      env.gain.setTargetAtTime(0.0001, now + 1.4, rand(1.2, 2.4));
      t = setTimeout(roll, rand(9000, 22000));
    };
    t = setTimeout(roll, 1500);
    return { gain: g, scale: 2.2, stop: () => clearTimeout(t) };
  },
  waves() {
    const g = ctx.createGain(), sw = ctx.createGain(); sw.gain.value = 0.5;
    const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.frequency.value = 0.09; dep.gain.value = 0.45; lfo.connect(dep).connect(sw.gain); lfo.start();
    const lp = filt('lowpass', 600);
    const lfo2 = ctx.createOscillator(), d2 = ctx.createGain(); lfo2.frequency.value = 0.09; d2.gain.value = 350; lfo2.connect(d2).connect(lp.frequency); lfo2.start();
    chain(src('brown'), lp, sw, g);
    return { gain: g, scale: 1.3, stop: () => { lfo.stop(); lfo2.stop(); } };
  },
  wind() {
    const g = ctx.createGain(), mod = ctx.createGain(); mod.gain.value = 0.6;
    const bp = filt('bandpass', 500, 0.9);
    chain(src('pink'), bp, mod, g);
    const iv = setInterval(() => { const t = ctx.currentTime; bp.frequency.setTargetAtTime(rand(260, 1100), t, 1.2); mod.gain.setTargetAtTime(rand(0.25, 1), t, 1.5); }, 1800);
    return { gain: g, scale: 1.6, stop: () => clearInterval(iv) };
  },
  fire() {
    const g = ctx.createGain();
    const r = ctx.createGain(); r.gain.value = 0.5; chain(src('brown'), filt('lowpass', 260), r, g);
    const c = ctx.createGain(); c.gain.value = 1.4; chain(src('crackle'), filt('highpass', 1200), c, g);
    const iv = setInterval(() => r.gain.setTargetAtTime(rand(0.35, 0.7), ctx.currentTime, 0.4), 700);
    return { gain: g, scale: 1, stop: () => clearInterval(iv) };
  },
  stream() {
    const g = ctx.createGain(), mod = ctx.createGain(); mod.gain.value = 0.8;
    const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.frequency.value = 2.7; dep.gain.value = 0.18; lfo.connect(dep).connect(mod.gain); lfo.start();
    chain(src('white'), filt('bandpass', 1800, 0.6), filt('lowpass', 5000), mod, g);
    const s2 = ctx.createGain(); s2.gain.value = 0.6; chain(src('pink'), filt('bandpass', 700, 1.2), s2, g);
    return { gain: g, scale: 0.8, stop: () => lfo.stop() };
  },
  birds() {
    const g = ctx.createGain();
    let t = 0;
    const chirp = () => {
      const now = ctx.currentTime, n = Math.floor(rand(2, 5)), base = rand(2200, 3600);
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), e = ctx.createGain(), at = now + i * rand(0.09, 0.16);
        o.type = 'sine'; o.frequency.setValueAtTime(base, at); o.frequency.exponentialRampToValueAtTime(base * rand(1.2, 1.6), at + 0.06);
        e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(0.18, at + 0.012); e.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
        o.connect(e).connect(g); o.start(at); o.stop(at + 0.12);
      }
      t = setTimeout(chirp, rand(2500, 8000));
    };
    t = setTimeout(chirp, 600);
    return { gain: g, scale: 0.9, stop: () => clearTimeout(t) };
  },
  cafe() {
    const g = ctx.createGain(), mod = ctx.createGain(); mod.gain.value = 0.7;
    chain(src('pink'), filt('bandpass', 420, 1.4), filt('lowpass', 1600), mod, g);
    const iv = setInterval(() => mod.gain.setTargetAtTime(rand(0.45, 0.9), ctx.currentTime, 0.5), 900);
    let t = 0;
    const clink = () => {
      const now = ctx.currentTime, f = rand(2400, 4200);
      for (const [m, a] of [[1, 0.06], [2.7, 0.02]]) {
        const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = f * m;
        e.gain.setValueAtTime(a, now); e.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
        o.connect(e).connect(g); o.start(now); o.stop(now + 0.4);
      }
      t = setTimeout(clink, rand(1800, 6500));
    };
    t = setTimeout(clink, 1200);
    return { gain: g, scale: 1.6, stop: () => { clearInterval(iv); clearTimeout(t); } };
  },
};
const live = {};

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    out = ctx.createGain(); out.gain.value = 0;
    out.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}
function syncLayers() {
  if (!ctx) return;
  for (const l of LAYERS) {
    const v = mix[l.id] || 0;
    let n = live[l.id];
    if (playing && v > 0) {
      if (!n) { building = []; n = BUILD[l.id](); n.srcs = building; building = null; n.gain.gain.value = 0; n.gain.connect(out); live[l.id] = n; }
      n.gain.gain.setTargetAtTime(perceptual(v) * n.scale, ctx.currentTime, 0.15);
    } else if (n) {
      n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      delete live[l.id];
      setTimeout(() => { n.stop(); for (const s of n.srcs) { try { s.stop(); } catch { /* 已停 */ } } try { n.gain.disconnect(); } catch { /* 已斷 */ } }, 900);
    }
  }
}
function syncMaster() {
  if (!ctx) return;
  const f = fadeGain(endAt, Date.now());
  out.gain.setTargetAtTime(playing ? master * f : 0, ctx.currentTime, 0.2);
}

/* ───────── 畫面 ───────── */
$('layers').innerHTML = LAYERS.map((l) => `
  <article class="tile" data-id="${l.id}" style="--h:${l.hue}">
    <div class="top"><span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[l.id]}</svg></span><span class="pct" id="pct-${l.id}">關</span></div>
    <h2 id="t-${l.id}">${l.name}</h2><p>${l.hint}</p>
    <input type="range" min="0" max="1" step="0.05" value="0" id="v-${l.id}" aria-labelledby="t-${l.id}" style="--h:${l.hue}">
  </article>`).join('');
$('presets').innerHTML = PRESETS.map((p) => `<button type="button" role="radio" data-p="${p.id}" aria-checked="false">${p.name}</button>`).join('');

function render() {
  for (const l of LAYERS) {
    const v = mix[l.id] || 0, inp = $(`v-${l.id}`), tile = inp.closest('.tile');
    if (Number(inp.value) !== v) inp.value = v;
    inp.style.setProperty('--p', v);
    tile.style.setProperty('--v', v);
    tile.classList.toggle('on', v > 0);
    tile.classList.toggle('live', playing);
    $(`pct-${l.id}`).textContent = v ? `${Math.round(v * 100)}%` : '關';
  }
  const pm = presetMatch(mix);
  for (const b of $('presets').querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.p === pm));
  for (const b of $('timer').querySelectorAll('button')) b.setAttribute('aria-checked', String(Number(b.dataset.t) === timerMins));
  $('master').value = master; $('master').style.setProperty('--p', master);
  $('play').setAttribute('aria-pressed', String(playing)); $('play-label').textContent = playing ? '暫停' : '播放';
  document.body.classList.toggle('playing', playing);
  // 背景光暈：取音量最大的兩個圖層的顏色
  const top = LAYERS.filter((l) => mix[l.id]).sort((a, b) => mix[b.id] - mix[a.id]);
  document.documentElement.style.setProperty('--h1', top[0]?.hue ?? 205);
  document.documentElement.style.setProperty('--h2', top[1]?.hue ?? top[0]?.hue ?? 22);
  renderStatus();
}
function renderStatus() {
  let s;
  if (!playing) s = isEmpty(mix) ? '先拉高一個聲音' : '按播放開始';
  else if (Number.isFinite(endAt)) { const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)); s = `播放中・${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} 後慢慢關掉`; }
  else s = '播放中';
  if ($('status').textContent !== s) $('status').textContent = s;
}

let toastT = 0;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); }

function setPlaying(on) {
  if (on && isEmpty(mix)) { toast('先拉高一個聲音'); return; }
  if (on && !ensureCtx()) { toast('這個瀏覽器不支援即時合成聲音'); return; }
  playing = on;
  if (on && timerMins) endAt = Date.now() + timerMins * 60_000;
  if (!on) endAt = NaN;
  syncLayers(); syncMaster(); render();
}

$('play').addEventListener('click', () => setPlaying(!playing));
$('layers').addEventListener('input', (e) => {
  const inp = e.target.closest('input[type=range]'); if (!inp) return;
  const id = inp.closest('.tile').dataset.id;
  mix = normalize({ ...mix, [id]: Number(inp.value) });
  persist(); syncLayers(); render();
});
$('master').addEventListener('input', (e) => { master = Number(e.target.value); persist(); syncMaster(); render(); });
$('presets').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  mix = normalize(PRESETS.find((p) => p.id === b.dataset.p).mix);
  persist(); syncLayers(); render();
  if (!playing) setPlaying(true);
});
$('timer').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-t]'); if (!b) return;
  timerMins = Number(b.dataset.t);
  endAt = playing && timerMins ? Date.now() + timerMins * 60_000 : NaN;
  syncMaster(); render();
  if (timerMins) toast(`${timerMins} 分鐘後會慢慢關掉`);
});
$('clear').addEventListener('click', () => { mix = {}; persist(); setPlaying(false); syncLayers(); render(); });
$('share').addEventListener('click', async () => {
  if (isEmpty(mix)) { toast('先拉高一個聲音'); return; }
  const url = `${location.origin}${location.pathname}#m=${encodeMix(mix)}`;
  try { await navigator.clipboard.writeText(url); toast('混音連結已複製'); }
  catch { history.replaceState(null, '', url); toast('沒辦法自動複製，連結已放在網址列'); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === ' ' && !e.target.closest('button,a,input')) { e.preventDefault(); setPlaying(!playing); }
});

setInterval(() => {
  if (!playing) return;
  if (Number.isFinite(endAt)) {
    if (Date.now() >= endAt) { setPlaying(false); toast('時間到，已經關掉了'); return; }
    syncMaster();
  }
  renderStatus();
}, 1000);

if (fromHash) toast('已載入朋友分享的混音，按播放聽聽看');
render();
