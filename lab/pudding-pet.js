// 首頁桌寵共用一個畫布、一套問答和音樂，只更新當前角色。
import { isDanceRequest, dancePose, DANCE_SECONDS } from './pudding-core.js?v=20261222pd';
import { createBuddy, BUDDY_SECONDS, STREET_SECONDS } from './yellow-buddy.js?v=20261222y4';

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};
let soundChoice = store.get('pudding-sound');
let yellow = store.get('pd-character') !== 'pudding';
const petName = () => yellow ? '小黃' : '布丁龍';
let routine = 'classic', danceStart = -1, danceTimer = 0, track = null;
// 第一次點播街舞時播放原曲。其他舞曲沿用原本的靜音預設，手動設定對所有舞曲生效。
const soundEnabled = () => soundChoice === null ? yellow && (danceStart < 0 || routine === 'street') : soundChoice === '1';

/* ---------- DOM ---------- */
const root = document.createElement('div');
root.className = 'pd';
root.innerHTML = `
  <button class="pd-stage" type="button" aria-expanded="false" aria-controls="pd-chat" aria-haspopup="dialog"></button>
  <div class="pd-controls">
    <button class="pd-play" type="button" data-act="dance"><span></span></button>
  </div>
  <section class="pd-chat" id="pd-chat" role="dialog" aria-labelledby="pd-name" hidden>
    <header class="pd-head">
      <b id="pd-name"></b>
      <button class="pd-switch" type="button" data-act="switch"></button>
      <button class="pd-icon" type="button" data-act="sound">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z"/>
          <path class="pd-on" d="M16 8q4 4 0 8m3-11q7 7 0 14"/>
          <path class="pd-off" d="m16 10 5 5m0-5-5 5"/>
        </svg>
      </button>
      <button class="pd-icon" type="button" data-act="close" aria-label="關閉對話">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
    </header>
    <div class="pd-log" role="log" aria-live="polite"></div>
    <div class="pd-chips">
      <button type="button" data-act="dance"><span></span></button>
      <button type="button" data-act="classic"><span></span></button>
    </div>
    <form class="pd-form"><input type="text" maxlength="200" placeholder="問我問題，或叫我跳舞…" aria-label="輸入問題" enterkeyhint="send"><button type="submit">送出</button></form>
  </section>`;
document.body.appendChild(root);

const stage = root.querySelector('.pd-stage');
const chat = root.querySelector('.pd-chat');
const log = root.querySelector('.pd-log');
const chips = root.querySelector('.pd-chips');
const form = root.querySelector('form');
const input = form.querySelector('input');
const switchBtn = root.querySelector('[data-act="switch"]');
const soundBtn = root.querySelector('[data-act="sound"]');
const quickSound = soundBtn.cloneNode(true);
quickSound.dataset.act = 'sound-quick';
root.querySelector('.pd-controls').appendChild(quickSound);
const playBtn = root.querySelector('.pd-play');
const mainDance = chips.querySelector('[data-act="dance"]');
const classicDance = chips.querySelector('[data-act="classic"]');

function syncSound() {
  const unavailable = danceStart >= 0 && routine === 'street' && !track;
  const on = soundEnabled() && !unavailable;
  for (const button of [soundBtn, quickSound]) {
    button.title = unavailable ? '音樂載入失敗，請重新播放舞蹈' : on ? '關閉跳舞音樂' : '開啟跳舞音樂';
    button.disabled = unavailable;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(on));
  }
}

function syncCharacter() {
  root.dataset.character = yellow ? 'yellow' : 'pudding';
  root.querySelector('#pd-name').textContent = petName();
  switchBtn.textContent = yellow ? '換成布丁龍' : '換成小黃';
  stage.title = `找${petName()}聊天`;
  stage.setAttribute('aria-label', stage.title);
  syncDance();
}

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
      // 本地問答沿用關於頁的資料，頁內錨點也要連回該頁。
      a.href = l.href.startsWith('#') ? 'about.html' + l.href : l.href;
      a.textContent = l.label;
      box.appendChild(a);
    }
    m.appendChild(box);
  }
  log.appendChild(m);
  log.scrollTop = log.scrollHeight;
  return m;
}

