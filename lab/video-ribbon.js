// Video Ribbon（影像帶）：一條固定的 sampled 3D rail（161 點 CatmullRom），
// 七件作品 ×2 共 14 張分段彎曲卡片沿軌道前進，捲動進度末段收成字母作品牆。
// 依 docs/ribbon-sphere-reference.md 驗證契約：heading 反向交叉、ribbon 14–63%、
/// caption 52–57% 淡出、每張卡約 13% 收進自己的格位。無 WebGL 時顯示下方真實列表。
import {
  MOTION_WORKS, PreviewPool, loadPosterCanvas, makeMirroredCanvas,
  prefersReducedMotion, isPhoneLayout, clamp, lerp, range01, smooth01,
} from './motion-shared.js?v=20261212d';

const VERSION = '20261212b';
const stageEl = document.getElementById('ribbonStage');
const canvas = document.getElementById('ribbonCanvas');
const scrollEl = document.getElementById('ribbonScroll');
const headA = document.getElementById('ribbonHeadA');
const headB = document.getElementById('ribbonHeadB');
const kickerEl = document.getElementById('ribbonKicker');
const captionEl = document.getElementById('ribbonCaption');
const nowCode = document.getElementById('ribbonNowCode');
const nowTitle = document.getElementById('ribbonNowTitle');
const nowOpen = document.getElementById('ribbonNowOpen');
const rangeEl = document.getElementById('ribbonRange');
const prevBtn = document.getElementById('ribbonPrev');
const nextBtn = document.getElementById('ribbonNext');
const motionBtn = document.getElementById('ribbonMotionToggle');
const motionStatus = document.getElementById('ribbonMotionStatus');

const CARD_W = 2.1;
const CARD_H = 1.32;
const PITCH = CARD_W + 0.03;
const INSTANCES = 14; // 七件作品重複兩輪組成連續影像帶；作品牆仍只有七件
const clamp01 = (v) => clamp(v, 0, 1);

let motionOn = !prefersReducedMotion();
let hasInteracted = false;

function setMotion(on, { silent = false } = {}) {
  motionOn = on;
  if (motionBtn) {
    motionBtn.setAttribute('aria-pressed', String(on));
    motionBtn.textContent = on ? '暫停動態' : '播放動態';
  }
  if (motionStatus) motionStatus.textContent = on ? '動態播放中' : '動態已暫停（捲動仍可操作）';
  if (stageEl) stageEl.dataset.motion = on ? 'playing' : 'paused';
  if (!silent) { /* 狀態已寫入按鈕與 status，呼叫端負責暫停/恢復影片池 */ }
}

function failFallback() {
  document.documentElement.classList.add('mp-no-webgl');
  document.documentElement.classList.remove('mp-webgl-ok');
  if (stageEl) stageEl.dataset.ready = 'false';
  window.__ribbonStop?.();
}

// 播放切換先在模組頂層綁定：init 的 await（Three／海報）完成前點擊也會立即反映到按鈕與狀態，
// init 完成後再以當下 motionOn 套用影片池，不會出現「按了沒反應、要按第二次」。
motionBtn?.addEventListener('click', () => {
  setMotion(!motionOn);
  window.__ribbonApplyMotion?.();
});
setMotion(motionOn, { silent: true });

