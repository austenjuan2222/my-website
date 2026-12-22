// 首頁右下角的 3D 桌寵「布丁龍」（原創角色）：點它開問答，叫它跳舞就跳一段。
// 首頁 load＋閒置後才動態載入；問答沿用 pet-brain.js 本地答案，對不到再問 PET_AI_ENDPOINT。
import { isDanceRequest, dancePose, DANCE_SECONDS } from './pudding-core.js?v=20261222pd';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
let soundOn = store.get('pudding-sound') === '1';

/* ---------- DOM ---------- */
const root = document.createElement('div');
root.className = 'pd';
root.innerHTML = `
  <section class="pd-chat" id="pd-chat" role="dialog" aria-label="布丁龍：Austen 的網站小幫手">
    <header class="pd-head"><b>布丁龍</b><small>會跳舞的網站小幫手</small><span class="pd-sp"></span>
      <button class="pd-icon" type="button" data-act="sound"></button>
      <button class="pd-icon" type="button" data-act="close" aria-label="關閉對話">✕</button></header>
    <div class="pd-log" aria-live="polite"></div>
    <div class="pd-chips"></div>
    <form class="pd-form"><input type="text" maxlength="200" placeholder="問我問題，或叫我跳舞…" aria-label="輸入問題" enterkeyhint="send"><button type="submit">送出</button></form>
  </section>
  <div class="pd-bubble" aria-hidden="true"></div>
  <button class="pd-stage" type="button" aria-expanded="false" aria-controls="pd-chat" aria-label="布丁龍：點我問問題或叫我跳舞"></button>`;
document.body.appendChild(root);

const stage = root.querySelector('.pd-stage');
const chat = root.querySelector('.pd-chat');
const log = root.querySelector('.pd-log');
const chips = root.querySelector('.pd-chips');
const form = root.querySelector('form');
const input = form.querySelector('input');
const bubble = root.querySelector('.pd-bubble');
const soundBtn = root.querySelector('[data-act="sound"]');

function syncSound() {
  soundBtn.textContent = soundOn ? '🎵' : '🔇';
  soundBtn.setAttribute('aria-label', soundOn ? '關閉跳舞音樂' : '開啟跳舞音樂');
  soundBtn.setAttribute('aria-pressed', String(soundOn));
}
syncSound();

function addMsg(who, text, links) {
  const m = document.createElement('div');
  m.className = 'pd-msg ' + who;
  m.textContent = text;
  if (links && links.length) {
    const box = document.createElement('div');
    box.className = 'pd-links';
    for (const l of links) {
      if (!/^(https:|mailto:|[a-z0-9_-]+\.html|#)/i.test(l.href)) continue;
      const a = document.createElement('a');
      a.href = l.href; a.textContent = l.label;
      box.appendChild(a);
    }
    m.appendChild(box);
  }
  log.appendChild(m);
  log.scrollTop = log.scrollHeight;
  return m;
}

let bubbleTimer = 0;
function say(text, ms = 2600) {
  bubble.textContent = text;
  root.classList.add('pd-say');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => root.classList.remove('pd-say'), ms);
}

/* ---------- 3D：原創布丁龍 ---------- */
let THREE = null, renderer = null, scene, camera, pet, parts = {}, danceStart = -1, running = false, last = 0, clockT = 0;
let lookX = 0, lookY = 0, blinkAt = 2;

function mat(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra }); }