/* ---------- 3D：原創布丁龍 ---------- */
let THREE = null, renderer = null, scene, camera, pet, parts = {}, running = false, last = 0, clockT = 0;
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

function initPudding() {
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
}

function sizeStage() {
  const size = stage.clientHeight;
  if (!size || document.hidden) {
    stopDance();
    if (running) renderer.setAnimationLoop(null);
    running = false;
    return;
  }
  if (!renderer) return;
  last = 0; // 下一幀立即重畫，避免畫布改尺寸後出現空白。
  renderer.setSize(size, size, false);
  if (!running) {
    running = true;
    renderer.setAnimationLoop(frame);
  }
}

// 沒有 WebGL 時以同一套舞步預先繪製的透明動畫替代。
function fallback() {
  if (renderer) renderer.setAnimationLoop(null);
  renderer = null;
  running = false;
  stopDance();
  yellow = true;
  syncCharacter();
  switchBtn.hidden = true;
  root.classList.remove('pd-3d');
  root.classList.add('pd-flat');
  const img = new Image();
  img.className = 'pd-canvas';
  img.alt = '';
  stage.replaceChildren(img);
  syncImage();
}

function playhead(now) {
  if (danceStart < 0) return -1;
  return track ? track.currentTime : Math.max(0, (now - danceStart) / 1000);
}

// 沒有 WebGL 時依同一個音樂時間取出對應畫格，慢速網路或緩衝後也能追上。
// 每張圖有 8 × 6 格（4 秒），只保留本段和下一段。
let stopSprites;
function startSprites(img) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  canvas.className = 'pd-canvas';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden','true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  stage.appendChild(canvas);
  let raf, lastFrame = -1;
  const sheets = new Map();
  function sheet(i) {
    if (!sheets.has(i)) {
      const page = new Image();
      page.src = `lab/img/street-${i}.webp?v=20261222y4`;
      sheets.set(i, page);
    }
    return sheets.get(i);
  }
  function draw(now) {
    raf = requestAnimationFrame(draw);
    const n = Math.min(380, Math.floor(playhead(now) * 12));
    if (lastFrame === n) return;
    const i = Math.floor(n / 48);
    for (const key of sheets.keys()) if (key !== i && key !== i+1) sheets.delete(key);
    const page = sheet(i);
    if (n % 48 >= 18 && i < 7) sheet(i+1);
    if (!page.complete || !page.naturalWidth) return;
    ctx.clearRect(0,0,256,256);
    ctx.drawImage(page, (n % 8)*256, Math.floor(n%48/8)*256, 256,256, 0,0,256,256);
    lastFrame = n;
    img.hidden = true;
    canvas.hidden = false;
  }
  draw(performance.now());
  return () => {
    cancelAnimationFrame(raf);
    canvas.remove();
    img.hidden = false;
  };
}

function syncImage() {
  const img = stage.querySelector('img');
  if (!img) return;
  const animated = danceStart >= 0 && !motion.matches;
  if (animated && routine === 'street') {
    stopSprites ??= startSprites(img);
    return;
  }
  stopSprites?.();
  stopSprites = null;
  const src = `lab/img/yellow-${animated ? 'dance' : 'buddy'}.webp?v=20261222y2`;
  if (img.getAttribute('src') !== src) img.src = src;
}

let buddy;
async function init3D() {
  try {
    THREE = await import('three');
    const canvas = document.createElement('canvas');
    canvas.className = 'pd-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context) return fallback();
    renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, Math.max(devicePixelRatio || 1, 1.5)));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    canvas.addEventListener('webglcontextlost', fallback, { once: true });
    buddy = createBuddy(THREE);
    stage.appendChild(canvas);
    addEventListener('pointermove', (e) => {
      lookX = (e.clientX / innerWidth - 0.5) * 2;
      lookY = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
    root.classList.add('pd-3d');
    sizeStage();
  } catch (err) {
    console.warn('桌寵 3D 載入失敗，改用動畫', err);
    fallback();
  }
}

