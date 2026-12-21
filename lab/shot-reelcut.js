// 截圖工作台的動態外觀（載入畫面、頁首、跑馬燈、時間軸飛入句子、3D 鑰匙圈）。
// 只加裝飾，不碰 shot.js 的工具邏輯。參考 MotionSites Reelcut 風格。
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isPhone = () => innerWidth <= 820;
const EXPO_OUT = 'cubic-bezier(.16,1,.3,1)';
const EXPO_IN = 'cubic-bezier(.7,0,.84,0)';
const EXPO_INOUT = 'cubic-bezier(.87,0,.13,1)';
const SHEET = 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261109_062058_badb8004-99df-4227-91bb-ecd9ca4d0adb.png&w=2048&q=85';
const CLIP = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261109_065027_c89c0a52-25ea-47a9-9e65-f17ff3ea5daf.mp4';

/* ---------- 載入畫面 ---------- */
let keysReady = false;
const keysWaiters = [];
const onKeysReady = () => { keysReady = true; keysWaiters.splice(0).forEach((f) => f()); };
function runLoader() {
  const loader = document.querySelector('.gz-loader');
  if (!root.classList.contains('gz-loading') || !loader) { root.classList.remove('gz-hold'); return; }
  const line = loader.querySelector('span');
  const t0 = performance.now();
  line.animate([{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], { duration: 700, delay: 150, easing: EXPO_OUT, fill: 'both' });
  let done = false;
  const exit = () => {
    if (done) return; done = true;
    line.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-110%)' }], { duration: 550, easing: EXPO_IN, fill: 'both' });
    setTimeout(() => {
      root.classList.remove('gz-hold');
      const wipe = loader.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 800, easing: EXPO_INOUT, fill: 'both' });
      wipe.onfinish = () => root.classList.remove('gz-loading');
    }, 400);
  };
  const tryExit = () => { const wait = Math.max(0, 1400 - (performance.now() - t0)); setTimeout(exit, wait); };
  if (keysReady) tryExit(); else keysWaiters.push(tryExit);
  setTimeout(exit, 6000);
}

/* ---------- 頁首膠囊 ---------- */
function header() {
  const more = document.querySelector('.gz-more');
  const set = () => root.classList.toggle('gz-compact', scrollY > 40 && !root.classList.contains('gz-force'));
  addEventListener('scroll', set, { passive: true }); set();
  more?.addEventListener('click', () => {
    if (isPhone()) {
      const open = root.classList.toggle('gz-open');
      more.setAttribute('aria-expanded', String(open));
    } else if (scrollY > 40) {
      root.classList.toggle('gz-force');
      root.classList.toggle('gz-compact', !root.classList.contains('gz-force'));
    }
  });
  addEventListener('scroll', () => { if (scrollY <= 40) root.classList.remove('gz-force'); }, { passive: true });
}

/* ---------- 跑馬燈 ---------- */
function ticker() {
  const track = document.querySelector('.gz-track');
  if (!track) return;
  const list = track.querySelector('ul');
  track.appendChild(list.cloneNode(true));
  if (reduce) return;
  let x = 0, boost = 0, last = performance.now(), lastY = scrollY, visible = true, raf = 0;
  addEventListener('scroll', () => { boost += Math.abs(scrollY - lastY) * 2.2; lastY = scrollY; }, { passive: true });
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const w = list.getBoundingClientRect().width;
    x -= (70 + boost) * dt * (innerWidth / 1536) * (isPhone() ? 2.4 : 1);
    if (w && x <= -w) x += w;
    boost *= Math.pow(0.04, dt);
    track.style.transform = `translateX(${x}px)`;
    raf = visible ? requestAnimationFrame(loop) : 0;
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  }).observe(track);
}

