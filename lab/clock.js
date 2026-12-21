// 世界時鐘（WORLD CLOCK）：畫面與互動。邏輯在 clock-core.js。
import { CITIES, cityById, partsIn, offsetMin, fmtOffset, diffLabel, skyPhase, arcPos, isWork, overlapHours, pad2 } from './clock-core.js?v=20261221a';

const KEY = 'mj-clock';
const $ = (id) => document.getElementById(id);
const els = { cities: $('cities'), scrub: $('scrub'), label: $('scrub-label'), now: $('now'), overlap: $('overlap'), meet: $('meet'), add: $('add-city'), share: $('share'), toast: $('toast') };

let state = { list: ['tpe', 'tyo', 'lon', 'nyc'], base: 'tpe' };
let shift = 0; // 分鐘
const cards = new Map();

function load() {
  const m = location.hash.match(/c=([a-z,]+)(?:&b=([a-z]+))?/);
  if (m) {
    const list = m[1].split(',').filter((id, i, a) => cityById(id) && a.indexOf(id) === i);
    if (list.length) { state = { list, base: list.includes(m[2]) ? m[2] : list[0] }; return; }
  }
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.list)) {
      const list = s.list.filter((id) => cityById(id));
      if (list.length) state = { list, base: list.includes(s.base) ? s.base : list[0] };
    }
  } catch { /* 沒存過 */ }
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 無痕模式 */ } };

let toastT;
function toast(msg) {
  els.toast.textContent = msg; els.toast.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => els.toast.classList.remove('on'), 2200);
}

const ARC = { x0: 20, y0: 118, cx: 150, cy: -6, x1: 280 };
function arcPoint(t) {
  const u = 1 - t;
  return [u * u * ARC.x0 + 2 * u * t * ARC.cx + t * t * ARC.x1, u * u * ARC.y0 + 2 * u * t * ARC.cy + t * t * ARC.y0];
}

function buildCard(id) {
  const c = cityById(id);
  const el = document.createElement('article');
  el.className = 'city';
  el.innerHTML = `<div class="stars"></div>
    <svg class="arc" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true"><path d="M${ARC.x0} ${ARC.y0} Q${ARC.cx} ${ARC.cy} ${ARC.x1} ${ARC.y0}"/></svg><span class="orb"></span>
    <div class="city-top"><div><h2>${c.name}</h2><span class="tag"></span></div>
      <button type="button" class="x" aria-label="移除${c.name}">×</button></div>
    <div class="time" aria-live="off"></div>
    <div class="meta"><span class="date"></span><span class="diff"></span></div>
    <div class="strip" aria-hidden="true">${'<i></i>'.repeat(24)}</div>
    <div class="foot-row"><button type="button" class="base-btn"></button><span class="state"></span></div>`;
  el.querySelector('.x').addEventListener('click', () => remove(id));
  el.querySelector('.base-btn').addEventListener('click', () => { state.base = id; save(); paint(true); });
  return el;
}

function renderList() {
  for (const [id, el] of cards) if (!state.list.includes(id)) { el.remove(); cards.delete(id); }
  for (const id of state.list) {
    if (!cards.has(id)) cards.set(id, buildCard(id));
    els.cities.appendChild(cards.get(id));
  }
  els.add.innerHTML = '<option value="">＋ 新增城市</option>' + CITIES.filter((c) => !state.list.includes(c.id)).map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
  els.add.disabled = state.list.length >= CITIES.length;
  for (const el of cards.values()) el.querySelector('.x').hidden = state.list.length <= 1;
}

function remove(id) {
  if (state.list.length <= 1) return;
  state.list = state.list.filter((x) => x !== id);
  if (state.base === id) state.base = state.list[0];
  save(); renderList(); paint(true);
}

const WD = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

function paint(full = false) {
  const t = Date.now() + shift * 60e3;
  const base = cityById(state.base);
  const bOff = offsetMin(t, base.tz);
  const bp = partsIn(t, base.tz);

  for (const id of state.list) {
    const c = cityById(id), el = cards.get(id), p = partsIn(t, c.tz), off = offsetMin(t, c.tz);
    const hour = p.h + p.mi / 60;
    el.className = `city ${skyPhase(hour)}`;
    el.querySelector('.time').innerHTML = `${pad2(p.h)}:${pad2(p.mi)}<small>${shift ? '' : `:${pad2(p.s)}`}</small>`;
    const dayGap = Date.UTC(p.y, p.mo - 1, p.d) - Date.UTC(bp.y, bp.mo - 1, bp.d);
    const dayWord = dayGap > 0 ? '・明天' : dayGap < 0 ? '・昨天' : '';
    el.querySelector('.date').textContent = `${p.mo}/${p.d} ${WD[p.wd]}${id === state.base ? '' : dayWord}`;
    el.querySelector('.diff').textContent = id === state.base ? '基準' : diffLabel(off - bOff);
    const { body, t: at } = arcPos(hour);
    const [x, y] = arcPoint(at);
    const orb = el.querySelector('.orb');
    orb.className = `orb ${body}`;
    orb.style.transform = `translate(calc(${(x / 3).toFixed(2)}cqw - 50%), calc(${y.toFixed(1)}px - 50%))`;
    const st = el.querySelector('.state');
    const sleeping = p.h >= 23 || p.h < 7;
    st.className = `state ${isWork(p.h) ? 'work' : sleeping ? 'sleep' : ''}`;
    st.textContent = isWork(p.h) ? '上班時間' : sleeping ? '休息中' : '醒著';
    if (full || p.s === 0 || shift) {
      el.querySelector('.tag').textContent = fmtOffset(off);
      el.querySelectorAll('.strip i').forEach((cell, h) => { cell.className = `${isWork(h) ? 'w' : ''}${h === p.h ? ' now' : ''}`; });
      const b = el.querySelector('.base-btn');
      b.textContent = id === state.base ? '基準城市' : '設為基準';
      b.setAttribute('aria-pressed', String(id === state.base));
    }
  }

  if (shift === 0) els.label.textContent = `現在・${base.name} ${pad2(bp.h)}:${pad2(bp.mi)}`;
  else {
    const a = Math.abs(shift), h = Math.floor(a / 60), m = a % 60;
    els.label.textContent = `${h ? `${h} 小時 ` : ''}${m ? `${m} 分` : ''}${shift > 0 ? '後' : '前'}・${base.name} ${pad2(bp.h)}:${pad2(bp.mi)}`;
  }
  els.now.hidden = shift === 0;
  if (full) paintOverlap();
}