function frame(now) {
  // 街舞直接讀原曲的播放位置。緩衝或畫面掉幀都不會讓舞步跑到音樂前面。
  const dt = (now - last) / 1000;
  if (danceStart < 0 && last && (motion.matches || dt < 1 / 24)) return;
  last = now;
  clockT += Math.min(dt, 0.1);
  const reduce = motion.matches;
  const danceTime = playhead(now);
  if (clockT > blinkAt + 0.18) blinkAt = clockT + 2.5 + Math.random() * 3;
  const blink = reduce ? 0 : Math.max(0, 1 - Math.abs(clockT - blinkAt - 0.09) / 0.09);
  if (yellow) {
    renderer.toneMapping = THREE.NoToneMapping;
    buddy.pose({ time: clockT, danceTime, routine, reduce, lookX, lookY, blink });
    renderer.render(buddy.scene, buddy.camera);
    return;
  }
  if (!pet) initPudding();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let pose = { y: 0, spin: 0, tilt: 0, armL: 0, armR: 0, squash: 1 };
  if (danceTime >= 0) {
    pose = dancePose(danceTime, reduce);
  } else if (!reduce) {
    const b = Math.sin(clockT * 2.2);
    pose.squash = 1 + b * 0.02;
    pose.armL = 0.12 + b * 0.06; pose.armR = 0.12 - b * 0.06;
  }
  pet.position.y = pose.y;
  pet.rotation.y = pose.spin + (!reduce && danceStart < 0 ? lookX * 0.35 : 0);
  pet.rotation.x = !reduce && danceStart < 0 ? lookY * 0.12 : 0;
  pet.rotation.z = pose.tilt;
  pet.scale.set(1 / Math.sqrt(pose.squash), pose.squash, 1 / Math.sqrt(pose.squash));
  parts.armL.rotation.z = -pose.armL * 1.4;
  parts.armR.rotation.z = pose.armR * 1.4;
  parts.tail.rotation.y = reduce ? 0 : Math.sin(clockT * (danceStart >= 0 ? 9 : 2.5)) * 0.35;
  const s = 1 - pose.y * 0.6;
  parts.shadow.scale.set(s, s, s);
  parts.eyes.scale.y = 1 - blink * 0.9;
  renderer.render(scene, camera);
}

/* ---------- 街舞原曲（按下播放時才載入） ---------- */
function releaseTrack() {
  if (!track) return;
  const el = track;
  track = null;
  el.onended = el.onpause = el.onerror = el.onplaying = el.ontimeupdate = null;
  el.pause();
  el.replaceChildren();
  el.load();
  el.remove();
}

function playStreet() {
  const el = new Audio();
  track = el;
  el.hidden = true;
  el.muted = !soundEnabled();
  for (const [extension, type] of [['m4a', 'audio/mp4; codecs="mp4a.40.2"'], ['mp3', 'audio/mpeg']]) {
    const source = document.createElement('source');
    source.type = type;
    source.src = `lab/audio/yellow-street.${extension}?v=20261222y2`;
    el.appendChild(source);
  }
  root.appendChild(el);

  // 沒有可用的解碼器、瀏覽器拒播或長時間斷線時，從原本的秒數繼續無聲表演。
  function silent() {
    if (el !== track) return;
    const elapsed = Math.min(STREET_SECONDS, el.currentTime);
    releaseTrack();
    danceStart = performance.now() - elapsed * 1000;
    clearTimeout(danceTimer);
    danceTimer = setTimeout(stopDance, (STREET_SECONDS - elapsed) * 1000);
    syncSound();
    syncImage();
  }
  function watchProgress() {
    clearTimeout(danceTimer);
    const checkedTime = el.currentTime;
    danceTimer = setTimeout(() => {
      if (track !== el) return;
      if (el.currentTime > checkedTime) watchProgress();
      else silent();
    }, 4500);
  }
  el.onended = stopDance;
  // 多個 source 都失敗時，部分瀏覽器只對最後一個 source 發出錯誤。
  el.onerror = el.lastElementChild.onerror = silent;
  el.onplaying = () => {
    el.onpause = () => { if (!el.error) stopDance(); };
  };
  el.ontimeupdate = watchProgress;
  watchProgress();
  el.play().catch(silent);
}