/* ---------- 時間軸＋句子 ---------- */
// 五個片段：第幾軌、左邊位置、用素材表上的哪一格（底圖位置、影片裁切點）
const K = 1280 / 2418;
const TY1 = 65.5 * 720 / 1360, TY2 = 709.5 * 720 / 1360;
const CLIPS = [
  { lane: 1, left: 9.5, pos: '5.217% 8.312%', src: [262 * K, TY1] },
  { lane: 2, left: 22.9, pos: '94.851% 90.04%', src: [1585 * K, TY2] },
  { lane: 1, left: 34.1, pos: '94.851% 8.312%', src: [1585 * K, TY1] },
  { lane: 2, left: 50.6, pos: '5.217% 90.04%', src: [262 * K, TY2] },
  { lane: 1, left: 66.2, pos: '49.966% 90.04%', src: [922.5 * K, TY2] },
];
function squircleDefs() {
  const n = 160, e = 4.2, pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const x = 0.5 + 0.5 * Math.sign(c) * Math.pow(Math.abs(c), 2 / e);
    const y = 0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 2 / e);
    pts.push(`${x.toFixed(4)} ${y.toFixed(4)}`);
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.innerHTML = `<defs><clipPath id="gz-squircle" clipPathUnits="objectBoundingBox"><path d="M${pts.join('L')}Z"/></clipPath></defs>`;
  document.body.appendChild(svg);
}
function timeline() {
  const box = document.querySelector('.gz-box');
  const stmt = document.querySelector('.gz-stmt');
  if (!box || !stmt) return;
  squircleDefs();
  box.style.setProperty('--sheet', `url("${SHEET}")`);
  const ticks = [];
  for (let s = 0; s <= 6; s++) { ticks.push(`<b>${s}s</b>`); if (s < 6) ticks.push('<i></i><i></i>'); }
  box.innerHTML = `<div class="gz-panel"></div>
    <button type="button" class="gz-pause" aria-label="暫停時間軸"><svg viewBox="0 0 11 12"><rect width="3.5" height="12" rx="1"/><rect x="7.5" width="3.5" height="12" rx="1"/></svg></button>
    <div class="gz-ruler">${ticks.join('')}</div>
    <div class="gz-lane v1"></div><div class="gz-lane v2"></div>
    <span class="gz-vl" style="top:32.5%">V1</span><span class="gz-vl" style="top:72.5%">V2</span>
    ${CLIPS.map((c, i) => `<div class="gz-slotbox" style="left:${c.left}%;top:${c.lane === 1 ? 18.5 : 58.5}%" data-i="${i}"><div class="gz-block"><div class="gz-rot"><div class="gz-tile" style="background-position:${c.pos}"><canvas></canvas></div></div></div></div>`).join('')}
    <div class="gz-head"><span>00:02.40</span></div>`;
  const slots = [...box.querySelectorAll('.gz-slotbox')];
  const blocks = slots.map((s) => s.querySelector('.gz-block'));
  const rots = slots.map((s) => s.querySelector('.gz-rot'));
  const words = [...stmt.querySelectorAll('.gz-slot')];
  const head = box.querySelector('.gz-head'), label = head.querySelector('span');
  const pause = box.querySelector('.gz-pause');
  const setTw = () => slots.forEach((s) => s.querySelector('.gz-tile').style.setProperty('--tw', s.getBoundingClientRect().width + 'px'));

  // 影片：一支隱藏影片，畫到每格的 canvas
  let video = null, playing = !reduce, onScreen = false;
  if (!reduce) {
    video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', src: CLIP });
    video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
  }
  const canvases = slots.map((s) => s.querySelector('canvas'));
  const sizeCanvases = () => canvases.forEach((c) => { const w = Math.round(c.parentElement.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2)); c.width = c.height = Math.max(32, w); });
  sizeCanvases(); setTw();
  if (video) video.addEventListener('loadeddata', () => canvases.forEach((c) => c.classList.add('on')), { once: true });

  // 播放頭：從 2.4 秒開始，6 秒一輪
  let t = 2.4, last = performance.now(), raf = 0;
  const fmt = (v) => { const s = Math.floor(v), cs = Math.floor((v - s) * 100); return `00:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`; };
  const place = () => { head.style.left = `${8 + 89.6 * t / 6}%`; label.textContent = fmt(t); };
  place();
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { t += dt; if (t >= 6) t -= 6; place(); }
    if (video && video.readyState >= 2) {
      const side = 572 * K;
      canvases.forEach((c, i) => { const g = c.getContext('2d'); g.drawImage(video, CLIPS[i].src[0], CLIPS[i].src[1], side, side, 0, 0, c.width, c.height); });
    }
    raf = onScreen ? requestAnimationFrame(frame) : 0;
  };
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    if (onScreen) {
      if (video && playing) video.play().catch(() => {});
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    } else if (video) video.pause();
  }, { rootMargin: '200px' }).observe(box);
  pause.addEventListener('click', () => {
    playing = !playing;
    pause.setAttribute('aria-label', playing ? '暫停時間軸' : '播放時間軸');
    pause.innerHTML = playing
      ? '<svg viewBox="0 0 11 12"><rect width="3.5" height="12" rx="1"/><rect x="7.5" width="3.5" height="12" rx="1"/></svg>'
      : '<svg viewBox="0 0 11 12"><path d="M1 0l10 6-10 6z"/></svg>';
    if (video) playing ? video.play().catch(() => {}) : video.pause();
  });

  // 飛行：算出每塊從軌道到句子空格的位移與縮放
  let state = 'track', busy = false;
  const target = (i) => {
    const a = words[i].getBoundingClientRect(), b = slots[i].getBoundingClientRect();
    const sc = a.width / b.width;
    return { x: a.left - b.left + (a.width - b.width) / 2, y: a.top - b.top + (a.height - b.height) / 2, sc };
  };
  const apply = () => blocks.forEach((bl, i) => {
    if (state === 'sentence') { const p = target(i); bl.style.transform = `translate(${p.x}px,${p.y}px) scale(${p.sc})`; }
    else bl.style.transform = 'none';
    rots[i].style.transform = 'none';
  });
  const fly = (to) => {
    if (state === to || busy) return;
    busy = true; state = to;
    const down = to === 'sentence';
    let left = blocks.length;
    blocks.forEach((bl, i) => {
      const from = getComputedStyle(bl).transform;
      let end = 'none';
      if (down) { const p = target(i); end = `translate(${p.x}px,${p.y}px) scale(${p.sc})`; }
      const delay = i * (down ? 100 : 50);
      if (reduce) { bl.style.transform = end; if (--left === 0) busy = false; return; }
      const a = bl.animate([{ transform: from === 'none' ? 'translate(0,0) scale(1)' : from }, { transform: end }], { duration: 1500, delay, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' });
      const r = (Math.random() * 30 - 15).toFixed(1);
      rots[i].animate([{ transform: 'rotate(0)', easing: 'cubic-bezier(.55,0,1,.45)' }, { transform: `rotate(${r}deg)`, offset: 0.5, easing: 'cubic-bezier(0,.55,.45,1)' }, { transform: 'rotate(0)' }], { duration: 1500, delay });
      a.onfinish = () => { bl.style.transform = end; a.cancel(); if (--left === 0) busy = false; };
    });
  };
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const dir = scrollY > lastY ? 1 : scrollY < lastY ? -1 : 0; lastY = scrollY;
    const r = stmt.getBoundingClientRect();
    if (r.top < innerHeight && r.bottom > 0 && dir) fly(dir > 0 ? 'sentence' : 'track');
  }, { passive: true });
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; sizeCanvases(); setTw(); apply(); } });
  document.fonts?.ready.then(apply);

  // 第一次靠近時，第一塊從上方掉進軌道
  if (!reduce) {
    const first = rots[0].querySelector('.gz-tile');
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      if (state !== 'track') return;
      first.animate([{ transform: 'translateY(-300px) rotate(15deg)' }, { transform: 'none' }], { duration: 2000, easing: 'cubic-bezier(.25,.46,.45,.94)' });
    }, { rootMargin: '0px 0px -300px 0px' });
    io.observe(box);
  }
}