function buildPudding() {
  const g = new THREE.Group();
  const cream = mat(0xfff0c8), caramel = mat(0xb8682a, { roughness: 0.35 }), dark = mat(0x2a1c14, { roughness: 0.3 });
  const blush = mat(0xff9e8f, { transparent: true, opacity: 0.85 }), horn = mat(0xffd98a), belly = mat(0xfffaf0);

  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), cream);
  body.scale.set(1, 0.95, 0.9);
  g.add(body);
  // 焦糖頭頂：上半球微微滴落的蓋子
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.025, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.3), caramel);
  cap.scale.copy(body.scale);
  g.add(cap);
  for (let i = 0; i < 7; i++) {             // 滴下來的焦糖
    const a = (i / 7) * Math.PI * 2 + 0.3, drop = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 3) * 0.025, 12, 10), caramel);
    drop.position.set(Math.sin(a) * 0.83, 0.5 - (i % 3) * 0.06, Math.cos(a) * 0.75);
    drop.scale.y = 1.5;
    g.add(drop);
  }
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 18), belly);
  tummy.position.set(0, -0.28, 0.42); tummy.scale.set(1, 0.9, 0.55);
  g.add(tummy);

  // 小圓角（兩顆）
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 16), horn);
    h.position.set(0.36 * s, 0.98, 0.02); h.rotation.z = -0.35 * s;
    g.add(h);
  }
  // 眼睛（豆豆眼＋亮點）
  const eyes = new THREE.Group();
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), dark);
    e.position.set(0.3 * s, 0.2, 0.84); e.scale.set(0.85, 1.1, 0.5);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat(0xffffff, { emissive: 0xffffff }));
    shine.position.set(0.3 * s + 0.03, 0.25, 0.89);
    eyes.add(e, shine);
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), blush);
    c.position.set(0.52 * s, 0.03, 0.73); c.scale.set(1, 0.6, 0.3);
    g.add(c);
  }
  g.add(eyes);
  // 小嘴（ω 形，用兩段細環）
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 16, Math.PI), dark);
    m.position.set(0.055 * s, 0.06, 0.88); m.rotation.z = Math.PI;
    g.add(m);
  }
  // 手（可擺動）
  const arm = (s) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.82 * s, -0.12, 0.15);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.22, 6, 12), cream);
    a.position.set(0.1 * s, -0.12, 0); a.rotation.z = 0.5 * s;
    pivot.add(a);
    g.add(pivot);
    return pivot;
  };
  parts.armL = arm(-1); parts.armR = arm(1);
  // 腳
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), cream);
    f.position.set(0.38 * s, -0.86, 0.22); f.scale.set(1.1, 0.6, 1.3);
    g.add(f);
  }
  // 小尾巴＋焦糖尾尖
  const tail = new THREE.Group();
  tail.position.set(0, -0.5, -0.8);
  const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 16), cream);
  t1.rotation.x = -2.1; t1.position.set(0, -0.05, -0.18);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), caramel);
  tip.position.set(0, 0.07, -0.42);
  tail.add(t1, tip);
  g.add(tail);
  // 背上一對小翅膀
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10), horn);
    w.position.set(0.5 * s, 0.15, -0.72); w.scale.set(1, 0.7, 0.25); w.rotation.y = 0.6 * s;
    g.add(w);
  }
  parts.eyes = eyes; parts.tail = tail;
  return g;
}

function sizeStage() {
  const r = stage.getBoundingClientRect();
  if (!renderer || !r.width) return;
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
}

async function init3D() {
  try {
    THREE = await import('three');
    const canvas = document.createElement('canvas');
    canvas.className = 'pd-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
    camera.position.set(0, 0.35, 6.2);
    camera.lookAt(0, 0.05, 0);
    scene.add(new THREE.HemisphereLight(0xfff6e0, 0x6a5a80, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd0a0, 1.2);
    rim.position.set(-3, 2, -3);
    scene.add(rim);
    // 腳下的軟影子
    const shadowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    parts.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    parts.shadow.rotation.x = -Math.PI / 2;
    parts.shadow.position.y = -1.02;
    scene.add(parts.shadow);
    pet = buildPudding();
    scene.add(pet);
    stage.appendChild(canvas);
    sizeStage();
    addEventListener('resize', sizeStage);
    addEventListener('pointermove', (e) => {
      lookX = (e.clientX / innerWidth - 0.5) * 2;
      lookY = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    root.classList.add('pd-3d');
    start();
  } catch (err) {
    console.warn('布丁龍 3D 載入失敗，改用文字按鈕', err);
    root.classList.add('pd-flat');
  }
}

function start() { if (renderer && !running) { running = true; last = performance.now(); renderer.setAnimationLoop(frame); } }
function stop() { if (renderer) { running = false; renderer.setAnimationLoop(null); } }

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  clockT += dt;
  let pose = { y: 0, spin: 0, tilt: 0, armL: 0, armR: 0, squash: 1 };
  if (danceStart >= 0) {
    const t = (now - danceStart) / 1000;
    if (t >= DANCE_SECONDS) { danceStart = -1; root.classList.remove('pd-dancing'); stopBeat(); }
    else pose = dancePose(t, reduce);
  } else if (!reduce) {
    const b = Math.sin(clockT * 2.2);
    pose.squash = 1 + b * 0.02;
    pose.armL = 0.12 + b * 0.06; pose.armR = 0.12 - b * 0.06;
  }
  pet.position.y = pose.y;
  pet.rotation.y = pose.spin + (danceStart < 0 ? lookX * 0.35 : 0);
  pet.rotation.x = danceStart < 0 ? lookY * 0.12 : 0;
  pet.rotation.z = pose.tilt;
  pet.scale.set(1 / Math.sqrt(pose.squash), pose.squash, 1 / Math.sqrt(pose.squash));
  parts.armL.rotation.z = -pose.armL * 1.4;
  parts.armR.rotation.z = pose.armR * 1.4;
  parts.tail.rotation.y = reduce ? 0 : Math.sin(clockT * (danceStart >= 0 ? 9 : 2.5)) * 0.35;
  const s = 1 - pose.y * 0.6;
  parts.shadow.scale.set(s, s, s);
  // 眨眼
  if (clockT > blinkAt) { parts.eyes.scale.y = 0.1; if (clockT > blinkAt + 0.12) { parts.eyes.scale.y = 1; blinkAt = clockT + 2.5 + Math.random() * 3; } }
  renderer.render(scene, camera);
}

/* ---------- 跳舞音樂（Web Audio 合成，預設關） ---------- */
let audio = null, beatTimer = 0;
function playBeat() {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const notes = [523, 659, 784, 659, 587, 698, 880, 698];
    let i = 0;
    const tick = () => {
      const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.value = notes[i % notes.length];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.25);
      if (i % 2 === 0) {                     // 低音鼓
        const k = audio.createOscillator(), kg = audio.createGain();
        k.frequency.setValueAtTime(140, t); k.frequency.exponentialRampToValueAtTime(45, t + 0.15);
        kg.gain.setValueAtTime(0.35, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        k.connect(kg); kg.connect(audio.destination); k.start(t); k.stop(t + 0.2);
      }
      i++;
    };
    tick();
    clearInterval(beatTimer);
    beatTimer = setInterval(tick, 250);
  } catch {}
}
function stopBeat() { clearInterval(beatTimer); beatTimer = 0; }

const DANCE_LINES = ['看我的布丁搖擺！', '左扭扭，右扭扭～', '轉圈圈！焦糖不要甩出去', '跳完了，有點喘 (๑•̀ㅂ•́)و✧'];
function dance() {
  danceStart = performance.now();
  root.classList.add('pd-dancing');
  stopBeat(); playBeat();
  say(DANCE_LINES[Math.floor(Math.random() * 3)], 3000);
  setTimeout(() => { if (danceStart < 0) say(DANCE_LINES[3]); }, DANCE_SECONDS * 1000 + 80);
  if (!renderer) say('跳舞中（想像一下）💃', 2500);
}

/* ---------- 問答 ---------- */
const AI_URL = window.PET_AI_ENDPOINT || '';
async function askAI(q) {
  if (!AI_URL) throw new Error('no ai');
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(AI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q }), signal: ctl.signal });
    if (!r.ok) throw new Error('ai ' + r.status);
    const j = await r.json();
    if (!j || typeof j.answer !== 'string' || !j.answer.trim()) throw new Error('empty');
    return j.answer.trim().slice(0, 800);
  } finally { clearTimeout(timer); }
}