/* ---------- 扭腰舞、布丁龍的合成節拍 ---------- */
let audio = null, beatBus = null;
function playBeat() {
  if (!soundEnabled()) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const notes = [523, 659, 784, 659, 587, 698, 880, 698];
    beatBus = audio.createGain();
    beatBus.connect(audio.destination);
    const elapsed = (performance.now() - danceStart) / 1000;
    const start = audio.currentTime - elapsed;
    for (let i = Math.max(0, Math.ceil((elapsed - 0.03) * 4)); i < danceLength() * 4; i++) {
      const t = Math.max(audio.currentTime, start + i / 4), o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.value = notes[i % notes.length];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(beatBus); o.start(t); o.stop(t + 0.25);
      if (i % 2 === 0) {                     // 低音鼓
        const k = audio.createOscillator(), kg = audio.createGain();
        k.frequency.setValueAtTime(140, t); k.frequency.exponentialRampToValueAtTime(45, t + 0.15);
        kg.gain.setValueAtTime(0.35, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        k.connect(kg); kg.connect(beatBus); k.start(t); k.stop(t + 0.2);
      }
    }
  } catch {}
}

function stopBeat() {
  beatBus?.disconnect();
  beatBus = null;
}

const danceLength = () => yellow ? BUDDY_SECONDS : DANCE_SECONDS;
function syncDance() {
  last = 0;
  const playing = danceStart >= 0;
  const before = stage.getBoundingClientRect();
  root.classList.toggle('pd-dancing', playing);
  if (playing) root.dataset.routine = routine;
  else delete root.dataset.routine;
  classicDance.hidden = !yellow;
  function label(button, text, active) {
    button.classList.toggle('pd-stop', active);
    button.firstElementChild.textContent = active ? '停止' : text;
  }
  label(playBtn, '跳舞', playing);
  label(mainDance, yellow ? '街舞' : '跳舞', playing && (!yellow || routine === 'street'));
  label(classicDance, '扭腰舞', playing && routine === 'classic');
  syncSound();
  syncImage();
  // 僅改變一次畫布解析度，再以合成器完成出場，避免逐幀重設 WebGL。
  const after = stage.getBoundingClientRect();
  if (!motion.matches && before.height && after.height && before.height !== after.height) {
    const move = `translate(${before.right - after.right}px, ${before.bottom - after.bottom}px)`;
    stage.animate?.([{ transform: `${move} scale(${before.height / after.height})` }, { transform: 'none' }],
      { duration: 240, easing: 'cubic-bezier(.2,.85,.3,1)' });
  }
}

function clearPlayback() {
  clearTimeout(danceTimer);
  releaseTrack();
  stopBeat();
}

function stopDance() {
  if (danceStart < 0) return;
  clearPlayback();
  danceStart = -1;
  routine = 'classic';
  syncDance();
}

