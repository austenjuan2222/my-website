// Sphere Gallery（球形）：Fibonacci 21 面（七件作品各重複三次）、idle 自轉、
// 慣性拖曳、raycast hover、點擊放大＋詳情面板。依 docs/ribbon-sphere-reference.md 契約。
// 詳情面板與下方列表都是真實連結；WebGL 失敗時直接顯示列表。
import {
  MOTION_WORKS, PreviewPool, loadPosterCanvas,
  prefersReducedMotion, isPhoneLayout, clamp, lerp,
} from './motion-shared.js?v=20261212d';

const wrapEl = document.getElementById('sphereStage');
const canvas = document.getElementById('sphereCanvas');
const hoverEl = document.getElementById('sphereHover');
const hoverTitle = document.getElementById('sphereHoverTitle');
const hoverSub = document.getElementById('sphereHoverSub');
const prevBtn = document.getElementById('spherePrev');
const nextBtn = document.getElementById('sphereNext');
const detailsBtn = document.getElementById('sphereDetailsBtn');
const closeSelBtn = document.getElementById('sphereCloseSelBtn');
const motionBtn = document.getElementById('sphereMotionToggle');
const motionStatus = document.getElementById('sphereMotionStatus');
const detailEl = document.getElementById('sphereDetail');
const detailImg = document.getElementById('sphereDetailImg');
const detailCode = document.getElementById('sphereDetailCode');
const detailTitle = document.getElementById('sphereDetailTitle');
const detailDesc = document.getElementById('sphereDetailDesc');
const detailOpen = document.getElementById('sphereDetailOpen');
const detailClose = document.getElementById('sphereDetailClose');
const gridViewBtn = document.getElementById('sphereGridViewBtn');
const listViewBtn = document.getElementById('sphereListViewBtn');
const gridBox = document.getElementById('sphereGridBox');
const listBox = document.getElementById('sphereListBox');

const N = 21;
const FOV = 60;
const CAM_Z = 12;

let motionOn = !prefersReducedMotion();
let reducedMq = null;

function setMotion(on) {
  motionOn = on;
  if (motionBtn) {
    motionBtn.setAttribute('aria-pressed', String(on));
    motionBtn.textContent = on ? '暫停動態' : '播放動態';
  }
  if (motionStatus) motionStatus.textContent = on ? '動態播放中' : '動態已暫停（拖曳仍可操作）';
  if (wrapEl) wrapEl.dataset.motion = on ? 'playing' : 'paused';
}

function failFallback() {
  document.documentElement.classList.add('mp-no-webgl');
  document.documentElement.classList.remove('mp-webgl-ok');
  if (wrapEl) wrapEl.dataset.ready = 'false';
  window.__sphereStop?.();
}

// 同 Ribbon：播放切換在 await 之前就綁定，init 完成後以當下 motionOn 套用影片池。
motionBtn?.addEventListener('click', () => {
  setMotion(!motionOn);
  window.__sphereApplyMotion?.();
});
setMotion(motionOn);

// 列表／表格切換（純 HTML，不依賴 WebGL，失敗時也要能切換）
function setViewMode(mode) {
  const grid = mode === 'grid';
  if (gridBox) gridBox.hidden = !grid;
  if (listBox) listBox.hidden = grid;
  gridViewBtn?.setAttribute('aria-pressed', String(grid));
  listViewBtn?.setAttribute('aria-pressed', String(!grid));
  if (wrapEl) wrapEl.dataset.view = mode;
}
gridViewBtn?.addEventListener('click', () => setViewMode('grid'));
listViewBtn?.addEventListener('click', () => setViewMode('list'));