async function init() {
  let THREE;
  try {
    THREE = await import('./lib/three/three.module.min.js');
    if (!canvas || !stageEl) throw new Error('missing stage');
    // 先確認 WebGL 可用（部分環境 getContext 回 null 而非丟例外）
    const probe = document.createElement('canvas');
    if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new Error('no webgl');
  } catch (err) {
    console.warn('影像帶 WebGL 不可用，改用作品列表', err);
    failFallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('影像帶 renderer 建立失敗，改用作品列表', err);
    failFallback();
    return;
  }
  renderer.setClearColor(0x0b0b10, 1);
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0b10);
  scene.fog = new THREE.Fog(0x0b0b10, 20, 46);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
  camera.position.set(0, 0, 0);

  // ---- 固定 sampled rail（契約公式，161 點） ----
  const railPts = [];
  for (let i = 0; i <= 160; i++) {
    const t = i / 160;
    const phase = -1.5 + t * (2 * Math.PI + 2.85);
    const c = Math.cos(phase);
    const depth = c > 0 ? 7.6 + 16.4 * Math.pow(c, 0.9) : 7.6 + 2.2 * c;
    const edge = 0.84 + 0.5 * (1 - clamp01(t / 0.14)) + 0.8 * clamp01((t - 0.84) / 0.16);
    const u = 2 * t - 1;
    railPts.push(new THREE.Vector3(
      edge * Math.sin(phase) * depth * 0.561,
      0.5 * Math.sign(u || 1) * Math.pow(Math.abs(u), 1.4) * depth * 0.63,
      -depth,
    ));
  }
  const curve = new THREE.CatmullRomCurve3(railPts, false, 'centripetal');
  const railLen = curve.getLength();
  const SAMPLES = 720;
  const railPos = [];
  const railTan = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES;
    railPos.push(curve.getPointAt(u));
    railTan.push(curve.getTangentAt(u).normalize());
  }
  const _p = new THREE.Vector3();
  const _t = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  function sampleRail(u, outP, outT) {
    const f = clamp01(u) * SAMPLES;
    const i = Math.min(SAMPLES - 1, Math.floor(f));
    const frac = f - i;
    outP.lerpVectors(railPos[i], railPos[i + 1], frac);
    outT.lerpVectors(railTan[i], railTan[i + 1], frac).normalize();
  }

  // ---- 海報貼圖（含鏡像背側） ----
  const posterCanvases = await Promise.all(MOTION_WORKS.map((w) => loadPosterCanvas(w)));
  const entries = []; // 每個 instance 一筆
  const ribbons = [];
  for (let i = 0; i < INSTANCES; i++) {
    const wi = i % MOTION_WORKS.length;
    const work = MOTION_WORKS[wi];
    const frontTex = new THREE.CanvasTexture(i < 7 ? posterCanvases[wi] : posterCanvases[wi]);
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = 4;
    const backTex = new THREE.CanvasTexture(makeMirroredCanvas(posterCanvases[wi]));
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.anisotropy = 4;
    const geo = new THREE.PlaneGeometry(CARD_W, CARD_H, 28, 3);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -12), 80);
    const base = geo.attributes.position.array.slice();
    const frontMat = new THREE.MeshBasicMaterial({ map: frontTex, side: THREE.FrontSide, transparent: true });
    const backMat = new THREE.MeshBasicMaterial({ map: backTex, side: THREE.BackSide, transparent: true });
    const frontMesh = new THREE.Mesh(geo, frontMat);
    const backMesh = new THREE.Mesh(geo, backMat);
    frontMesh.frustumCulled = false;
    backMesh.frustumCulled = false;
    frontMesh.userData.work = work;
    backMesh.userData.work = work;
    scene.add(frontMesh, backMesh);
    const entry = {
      work, frontMat, backMat, frontMesh, backMesh, geo, base,
      posterTex: frontTex, index: i, primary: i < 7,
    };
    frontMesh.userData.entry = entry;
    backMesh.userData.entry = entry;
    entries.push(entry);
    ribbons.push(entry);
  }

  const pool = new PreviewPool(THREE, { getMax: () => (isPhoneLayout() ? 3 : 6) });

  // ---- 作品牆格位（世界座標，收成時卡片飛入這裡） ----
  let gridSlots = [];
  function computeGridSlots(aspect) {
    const cols = aspect < 0.75 ? 2 : 3;
    const scale = 0.8;
    const slotW = CARD_W * scale + 0.28;
    const slotH = CARD_H * scale + 0.34;
    gridSlots = MOTION_WORKS.map((_, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const rowCount = Math.min(cols, MOTION_WORKS.length - row * cols);
      const x = (col - (rowCount - 1) / 2) * slotW;
      const y = ((Math.ceil(MOTION_WORKS.length / cols) - 1) / 2 - row) * slotH;
      return { x, y, z: -11.5, scale };
    });
  }

  // ---- 進度與捲動 ----
  let targetP = 0;
  let curP = 0;
  let inView = true;
  let rafId = 0;
  let stopped = false;
  let lastNowWorkId = null;

  const scrollMax = () => Math.max(1, scrollEl.offsetHeight - window.innerHeight);
  function progressFromScroll() {
    const top = scrollEl.offsetTop;
    return clamp01((window.scrollY - top) / scrollMax());
  }
  function syncRangeFromScroll() {
    if (document.activeElement !== rangeEl) rangeEl.value = String(Math.round(targetP * 1000));
  }
  function goToProgress(p, behavior) {
    const y = scrollEl.offsetTop + clamp01(p) * scrollMax();
    window.scrollTo({ top: y, behavior: behavior || (prefersReducedMotion() || !motionOn ? 'auto' : 'smooth') });
  }
  window.addEventListener('scroll', () => {
    hasInteracted = true;
    if (!rangeDragging) targetP = progressFromScroll();
    syncRangeFromScroll();
  }, { passive: true });

  let rangeDragging = false;
  rangeEl.addEventListener('pointerdown', () => { rangeDragging = true; hasInteracted = true; });
  rangeEl.addEventListener('input', () => {
    hasInteracted = true;
    targetP = Number(rangeEl.value) / 1000;
    goToProgress(targetP, 'auto');
  });
  rangeEl.addEventListener('change', () => { rangeDragging = false; });
  rangeEl.addEventListener('pointerup', () => { rangeDragging = false; });
  rangeEl.addEventListener('keydown', (e) => { hasInteracted = true; });

  prevBtn.addEventListener('click', () => { hasInteracted = true; goToProgress(targetP - 1 / 8); });
  nextBtn.addEventListener('click', () => { hasInteracted = true; goToProgress(targetP + 1 / 8); });
  stageEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); hasInteracted = true; goToProgress(targetP + 1 / 8); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); hasInteracted = true; goToProgress(targetP - 1 / 8); }
  });

  // 播放／暫停（使用者明示 opt-in）：停 idle 與影片，捲動控制仍有效。
  // 預設值已尊重 OS reduced-motion；使用者按「播放動態」即 opt-in，不再被 reduced 檢查擋住。
  function applyMotionState() {
    pool.setSuspended(!motionOn || document.hidden || !inView);
  }
  window.__ribbonApplyMotion = applyMotionState;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  setMotion(motionOn, { silent: true });

  // ---- 卡片點擊開啟（拖曳/捲動中的 pointer 不觸發） ----
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let downInfo = null;
  let hoverDirty = false;
  function castAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    pointerNdc.set(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(ribbons.flatMap((e) => [e.frontMesh, e.backMesh]), false);
    return hits[0]?.object.userData.entry || null;
  }
  canvas.addEventListener('pointerdown', (e) => { downInfo = { x: e.clientX, y: e.clientY }; hasInteracted = true; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downInfo) return;
    const moved = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
    downInfo = null;
    if (moved >= 6) return;
    const entry = castAt(e.clientX, e.clientY);
    if (entry) window.location.href = entry.work.href;
  });
  canvas.addEventListener('pointercancel', () => { downInfo = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    hoverDirty = true;
    pointerNdc.userData = { x: e.clientX, y: e.clientY };
  });

  // ---- 尺寸 ----
  function resize() {
    const w = stageEl.clientWidth;
    const h = stageEl.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isPhoneLayout() ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 0.75 ? 52 : 35;
    camera.position.set(0, 0, aspect >= 1.25 ? 0 : clamp((1.25 - aspect) * 5, 0, 5));
    camera.lookAt(0, 0, -10);
    camera.updateProjectionMatrix();
    computeGridSlots(aspect);
    targetP = progressFromScroll();
  }

  // ---- 每幀更新 ----
  const _v = new THREE.Vector3();
  const _center = new THREE.Vector3();
  function updateCards(p, time) {
    const travel = smooth01(range01(p, 0.14, 0.63));
    let startU = lerp(0.60, 0.30, travel);
    // 未捲動前的小 idle 旅行：讓第一屏活著，但不搶捲動控制
    if (motionOn && !hasInteracted && targetP < 0.02) {
      startU += Math.sin(time * 0.00045) * 0.012;
    }
    const dupFade = range01(p, 0.63, 0.80);

    for (const entry of ribbons) {
      const i = entry.index;
      const uCenter = startU + i * PITCH / railLen;
      const gt = smooth01(range01(p, 0.63 + (entry.primary ? i : 0) * 0.016, 0.76 + (entry.primary ? i : 0) * 0.016));
      const slot = gridSlots[i % MOTION_WORKS.length];
      const posAttr = entry.geo.attributes.position;
      const arr = posAttr.array;
      const base = entry.base;
      sampleRail(clamp01(uCenter), _p, _t);
      _center.copy(_p);
      for (let v = 0; v < posAttr.count; v++) {
        const bx = base[v * 3];
        const by = base[v * 3 + 1];
        // rail 彎曲位置
        sampleRail(clamp01(uCenter + bx / railLen), _p, _t);
        _side.crossVectors(WORLD_UP, _t);
        if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0); else _side.normalize();
        _up.crossVectors(_t, _side).normalize();
        const rx = _p.x + _up.x * by;
        const ry = _p.y + _up.y * by;
        const rz = _p.z + _up.z * by;
        // grid 目標位置
        const gx = slot.x + bx * slot.scale;
        const gy = slot.y + by * slot.scale;
        const gz = slot.z;
        arr[v * 3] = lerp(rx, gx, gt);
        arr[v * 3 + 1] = lerp(ry, gy, gt);
        arr[v * 3 + 2] = lerp(rz, gz, gt);
      }
      posAttr.needsUpdate = true;
      const opacity = entry.primary ? 1 : 1 - dupFade;
      entry.frontMat.opacity = opacity;
      entry.backMat.opacity = opacity;
      entry.frontMesh.visible = opacity > 0.02;
      entry.backMesh.visible = opacity > 0.02;
      entry._uCenter = clamp01(uCenter);
      entry._gt = gt;
    }
    return startU;
  }

  const _proj = new THREE.Vector3();
  function pickNowWork() {
    let best = null;
    let bestScore = Infinity;
    for (const entry of ribbons) {
      if (!entry.primary || entry._gt > 0.3) continue;
      sampleRail(entry._uCenter, _p, _t);
      _proj.copy(_p).project(camera);
      if (_proj.z > 1 || _proj.z < -1) continue;
      const score = Math.abs(_proj.x) + Math.abs(_proj.y) + Math.abs(_p.z) * 0.01;
      if (score < bestScore) { bestScore = score; best = entry; }
    }
    return best;
  }

  function videoPriorities() {
    const list = [];
    for (const entry of ribbons) {
      if (!entry.primary || entry._gt > 0.2) continue;
      sampleRail(entry._uCenter, _p, _t);
      _side.crossVectors(WORLD_UP, _t);
      if (_side.lengthSq() < 1e-6) _side.set(1, 0, 0); else _side.normalize();
      _up.crossVectors(_t, _side).normalize();
      // 法線朝向相機的程度
      const nx = Math.abs(_side.y * _up.z - _side.z * _up.y);
      const ny = Math.abs(_side.z * _up.x - _side.x * _up.z);
      const nz = Math.abs(_side.x * _up.y - _side.y * _up.x);
      void nx; void ny; void nz;
      _proj.copy(_p).project(camera);
      const dist = camera.position.distanceTo(_p);
      const onScreen = Math.abs(_proj.x) <= 1.15 && Math.abs(_proj.y) <= 1.15 && _proj.z < 1;
      const score = (onScreen ? 40 : 0) - dist - (Math.abs(_proj.x) + Math.abs(_proj.y)) * 4;
      list.push({ entry, score });
    }
    list.sort((a, b) => b.score - a.score);
    return list;
  }

  function updateHeadlines(p) {
    const rise = smooth01(range01(p, 0, 0.12));
    const cross = range01(p, 0, 0.58);
    const fade = range01(p, 0.58, 0.74);
    const ax = lerp(-16, 34, cross);
    const bx = lerp(22, -26, cross);
    // 兩行同向位移：垂直間距（CSS margin 約 1.2em）全程不變，交叉時仍分行可讀
    const ay = (1 - rise) * 36;
    if (headA) {
      headA.style.transform = `translate3d(${ax}vw, calc(-50% + ${ay}px), 0)`;
      headA.style.opacity = String(clamp01((0.35 + rise * 0.65) * (1 - fade)));
    }
    if (headB) {
      headB.style.transform = `translate3d(${bx}vw, calc(-50% + ${ay}px), 0)`;
      headB.style.opacity = String(clamp01((0.25 + rise * 0.55) * (1 - fade)));
    }
    if (kickerEl) kickerEl.style.opacity = String(clamp01(1 - range01(p, 0.30, 0.48)));
    const capFade = range01(p, 0.52, 0.57);
    if (captionEl) captionEl.style.opacity = String(1 - capFade * 0.85);
  }

  let lastT = performance.now();
  let frameCount = 0;
  let lastDataReady = false;
  function tick(now) {
    if (stopped) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
    lastT = now;
    frameCount++;

    const still = !motionOn;
    const k = still ? 1 : 1 - Math.exp(-dt * 7);
    curP += (targetP - curP) * k;
    if (Math.abs(targetP - curP) < 0.0002) curP = targetP;

    updateCards(curP, now);
    updateHeadlines(curP);

    const nowEntry = pickNowWork();
    if (nowEntry && nowEntry.work.id !== lastNowWorkId) {
      lastNowWorkId = nowEntry.work.id;
      if (nowCode) nowCode.textContent = nowEntry.work.code;
      if (nowTitle) nowTitle.textContent = nowEntry.work.title;
      if (nowOpen) nowOpen.href = nowEntry.work.href;
    }

    if (hoverDirty) {
      hoverDirty = false;
      const { x, y } = pointerNdc.userData;
      const hit = castAt(x, y);
      canvas.style.cursor = hit ? 'pointer' : '';
    }

    if (frameCount % 12 === 0) {
      if (motionOn && !document.hidden && inView) {
        pool.update(videoPriorities());
      } else {
        pool.pauseAll();
      }
      syncRangeFromScroll();
    }

    renderer.render(scene, camera);
    if (!lastDataReady) {
      lastDataReady = true;
      stageEl.dataset.ready = 'true';
      document.documentElement.classList.add('mp-webgl-ok');
      canvas.dataset.ready = 'true';
    }
  }

  function startLoop() {
    if (stopped || rafId) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(tick);
  }
  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    pool.pauseAll();
  }
  window.__ribbonStop = () => {
    stopped = true;
    stopLoop();
    pool.pauseAll();
  };

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    console.warn('影像帶 WebGL context 遺失，改用作品列表');
    failFallback();
  });

  const io = new IntersectionObserver((es) => {
    inView = es[0].isIntersecting;
    if (inView && !document.hidden) { startLoop(); applyMotionState(); }
    else { stopLoop(); pool.pauseAll(); }
  }, { threshold: 0.02 });
  io.observe(stageEl);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (inView) { startLoop(); applyMotionState(); }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); if (inView && !document.hidden) startLoop(); }, 120);
  });
  reduced.addEventListener?.('change', () => {
    // OS 偏好變更不強制覆寫使用者按鈕狀態；但 reduced 時影片與 idle 依偏好停用
    applyMotionState();
  });

  resize();
  applyMotionState();
  startLoop();
}

// 即使 three 載入失敗也要讓上方的保底列表可用：init 內部已處理所有失敗路徑
init().catch((err) => {
  console.warn('影像帶初始化失敗，改用作品列表', err);
  failFallback();
});