function dance(name = 'street') {
  clearPlayback();
  routine = yellow ? name : 'classic';
  danceStart = performance.now();
  if (routine === 'street') playStreet();
  else {
    playBeat();
    danceTimer = setTimeout(stopDance, danceLength() * 1000);
  }
  syncDance();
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

let busy = false;
async function ask(raw) {
  const q = String(raw || '').trim().slice(0, 200);
  if (!q) return;
  const stop = /停(?:止)?(?:跳|下|舞)|別跳|不要跳|^(?:停(?:止)?|stop)[！!。]?$/i.test(q);
  const classic = /扭腰|扭一扭|搖擺一下/.test(q);
  if (stop || isDanceRequest(q) || classic || /街舞/.test(q)) {
    input.value = '';
    addMsg('me', q);
    if (stop) {
      stopDance();
      addMsg('bot', '好，休息一下。');
    } else {
      dance(classic ? 'classic' : 'street');
      addMsg('bot', !yellow ? '看我的布丁搖擺！' : classic ? '手放頭後面，跟我一起搖！' : '跟著節拍，來跳街舞！');
    }
    return;
  }
  if (busy) return;
  busy = true;
  addMsg('me', q);
  input.value = '';
  const typing = addMsg('bot typing', `${petName()}想一下…`);
  let local = window.PetBrain ? window.PetBrain.answer(q) : { id: 'fallback', text: '問答資料還沒載入，等一下再問我。' };
  if (local.id === 'pet' || /你是誰|布丁龍|小黃/.test(q)) {
    local = { id: 'self', text: `我是${petName()}，住在首頁右下角。你可以問我 Austen 的事，或叫我跳舞！` };
  }
  let text = local.text, links = local.links;
  if (local.id === 'fallback' && AI_URL) {
    try { text = await askAI(q); links = null; } catch {}
  } else {
    await new Promise((r) => setTimeout(r, 300));
  }
  typing.remove();
  addMsg('bot', text, links);
  busy = false;
}

const CHIPS = [['Austen 是誰', 'Austen 是誰'], ['作品', '網站有哪些工具'], ['聯絡方式', '怎麼聯絡他']];
for (const [label, q] of CHIPS) {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label;
  b.addEventListener('click', () => ask(q));
  chips.appendChild(b);
}

function setOpen(open) {
  root.classList.toggle('pd-open', open);
  chat.hidden = !open;
  stage.setAttribute('aria-expanded', String(open));
  if (open) {
    if (!log.firstChild) addMsg('bot', `嗨，我是${petName()}！想看我跳舞，還是聊聊 Austen 的作品？`);
    log.scrollTop = log.scrollHeight;
    const focus = matchMedia('(hover: hover)').matches ? input : switchBtn.hidden ? soundBtn : switchBtn;
    focus.focus({ preventScroll: true });
  } else {
    stage.focus({ preventScroll: true });
  }
}

stage.addEventListener('click', () => setOpen(chat.hidden));
root.querySelector('[data-act="close"]').addEventListener('click', () => setOpen(false));
switchBtn.addEventListener('click', () => {
  stopDance();
  yellow = !yellow;
  last = 0;
  syncCharacter();
  store.set('pd-character', root.dataset.character);
  addMsg('bot', `換我了！我是${petName()}。`);
});
playBtn.addEventListener('click', () => danceStart < 0 ? dance() : stopDance());
mainDance.addEventListener('click', () => danceStart >= 0 && (!yellow || routine === 'street') ? stopDance() : dance());
classicDance.addEventListener('click', () => danceStart >= 0 && routine === 'classic' ? stopDance() : dance('classic'));
function toggleSound() {
  soundChoice = soundEnabled() ? '0' : '1';
  store.set('pudding-sound', soundChoice);
  syncSound();
  if (track) track.muted = !soundEnabled();
  else if (!soundEnabled()) stopBeat();
  else if (danceStart >= 0 && routine === 'classic') playBeat();
}
soundBtn.addEventListener('click', toggleSound);
quickSound.addEventListener('click', toggleSound);
form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });

// 對話裡捲動與移動游標不應切換後方的作品。
chat.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
root.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation();
  if (e.key !== 'Escape' || e.isComposing) return;
  if (!chat.hidden) setOpen(false);
  else stopDance();
});
document.addEventListener('pointerdown', e => {
  if (!chat.hidden && !root.contains(e.target)) setOpen(false);
});
document.addEventListener('visibilitychange', sizeStage);
window.addEventListener('blur', stopDance);
window.addEventListener('pagehide', stopDance);
motion.addEventListener('change', () => { last = 0; syncImage(); });
new ResizeObserver(sizeStage).observe(stage);

syncCharacter();
init3D();