async function init() {
  let THREE;
  try {
    THREE = await import('./lib/three/three.module.min.js');
    if (!canvas || !wrapEl) throw new Error('missing stage');
    const probe = document.createElement('canvas');
    if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new Error('no webgl');
  } catch (err) {
    console.warn('球形 WebGL 不可用，改用作品列表', err);
    failFallback();
    return;
  }
  reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  setMotion(motionOn);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('球形 renderer 建立失敗，改用作品列表', err);
    failFallback();
    return;
  }
  renderer.setClearColor(0x08080d, 1);
  if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x08080d);
  scene.fog = new THREE.Fog(0x08080d, 16, 30);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);
  camera.lookAt(0, 0, 0);

  const group = new THREE.Group();
  scene.add(group);

  // ---- Fibonacci 方向（契約公式） ----
  const dirs = [];
  for (let i = 0; i < N; i++) {
    const y = i * (2 / N) - 1 + 1 / N;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = Math.PI * (3 - Math.sqrt(5)) * i;
    dirs.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize());
  }

  // ---- 版面換算：CSS px -> world（visible height at sphere depth / viewport height） ----
  let layout = { radius: 3.5, planeW: 1.6, planeH: 1.0, zoomW: 6, zoomH: 3.8, worldPerPx: 0.015 };
  function computeLayout(w, h) {
    const visH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const wpp = visH / Math.max(1, h);
    const phone = isPhoneLayout();
    const planeCss = phone ? 72 : (w <= 1440 ? 92 : 104);
    const radiusCss = phone
      ? Math.max(120, w / 2 - 24 - planeCss / 2)
      : (w <= 1440 ? 200 : 250);
    const planeW = planeCss * wpp;
    const planeH = planeW * 0.64;
    const visW = visH * (w / Math.max(1, h));
    const maxZoomH = visH * (phone ? 0.6 : 0.7);
    const maxZoomW = visW * (phone ? 0.86 : 0.8);
    const zoomH = Math.min(maxZoomH, maxZoomW * 0.64);
    const zoomW = zoomH / 0.64;
    layout = {
      radius: radiusCss * wpp,
      planeW, planeH,
      zoomW, zoomH,
      worldPerPx: wpp,
    };
  }

  // ---- 平面 ----
  const posterCanvases = await Promise.all(MOTION_WORKS.map((w) => loadPosterCanvas(w)));
  const planes = [];
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < N; i++) {
    const work = MOTION_WORKS[i % MOTION_WORKS.length];
    const tex = new THREE.CanvasTexture(posterCanvases[i % MOTION_WORKS.length]);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.userData.work = work;
    mesh.userData.index = i;
    mesh.userData.dir = dirs[i];
    group.add(mesh);
    const entry = { work, frontMat: mat, posterTex: tex, mesh, index: i, primary: i < MOTION_WORKS.length };
    mesh.userData.entry = entry;
    planes.push(entry);
  }
  const pool = new PreviewPool(THREE, { getMax: () => (isPhoneLayout() ? 2 : 5) });

  // ---- 旋轉狀態（quaternion：idle 繞 23° 傾斜軸、拖曳 Y/X、慣性 .94、easing .11） ----
  const tiltAxis = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(23)), Math.cos(THREE.MathUtils.degToRad(23)), 0).normalize();
  const qTarget = new THREE.Quaternion();
  const qCurrent = new THREE.Quaternion();
  const _dq = new THREE.Quaternion();
  const _dq2 = new THREE.Quaternion();
  const AXIS_X = new THREE.Vector3(1, 0, 0);
  const AXIS_Y = new THREE.Vector3(0, 1, 0);
  let interacted = false;
  let inView = true;
  let selected = null; // entry
  let selectedT = 0;
  let selectedTarget = 0;

  function rotateTarget(dYaw, dPitch) {
    _dq.setFromAxisAngle(AXIS_Y, dYaw);
    _dq2.setFromAxisAngle(AXIS_X, clamp(dPitch, -0.4, 0.4));
    _dq.multiply(_dq2);
    qTarget.premultiply(_dq);
    qTarget.normalize();
  }

  function focusWork(workId) {
    const entry = planes.find((p) => p.work.id === workId);
    if (!entry) return;
    _dq.setFromUnitVectors(entry.mesh.userData.dir, new THREE.Vector3(0, 0, 1));
    qTarget.copy(_dq);
  }

  function frontMostEntry() {
    let best = null;
    let bestZ = -Infinity;
    const v = new THREE.Vector3();
    for (const p of planes) {
      v.copy(p.mesh.userData.dir).applyQuaternion(qCurrent);
      if (v.z > bestZ) { bestZ = v.z; best = p; }
    }
    return best;
  }

  // ---- 詳情面板 ----
  function fillDetail(work) {
    if (detailImg) { detailImg.src = work.img; detailImg.alt = `${work.title} 海報`; }
    if (detailCode) detailCode.textContent = work.code;
    if (detailTitle) detailTitle.textContent = work.title;
    if (detailDesc) detailDesc.textContent = work.desc;
    if (detailOpen) detailOpen.href = work.href;
  }
  function openDetail() {
    if (!selected || !detailEl) return;
    fillDetail(selected.work);
    detailEl.hidden = false;
    detailEl.dataset.open = 'true';
    detailClose?.focus();
  }
  function closeDetail(restoreFocus = true) {
    if (!detailEl) return;
    const wasOpen = !detailEl.hidden;
    detailEl.hidden = true;
    detailEl.dataset.open = 'false';
    if (wasOpen && restoreFocus) detailsBtn?.focus();
  }
  function deselect() {
    selected = null;
    selectedTarget = 0;
    closeDetail(false);
    if (closeSelBtn) closeSelBtn.disabled = true;
    if (detailsBtn) detailsBtn.disabled = false;
    if (wrapEl) wrapEl.dataset.selected = '';
  }
  function select(entry, { openAfter = null } = {}) {
    selected = entry;
    selectedTarget = 1;
    interacted = true;
    if (closeSelBtn) closeSelBtn.disabled = false;
    if (wrapEl) wrapEl.dataset.selected = entry.work.id;
    fillDetail(entry.work);
    if (openAfter === 'detail') openDetail();
  }

  detailClose?.addEventListener('click', () => { deselect(); detailsBtn?.focus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (detailEl && !detailEl.hidden) { deselect(); detailsBtn?.focus(); }
    else if (selected) deselect();
  });

  detailsBtn?.addEventListener('click', () => {
    if (selected) { openDetail(); return; }
    const entry = frontMostEntry();
    if (entry) select(entry, { openAfter: 'detail' });
  });
  closeSelBtn?.addEventListener('click', () => deselect());
  if (closeSelBtn) closeSelBtn.disabled = true;

  function stepWork(dir) {
    let idx;
    if (selected) idx = MOTION_WORKS.findIndex((w) => w.id === selected.work.id);
    else {
      const fm = frontMostEntry();
      idx = fm ? MOTION_WORKS.findIndex((w) => w.id === fm.work.id) : 0;
    }
    const next = MOTION_WORKS[(idx + dir + MOTION_WORKS.length) % MOTION_WORKS.length];
    focusWork(next.id);
    const entry = planes.find((p) => p.work.id === next.id);
    if (entry) select(entry);
  }
  prevBtn?.addEventListener('click', () => stepWork(-1));
  nextBtn?.addEventListener('click', () => stepWork(1));

  window.__sphereApplyMotion = () => {
    pool.setSuspended(!motionOn || document.hidden || !inView);
  };

  // ---- 指標：拖曳（慣性）＋點擊（<6px）＋hover raycast ----
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let dragging = false;
  let downPos = null;
  let lastPos = null;
  let velYaw = 0;
  let velPitch = 0;
  let hoverPos = null;
  let hoverEntry = null;

  function castAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(planes.map((p) => p.mesh), false);
    return hits[0]?.object.userData.entry || null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    interacted = true;
    downPos = { x: e.clientX, y: e.clientY };
    lastPos = { x: e.clientX, y: e.clientY };
    velYaw = 0; velPitch = 0;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging && lastPos) {
      const dx = e.clientX - lastPos.x;
      const dy = e.clientY - lastPos.y;
      lastPos = { x: e.clientX, y: e.clientY };
      rotateTarget(dx * 0.005, dy * 0.003);
      if (motionOn) { velYaw += dx * 0.001; velPitch += dy * 0.001; }
    } else if (e.pointerType === 'mouse') {
      hoverPos = { x: e.clientX, y: e.clientY };
    }
  });
  function endPointer(e) {
    if (!dragging) return;
    dragging = false;
    const moved = downPos ? Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) : 99;
    downPos = null;
    lastPos = null;
    if (moved < 6) {
      const entry = castAt(e.clientX, e.clientY);
      if (entry) {
        if (selected === entry) openDetail();
        else select(entry);
      } else if (selected) {
        deselect();
      }
    }
    if (!motionOn) { velYaw = 0; velPitch = 0; }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', () => { dragging = false; downPos = null; velYaw = 0; velPitch = 0; });

  wrapEl.addEventListener('keydown', (e) => {
    if (e.target === canvas || wrapEl === e.target) {
      if (e.key === 'ArrowRight') { e.preventDefault(); interacted = true; rotateTarget(0.35, 0); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); interacted = true; rotateTarget(-0.35, 0); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); interacted = true; rotateTarget(0, 0.22); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); interacted = true; rotateTarget(0, -0.22); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const fm = frontMostEntry();
        if (fm) { if (selected === fm) openDetail(); else select(fm); }
      }
    }
  });

  // ---- 每幀 ----
  let rafId = 0;
  let stopped = false;
  let lastT = performance.now();
  let frameCount = 0;
  const _v = new THREE.Vector3();
  const _w = new THREE.Vector3();

  function applyPlanes(dt) {
    group.quaternion.copy(qCurrent);
    group.updateMatrixWorld(true);
    for (const p of planes) {
      const dir = p.mesh.userData.dir;
      _v.copy(dir).multiplyScalar(layout.radius);
      const isSel = selected === p;
      const t = isSel ? selectedT : 0;
      let px = _v.x;
      let py = _v.y;
      let pz = _v.z;
      if (selectedT > 0) {
        const spread = lerp(1, 1.8, selectedT);
        if (isSel) {
          px = lerp(_v.x, 0, t);
          py = lerp(_v.y, 0, t);
          pz = lerp(_v.z, 0, t);
        } else {
          px = _v.x * spread;
          py = _v.y * spread;
          pz = _v.z * spread;
        }
      }
      p.mesh.position.set(px, py, pz);
      const wW = lerp(layout.planeW, layout.zoomW, t);
      const wH = lerp(layout.planeH, layout.zoomH, t);
      p.mesh.scale.set(wW, wH, 1);
      p.mesh.lookAt(camera.position);
      // 深度透明：正面不透明、背面淡出
      p.mesh.getWorldPosition(_w);
      const nz = clamp((_w.z + layout.radius) / (2 * layout.radius), 0, 1);
      let opacity = lerp(0.16, 1, Math.pow(nz, 1.4));
      if (selectedT > 0) {
        opacity = isSel ? 1 : opacity * lerp(1, 0.12, selectedT);
      }
      p.mesh.material.opacity = clamp(opacity, 0, 1);
      p.mesh.visible = p.mesh.material.opacity > 0.02;
      p._worldZ = _w.z;
      p._facing = nz;
    }
  }

  function tick(now) {
    if (stopped) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
    lastT = now;
    frameCount++;

    if (!dragging && motionOn && Math.abs(velYaw) > 0.00005) {
      rotateTarget(velYaw * 60 * dt * 2.2, velPitch * 60 * dt * 2.2);
      const decay = Math.pow(0.94, dt * 60);
      velYaw *= decay;
      velPitch *= decay;
    } else if (!dragging && !motionOn) {
      velYaw = 0; velPitch = 0;
    }

    if (motionOn && !interacted && !selected && !dragging) {
      _dq.setFromAxisAngle(tiltAxis, 0.001 * (dt * 60));
      qTarget.premultiply(_dq);
      qTarget.normalize();
    }

    const ease = motionOn ? 1 - Math.exp(-dt * 7) : 1;
    qCurrent.slerp(qTarget, clamp(ease, 0.02, 1));
    selectedT += (selectedTarget - selectedT) * (motionOn ? clamp(1 - Math.exp(-dt * 8), 0.02, 1) : 1);
    if (Math.abs(selectedTarget - selectedT) < 0.002) selectedT = selectedTarget;

    applyPlanes(dt);

    // hover（只在指標移動後、每幀至多查一次）
    if (hoverPos && !dragging) {
      const hit = castAt(hoverPos.x, hoverPos.y);
      hoverPos = null;
      hoverEntry = hit;
      if (hit) {
        if (hoverTitle) hoverTitle.textContent = hit.work.title;
        if (hoverSub) hoverSub.textContent = selected === hit ? '再點一次看詳情' : '點一下放大，點兩下看詳情';
        if (hoverEl) hoverEl.hidden = false;
        canvas.classList.add('mp-hovering');
      } else {
        if (hoverEl) hoverEl.hidden = true;
        canvas.classList.remove('mp-hovering');
      }
      if (wrapEl) wrapEl.dataset.hover = hit ? hit.work.id : '';
    }

    if (frameCount % 12 === 0) {
      if (motionOn && !document.hidden && inView) {
        const list = planes
          .map((p) => ({ entry: p, score: (p._facing || 0) * 10 - Math.abs(p._worldZ || 0) * 0.02 + (selected === p ? 100 : 0) }))
          .sort((a, b) => b.score - a.score);
        pool.update(list);
      } else {
        pool.pauseAll();
      }
    }

    renderer.render(scene, camera);
    if (wrapEl && wrapEl.dataset.ready !== 'true') {
      wrapEl.dataset.ready = 'true';
      canvas.dataset.ready = 'true';
      document.documentElement.classList.add('mp-webgl-ok');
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
  window.__sphereStop = () => { stopped = true; stopLoop(); pool.pauseAll(); };

  function resize() {
    const w = wrapEl.clientWidth;
    const h = wrapEl.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isPhoneLayout() ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    computeLayout(w, h);
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    console.warn('球形 WebGL context 遺失，改用作品列表');
    failFallback();
  });

  const io = new IntersectionObserver((es) => {
    inView = es[0].isIntersecting;
    if (inView && !document.hidden) { startLoop(); pool.setSuspended(!motionOn); }
    else { stopLoop(); }
  }, { threshold: 0.02 });
  io.observe(wrapEl);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (inView) { startLoop(); pool.setSuspended(!motionOn); }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); if (inView && !document.hidden) startLoop(); }, 120);
  });
  reducedMq?.addEventListener?.('change', () => { /* 使用者按鈕狀態優先，不強制覆寫 */ });

  resize();
  pool.setSuspended(!motionOn);
  startLoop();
}

init().catch((err) => {
  console.warn('球形初始化失敗，改用作品列表', err);
  failFallback();
});