/* ---------- 3D 鑰匙圈 ---------- */
async function keychain() {
  const canvas = document.querySelector('.gz-keys');
  const hero = document.querySelector('.gz-hero');
  if (!canvas || !hero) { onKeysReady(); return; }
  let webgl = false;
  try { webgl = !!(canvas.getContext('webgl2') || canvas.getContext('webgl')); } catch { /* 不支援 */ }
  if (!webgl) { onKeysReady(); return; }
  const [THREE, { RoomEnvironment }, { RoundedBoxGeometry }, { FontLoader }, { TextGeometry }, RAPIERmod] = await Promise.all([
    import('three'),
    import('three/addons/environments/RoomEnvironment.js'),
    import('three/addons/geometries/RoundedBoxGeometry.js'),
    import('three/addons/loaders/FontLoader.js'),
    import('three/addons/geometries/TextGeometry.js'),
    import('rapier'),
  ]);
  const RAPIER = RAPIERmod.default || RAPIERmod;
  await RAPIER.init();
  const font = await new Promise((res) => new FontLoader().load('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/fonts/helvetiker_bold.typeface.json', res, undefined, () => res(null)));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xe3e9f2, 0);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1.05;
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(-29, -14.8, -35); rim.target.position.set(0, 2.2, 0);
  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(6, 10, 12);
  scene.add(rim, rim.target, key);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
  const rig = new THREE.Group(); rig.position.set(0, reduce ? 0 : -4, 10); rig.add(camera); scene.add(rig);
  const camOffset = () => (hero.clientWidth / hero.clientHeight >= 0.9 ? camera.position.set(0, 1.06, -4.4) : camera.position.set(0, -0.9, 2.2));
  const resize = () => {
    const w = hero.clientWidth, h = hero.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); camOffset();
  };
  resize();

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const G = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);
  const NONE = 1 << 0, TAGS = 1 << 1, CHAIN = 1 << 2;
  const dyn = (x, y, z) => world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(2.3).setAngularDamping(2.9).setCanSleep(true));
  const steel = new THREE.MeshPhysicalMaterial({ color: 0xcfd3da, metalness: 1, roughness: 0.18 });
  const linkMat = new THREE.MeshStandardMaterial({ color: 0xa9afba, metalness: 1, roughness: 0.2 });
  const RING = { x: 0, y: 3.2, z: 0 };
  const mainRing = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 20, 64), steel);
  mainRing.position.set(RING.x, RING.y, RING.z); scene.add(mainRing);
  const ringPoint = (deg) => { const a = (deg - 90) * Math.PI / 180; return { x: RING.x + 0.5 * Math.cos(a), y: RING.y + 0.5 * Math.sin(a), z: 0 }; };
  const loop = (r) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.3, 12, 32), steel); m.rotation.y = Math.PI / 2; return m; };

  // 五個吊飾的外觀
  const holo = () => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 256, 320);
    ['#b8f1ff', '#c9b8ff', '#ffc2ec', '#fff1b8', '#b8ffd9', '#9fc4ff', '#e2b8ff'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    g.fillStyle = gr; g.fillRect(0, 0, 256, 320);
    for (let i = 0; i < 26; i++) { g.globalAlpha = 0.18; g.fillStyle = Math.random() < 0.5 ? '#fff' : '#8fa0ff'; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 320, 10 + Math.random() * 40, 6 + Math.random() * 24, Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const makeCassette = () => {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new RoundedBoxGeometry(0.8, 1.02, 0.15, 5, 0.06), new THREE.MeshPhysicalMaterial({ color: 0xe9eeff, roughness: 0.08, transmission: 1, thickness: 0.35, ior: 1.42, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 820], clearcoat: 1, clearcoatRoughness: 0.05 })));
    grp.add(new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.8, 0.05, 4, 0.02), new THREE.MeshPhysicalMaterial({ map: holo(), metalness: 0.45, roughness: 0.18, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [250, 900], clearcoat: 1 })));
    const win = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.5, 0.07, 3, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x2a3a8c, metalness: 0.3, roughness: 0.25, clearcoat: 1 })); grp.add(win);
    [0.17, -0.17].forEach((y) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.026, 12, 28), steel); r.position.set(0, y, 0.03); grp.add(r); });
    const l = loop(0.075); l.position.y = 0.59; grp.add(l); return grp;
  };
  const beadMat = new THREE.MeshPhysicalMaterial({ color: 0x1430e0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
  const makeBead = () => new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), beadMat);
  const makePearl = () => {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.15, 36, 72), new THREE.MeshPhysicalMaterial({ color: 0xf7f4f2, metalness: 0.05, roughness: 0.26, iridescence: 0.9, iridescenceIOR: 1.35, iridescenceThicknessRange: [300, 700], sheen: 1, sheenColor: new THREE.Color(0xffe6f6), sheenRoughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 })));
    const l = loop(0.075); l.position.y = 0.56; grp.add(l); return grp;
  };
  const makeLetter = () => {
    const grp = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xff5512, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 });
    if (font) {
      const geo = new TextGeometry('M', { font, size: 0.74, depth: 0.1, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.055, bevelSegments: 8 });
      geo.center(); grp.add(new THREE.Mesh(geo, mat));
    } else grp.add(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.8, 0.2, 4, 0.08), mat));
    const l = loop(0.075); l.position.y = 0.54; grp.add(l); return grp;
  };
  const makeKey = () => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0.36, 0.21, -0.32 * Math.PI, 1.32 * Math.PI, false);
    sh.lineTo(-0.06, 0.12); sh.lineTo(-0.06, -0.62); sh.lineTo(0.01, -0.7); sh.lineTo(0.06, -0.66);
    [-0.6, -0.52, -0.45, -0.37, -0.3, -0.22, -0.14].forEach((y, i) => sh.lineTo(i % 2 ? 0.065 : 0.11, y));
    sh.lineTo(0.06, -0.08); sh.lineTo(0.06, 0.12);
    const hole = new THREE.Path(); hole.absarc(0, 0.44, 0.055, 0, Math.PI * 2, true); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 28 });
    geo.translate(0, 0.065, -0.0225);
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xe4e6ea, metalness: 1, roughness: 0.16, clearcoat: 0.4 })));
    const l = loop(0.07); l.position.y = 0.6; grp.add(l); return grp;
  };
  const SPEC = [
    { make: makeCassette, th: -50, ph: -64, z: -0.2, col: ['cuboid', 0.42, 0.52, 0.15], d: 1.4, off: 0.64, n: 8, L: 0.06 },
    { make: makeBead, th: -18, ph: -16, z: 0.4, col: ['ball', 0.12], d: 30, off: 0.22, n: 9, L: 0.135, beads: true },
    { make: makePearl, th: 14, ph: 10, z: 0.8, col: ['cuboid', 0.5, 0.5, 0.12], d: 1.4, off: 0.62, n: 9, L: 0.06 },
    { make: makeLetter, th: 40, ph: 46, z: 0.15, col: ['cuboid', 0.42, 0.48, 0.12], d: 1.4, off: 0.6, n: 10, L: 0.06 },
    { make: makeKey, th: 84, ph: 88, z: -0.25, col: ['cuboid', 0.22, 0.64, 0.05], d: 4, off: 0.7, n: 9, L: 0.06 },
  ];
  const linkGeo = new THREE.TorusGeometry(0.062, 0.02, 10, 24); linkGeo.scale(1, 1.5, 1);
  const beadGeo = new THREE.SphereGeometry(0.068, 18, 12);
  const sync = [], chains = [], charms = [], limited = [];
  const ringBody = (pos, r) => {
    const b = dyn(pos.x, pos.y, pos.z);
    world.createCollider(RAPIER.ColliderDesc.cuboid(r * 0.12, 0.12, 0.12).setDensity(5).setCollisionGroups(G(CHAIN, TAGS | CHAIN)), b);
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.12, 10, 28), steel); m.rotation.y = Math.PI / 2;
    const holder = new THREE.Group(); holder.add(m); scene.add(holder); sync.push([b, holder]); return b;
  };
  SPEC.forEach((s) => {
    const base = ringPoint(s.th);
    const anchor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(base.x, base.y, base.z));
    const start = ringBody(base, 0.12);
    world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), anchor, start, true);
    const links = [];
    for (let i = 0; i < s.n; i++) {
      const b = dyn(base.x + 0.5, base.y, base.z);
      world.createCollider(RAPIER.ColliderDesc.ball(0.1).setDensity(1).setCollisionGroups(G(CHAIN, NONE)), b);
      if (i === 0) world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.12, z: 0 }, { x: 0, y: 0, z: 0 }), start, b, true);
      else world.createImpulseJoint(RAPIER.JointData.rope(s.L, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), links[i - 1], b, true);
      links.push(b);
    }
    const end = ringBody(base, 0.08);
    world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: -0.08, z: 0 }, { x: 0, y: 0, z: 0 }), links[links.length - 1], end, true);
    const body = dyn(base.x, base.y, s.z);
    const cd = s.col[0] === 'ball' ? RAPIER.ColliderDesc.ball(s.col[1]) : RAPIER.ColliderDesc.cuboid(s.col[1], s.col[2], s.col[3]);
    world.createCollider(cd.setDensity(s.d).setCollisionGroups(G(TAGS, TAGS)), body);
    world.createImpulseJoint(RAPIER.JointData.fixed({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: s.off, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }), end, body, true);
    const a = (s.ph - 90) * Math.PI / 180;
    body.addForce({ x: 0.7 * Math.cos(a), y: 0.7 * Math.sin(a), z: s.z }, true);
    const mesh = s.make(); scene.add(mesh); sync.push([body, mesh]);
    const inst = new THREE.InstancedMesh(s.beads ? beadGeo : linkGeo, s.beads ? beadMat : linkMat, s.n);
    inst.frustumCulled = false; scene.add(inst);
    chains.push({ links, inst, beads: !!s.beads, dirs: links.map(() => new THREE.Vector3(0, -1, 0)) });
    charms.push(body);
    limited.push([start, 15], [end, 12], [body, 12, true]);
  });

  // 每格畫面：限制左右轉的角度，吊飾慢慢回正
  const qY = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), vZ = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0), ID = new THREE.Quaternion();
  const keepYaw = () => limited.forEach(([b, lim, charm]) => {
    if (b.isSleeping()) return;
    const r = b.rotation(); qTmp.set(r.x, r.y, r.z, r.w);
    vZ.set(0, 0, 1).applyQuaternion(qTmp);
    const yaw = Math.atan2(vZ.x, vZ.z), L = lim * Math.PI / 180;
    let changed = false;
    if (Math.abs(yaw) > L) { qY.setFromAxisAngle(UPY, Math.sign(yaw) * L - yaw); qTmp.premultiply(qY); const w = b.angvel(); b.setAngvel({ x: w.x, y: 0, z: w.z }, false); changed = true; }
    if (charm) { qTmp.slerp(ID, 0.001); changed = true; }
    if (changed) b.setRotation({ x: qTmp.x, y: qTmp.y, z: qTmp.z, w: qTmp.w }, false);
  });

  // 滑鼠推開附近的吊飾
  const ndc = new THREE.Vector2(); let inside = false;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), P = new THREE.Vector3();
  addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    inside = e.clientY >= r.top && e.clientY <= r.bottom;
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }, { passive: true });
  const push = (dt) => {
    if (!inside || dt > 0.1) return;
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, P)) return;
    charms.forEach((b) => {
      const t = b.translation(); const dx = t.x - P.x, dy = t.y - P.y, dz = t.z - P.z; const d = Math.hypot(dx, dy, dz);
      if (d <= 0 || d > 2) return;
      const k = 4.4 * (1 - d / 2) ** 2 * dt / d;
      b.applyImpulse({ x: dx * k, y: dy * k, z: dz * k }, true);
    });
  };

  // 進場：鏡頭彈上來，吊飾先往上飄再落下
  const allBodies = [];
  world.forEachRigidBody((b) => allBodies.push(b));
  const setGravity = (g) => allBodies.forEach((b) => b.setGravityScale(g, true));
  const elastic = (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t - 0.25) * 2 * Math.PI) + 1);
  let introStart = -1;
  const startIntro = () => { if (introStart < 0) introStart = performance.now() + 500; };
  if (reduce) { rig.position.y = 0; }
  else if (!root.classList.contains('gz-hold')) startIntro();
  else new MutationObserver((m, o) => { if (!root.classList.contains('gz-hold')) { o.disconnect(); startIntro(); } }).observe(root, { attributes: true, attributeFilter: ['class'] });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1), dirN = new THREE.Vector3(), qTw = new THREE.Quaternion();
  const draw = (dt) => {
    sync.forEach(([b, m]) => { const t = b.translation(), r = b.rotation(); m.position.set(t.x, t.y, t.z); m.quaternion.set(r.x, r.y, r.z, r.w); });
    chains.forEach((c) => {
      c.links.forEach((b, i) => {
        const t = b.translation(); v.set(t.x, t.y, t.z);
        const nb = c.links[i + 1] || c.links[i - 1]; const nt = nb.translation();
        dirN.set(nt.x - t.x, nt.y - t.y, nt.z - t.z); if (!c.links[i + 1]) dirN.negate();
        if (dirN.lengthSq() > 1e-8) { dirN.normalize(); c.dirs[i].lerp(dirN, Math.min(1, 10 * dt)).normalize(); }
        q.setFromUnitVectors(UPY, c.dirs[i]);
        if (!c.beads) { qTw.setFromAxisAngle(UPY, (i * 16 + (i % 2 ? 90 : 0)) * Math.PI / 180); q.multiply(qTw); }
        m4.compose(v, q, s1); c.inst.setMatrixAt(i, m4);
      });
      c.inst.instanceMatrix.needsUpdate = true;
    });
    renderer.render(scene, camera);
  };

  let acc = 0, last = performance.now(), visible = true, raf = 0, first = true;
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (introStart > 0) {
      const p = Math.min(1, Math.max(0, (now - introStart) / 1500));
      if (now >= introStart) { rig.position.y = -4 + 4 * elastic(p); setGravity(p < 1 ? -0.25 : 1); }
      if (p >= 1) introStart = -2;
    }
    acc += dt;
    while (acc >= 1 / 60) { push(1 / 60); world.step(); keepYaw(); acc -= 1 / 60; }
    draw(dt);
    if (first) { first = false; onKeysReady(); }
    raf = visible ? requestAnimationFrame(tick) : 0;
  };
  // 先讓鏈條垂好，再開始畫
  for (let i = 0; i < (reduce ? 240 : 30); i++) world.step();
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }).observe(hero);
  raf = requestAnimationFrame(tick);
  let lw = innerWidth, lh = innerHeight;
  addEventListener('resize', () => { if (innerWidth !== lw || Math.abs(innerHeight - lh) > 120) { lw = innerWidth; lh = innerHeight; resize(); } });
}

runLoader();
header();
ticker();
timeline();
keychain().catch((err) => { console.warn('3D 鑰匙圈沒有載入', err); onKeysReady(); });