// 時間軸上的綠色區段＋「大家都在上班」的文字
function paintOverlap() {
  const tzs = state.list.map((id) => cityById(id).tz);
  const nowMs = Date.now();
  const counts = [];
  for (let k = -48; k < 48; k++) { // 每 15 分鐘一格
    const t = nowMs + k * 15 * 60e3;
    counts.push(tzs.filter((tz) => isWork(partsIn(t, tz).h)).length);
  }
  const best = Math.max(...counts);
  const full = best === tzs.length;
  // 連續的格子合併成一段，色條才不會出現接縫
  const runs = [];
  counts.forEach((n, i) => { if (n !== best) return; const r = runs[runs.length - 1]; if (r && r[1] === i) r[1] = i + 1; else runs.push([i, i + 1]); });
  els.overlap.innerHTML = best < 2 && tzs.length > 1 ? '' : runs.map(([a, b]) =>
    `<i class="${full ? '' : 'part'}" style="left:${(a / 96 * 100).toFixed(3)}%;width:${((b - a) / 96 * 100).toFixed(3)}%"></i>`).join('');

  const base = cityById(state.base);
  if (state.list.length < 2) { els.meet.textContent = '再加一個城市，就能比較時差、找共同時段。'; return; }
  const start = Math.ceil(nowMs / 3600e3) * 3600e3;
  const fmt = (k) => { const p = partsIn(start + k * 3600e3, base.tz); return `${pad2(p.h)}:00`; };
  const runsOf = (hrs) => {
    const runs = [];
    for (const k of hrs) { const last = runs[runs.length - 1]; if (last && last[1] === k - 1) last[1] = k; else runs.push([k, k]); }
    return runs.map(([a, b]) => `${fmt(a)}–${fmt(b + 1)}`).join('、');
  };
  const hrs = overlapHours(start, tzs);
  if (hrs.length) {
    els.meet.innerHTML = `接下來 24 小時，大家都在上班的時段是${base.name} <b>${runsOf(hrs)}</b>（共 ${hrs.length} 小時）。`;
    return;
  }
  // 沒有全員重疊：找最多城市同時上班的整點，並說出誰不在
  const per = [];
  for (let k = 0; k < 24; k++) {
    const t = start + k * 3600e3;
    per.push(state.list.filter((id) => isWork(partsIn(t, cityById(id).tz).h)));
  }
  const most = Math.max(...per.map((a) => a.length));
  if (most < 2) { els.meet.textContent = '這幾個城市的上班時間（9:00–18:00）都錯開了，可以拿掉一個城市再看看。'; return; }
  // 同樣多城市的組合裡，優先挑含基準城市、時段最長的那組
  const groups = new Map();
  per.forEach((a, k) => { if (a.length === most) { const g = a.join(); groups.set(g, [...(groups.get(g) || []), k]); } });
  const score = (g) => (g.split(',').includes(state.base) ? 1000 : 0) + groups.get(g).length;
  const key = [...groups.keys()].sort((a, b) => score(b) - score(a))[0];
  const ks = groups.get(key);
  const first = ks[0];
  const missing = state.list.filter((id) => !per[first].includes(id)).map((id) => cityById(id).name).join('、');
  els.meet.innerHTML = `沒有全員都在上班的時段。最多 ${most} 個城市同時上班是${base.name} <b class="part">${runsOf(ks)}</b>，那時${missing}不在上班時間。`;
}

els.scrub.addEventListener('input', () => { shift = +els.scrub.value; paint(true); });
els.now.addEventListener('click', () => { shift = 0; els.scrub.value = '0'; paint(true); });
els.add.addEventListener('change', () => {
  const id = els.add.value;
  if (!id || state.list.includes(id)) return;
  state.list.push(id); save(); renderList(); paint(true);
  toast(`已加入${cityById(id).name}`);
});
els.share.addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#c=${state.list.join(',')}&b=${state.base}`;
  try { await navigator.clipboard.writeText(url); toast('已複製分享連結'); }
  catch { history.replaceState(null, '', url); toast('網址列已換成分享連結，可以直接複製'); }
});

load(); renderList(); paint(true);
let lastMin = new Date().getMinutes();
setInterval(() => {
  const m = new Date().getMinutes();
  if (m !== lastMin) { lastMin = m; paint(true); } else if (shift === 0) paint(false);
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(true); });