const SELF = { id: 'pudding', text: '我是布丁龍 🍮 住在首頁右下角的 3D 小幫手。可以問我 Austen 的事、網站有哪些作品，或叫我跳舞！' };
let busy = false;
async function ask(raw) {
  const q = String(raw || '').trim().slice(0, 200);
  if (!q || busy) return;
  busy = true;
  addMsg('me', q);
  input.value = '';
  if (isDanceRequest(q)) {
    dance();
    setTimeout(() => { addMsg('bot', '好！看我跳 💃（音樂可以按右上角 🔇 打開）'); busy = false; }, 250);
    return;
  }
  const typing = addMsg('bot typing', '布丁龍想一下…');
  let local = window.PetBrain ? window.PetBrain.answer(q) : { id: 'fallback', text: '問答資料還沒載入，等一下再問我。' };
  if (local.id === 'pet' || /你是誰|布丁龍/.test(q)) local = SELF;
  let text = local.text, links = local.links;
  if (local.id === 'fallback' && AI_URL) {
    try { text = await askAI(q); links = null; } catch {}
  } else {
    await new Promise((r) => setTimeout(r, 300));
  }
  typing.remove();
  addMsg('bot', text, links);
  say('懂了！', 1200);
  busy = false;
}

const CHIPS = [['跳舞！', '跳舞'], ['Austen 是誰', 'Austen 是誰'], ['有哪些作品', '網站有哪些工具'], ['怎麼聯絡他', '怎麼聯絡他']];
for (const [label, q] of CHIPS) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label;
  b.addEventListener('click', () => ask(q));
  chips.appendChild(b);
}

let greeted = false;
function setOpen(open) {
  root.classList.toggle('pd-open', open);
  stage.setAttribute('aria-expanded', String(open));
  if (open && !greeted) { greeted = true; addMsg('bot', '嗨，我是布丁龍 🍮 想問 Austen 什麼？也可以叫我跳舞！'); }
  if (open && matchMedia('(hover: hover)').matches) setTimeout(() => input.focus({ preventScroll: true }), 60);
}
stage.addEventListener('click', () => setOpen(!root.classList.contains('pd-open')));
root.querySelector('[data-act="close"]').addEventListener('click', () => { setOpen(false); stage.focus(); });
soundBtn.addEventListener('click', () => { soundOn = !soundOn; store.set('pudding-sound', soundOn ? '1' : '0'); syncSound(); if (!soundOn) stopBeat(); else if (danceStart >= 0) playBeat(); });
form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('pd-open')) { setOpen(false); stage.focus(); } });

init3D().then(() => {
  if (!store.get('pudding-seen')) { store.set('pudding-seen', '1'); setTimeout(() => say('點我！我會跳舞喔', 4000), 900); }
});
