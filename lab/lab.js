// 首頁作品實驗室：照 motionsites「Experiments Gallery」prompt 逐字重做（單一全螢幕畫面、滾輪帶動）。
// 圖片與文字全部換成阮孟杰自己的 11 件作品；旋轉十字改用 three.js 金屬十字，不盜連原版影片。
import * as THREE from 'three';
import { wrap, centerIndex, ease, randomCode, wheelDelta, gridRect, crossJump, gridEase } from './lab-core.js?v=20261204a';
import { works } from './works.js?v=20261221a';
import { aiot } from './aiot.js';
import { youtubeFrame, ytId } from './aiot-render.js?v=20261220-play';

const N = works.length, COPIES = 3, TOTAL = N * COPIES;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PALETTES = { BLACK: [.055, .055, .065], RED: [.085, .05, .06], GREEN: [.059, .055, .078], YELLOW: [.08, .075, .05], BLUE: [.05, .06, .09] };

const CARD_VS = /* glsl */`
uniform float uX, uS, uCardW, uMobile, uK, uGrid;
uniform vec2 uRes;
uniform vec4 uGR;
varying vec2 vUv;
void main(){
  vUv = uv;
  float W = uRes.x, H = uRes.y;
  float cx = W * .5 + uX * W;
  float px = cx + position.x * uCardW * W;
  float dxn = abs(px - W * .5) / W * uK;
  float topY = H * (mix(.217, .26, uMobile) - .03 * smoothstep(.30, .45, dxn));
  float botY = H * (mix(.659, .60, uMobile) - .135 * smoothstep(.12, .39, abs(uX) * uK));
  float y = mix(botY, topY, uv.y);
  float cy = (topY + botY) * .5;
  px = cx + (px - cx) * uS;
  y = cy + (y - cy) * uS;
  vec2 gc = uGR.xy + uGR.zw * .5;
  vec2 g = vec2(uGR.x + uv.x * uGR.z, uGR.y + (1. - uv.y) * uGR.w);
  g = gc + (g - gc) * uS;
  px = mix(px, g.x, uGrid);
  y = mix(y, g.y, uGrid);
  gl_Position = vec4(px / W * 2. - 1., 1. - y / H * 2., 0., 1.);
}`;

const CARD_FS = /* glsl */`
uniform sampler2D uTex;
uniform float uHasTex, uRev, uSeed, uHover, uImgAspect, uFade;
uniform vec2 uSize;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 cover(vec2 uv){
  float ca = uSize.x / uSize.y;
  vec2 s = ca > uImgAspect ? vec2(1., uImgAspect / ca) : vec2(ca / uImgAspect, 1.);
  return vec2(.5 + (uv.x - .5) * s.x, .5 + (uv.y - .5) * s.y);
}
void main(){
  vec2 p = (vUv - .5) * uSize;
  float r = .048 * uSize.x;
  vec2 q = abs(p) - (uSize * .5 - r);
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  float a = (1. - smoothstep(-.8, .8, d)) * uFade;
  vec3 dark = vec3(.043, .043, .058);
  vec3 col = uHasTex > .5 ? texture2D(uTex, cover(vUv)).rgb : vec3(.05);
  vec2 grid = vec2(5., 7.);
  vec2 cell = floor(vUv * grid);
  float th = hash(cell + uSeed) * .92 + .04;
  if (th > uRev) {
    if (th - uRev < .12 && uHasTex > .5) col = mix(dark, texture2D(uTex, cover((cell + .5) / grid)).rgb * .8, .85);
    else col = dark;
  }
  col *= 1. + .08 * uHover;
  gl_FragColor = vec4(col, a);
}`;

const GLASS_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const GLASS_FS = /* glsl */`
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uBase;
varying vec2 vUv;
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 bg(vec2 px){
  float rd = length((px - uRes * .5) / uRes) * 1.4;
  return uBase * (1. + .25 * (1. - clamp(rd, 0., 1.)));
}
vec4 S(vec2 px){ return texture2D(tScene, clamp(px / uRes, 0., 1.)); }
float ch(vec2 px, int c){
  vec4 s = S(px); vec3 b = bg(px);
  if (c == 0) return b.r * (1. - s.a) + s.r;
  if (c == 1) return b.g * (1. - s.a) + s.g;
  return b.b * (1. - s.a) + s.b;
}
void main(){
  vec2 px = vUv * uRes;
  float W = uRes.x, H = uRes.y, m = min(W, H);
  vec2 c = px - uRes * .5, hb = uRes * .5;
  float R = .22 * m;
  float d = -sdBox(c, hb, R);
  float rim = .17 * m * (1. + .3 * smoothstep(.25, 0., vUv.y));
  float t = clamp(1. - d / rim, 0., 1.);
  float e = 1.;
  vec2 n = vec2(sdBox(c + vec2(e, 0.), hb, R) - sdBox(c - vec2(e, 0.), hb, R),
                sdBox(c + vec2(0., e), hb, R) - sdBox(c - vec2(0., e), hb, R));
  n = n / (length(n) + 1e-5);
  vec2 off = n * t * t * rim * .46;
  vec2 tg = vec2(-n.y, n.x) * t * t * t * .003 * m;
  vec3 col = vec3(0.);
  for (int i = -2; i <= 2; i++) {
    vec2 o = tg * float(i);
    col.r += ch(px - off * 1.06 + o, 0);
    col.g += ch(px - off + o, 1);
    col.b += ch(px - off * .94 + o, 2);
  }
  col /= 5.;
  col += (hash(px + fract(uTime)) - .5) * .012;
  float ang = atan((px.y - H * .5) / H, (px.x - W * .5) / W);
  float T = uTime;
  float lr = .5 + .5 * (.62 * sin(2. * ang + .55 * T) + .38 * sin(3. * ang - .41 * T + 1.7));
  float lg = .5 + .5 * (.62 * sin(2. * ang - .47 * T + 2.3) + .38 * sin(ang - .33 * T + 4.1));
  float lb = .5 + .5 * (.62 * sin(ang + .38 * T + 4.6) + .38 * sin(3. * ang + .52 * T + .9));
  vec3 L = vec3(smoothstep(.32, .9, lr), smoothstep(.32, .9, lg), smoothstep(.32, .9, lb));
  L.g *= 1. - .65 * L.r;
  float k = clamp(min(min(min(px.x, W - px.x) / (.12 * W), px.y / (.19 * H)), (H - px.y) / (.09 * H)), 0., 1.);
  float mask = pow(1. - k, 1.7);
  vec3 light = L + vec3(.16, .15, .34);
  light = mix(light, vec3(dot(light, vec3(.299, .587, .114))), .12);
  col += light * mask * .34;
  gl_FragColor = vec4(col, 1.);
}`;

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// 金屬十字的 matcap（canvas 畫的槍灰色球）
function matcapTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const base = g.createRadialGradient(92, 80, 6, 128, 128, 128);
  base.addColorStop(0, '#ffffff'); base.addColorStop(.18, '#d9d6e4'); base.addColorStop(.42, '#9693a6');
  base.addColorStop(.72, '#46434f'); base.addColorStop(.9, '#77748a'); base.addColorStop(1, '#c4c1d2');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const rim = g.createRadialGradient(170, 190, 4, 170, 190, 60);
  rim.addColorStop(0, 'rgba(190,186,210,.55)'); rim.addColorStop(1, 'rgba(190,186,210,0)');
  g.fillStyle = rim; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function crossMesh() {
  const a = .17, b = .5, s = new THREE.Shape();
  s.moveTo(-a, b); s.lineTo(a, b); s.lineTo(a, a); s.lineTo(b, a); s.lineTo(b, -a); s.lineTo(a, -a); s.lineTo(a, -b);
  s.lineTo(-a, -b); s.lineTo(-a, -a); s.lineTo(-b, -a); s.lineTo(-b, a); s.lineTo(-a, a); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: .26, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 4, curveSegments: 4 });
  geo.center();
  return new THREE.Mesh(geo, new THREE.MeshMatcapMaterial({ matcap: matcapTexture() }));
}

/** @returns {boolean} false 代表無法啟用（沒有 WebGL），呼叫端顯示保底卡牆 */
export function initLab() {
  if (!webglOK()) return false;
  const $ = s => document.querySelector(s);
  const canvas = $('.lab-canvas'), labelsBox = $('.lab-labels'), titleEl = $('.lab-title'), tickEl = $('.lab-tick'),
    crossBtn = $('.lab-cross'), toastEl = $('.lab-toast'), detail = $('.lab-detail'), nowEl = $('#lab-now'), gridBtn = $('.n-grid'), sfxBtn = $('.f-sfx');
  document.querySelectorAll('.js-year').forEach(e => { e.textContent = new Date().getFullYear(); });

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { return false; }
  renderer.autoClear = false;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const camera = new THREE.Camera();
  const scene = new THREE.Scene();
  const rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const glassScene = new THREE.Scene();
  const glassU = { tScene: { value: rt.texture }, uRes: { value: new THREE.Vector2() }, uTime: { value: 0 }, uBase: { value: new THREE.Vector3(...PALETTES.GREEN) } };
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: glassU, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, depthTest: false }));
  glass.frustumCulled = false; glassScene.add(glass);
  const baseTarget = new THREE.Vector3(...PALETTES.GREEN);

  // 日夜場景：site-upgrade.js 派發 window 事件 mj-scene（detail 'day'/'night'），
  // 初始化也讀 document.documentElement.dataset.scene；day 用亮色，night 還原原色（目前色盤）。
  const DAY_BASE = [0.88, 0.90, 0.86];
  let sceneDay = document.documentElement.dataset.scene === 'day';
  function applySceneBase() { baseTarget.set(...(sceneDay ? DAY_BASE.map((value, i) => Math.min(.96, value + (PALETTES.GREEN[i] - .06) * 2)) : PALETTES.GREEN)); }
  addEventListener('mj-scene', e => { sceneDay = e.detail === 'day'; applySceneBase(); });
  applySceneBase();

  // 十字（獨立透視場景，畫進同一張 render target，所以也會被玻璃邊折射）
  const crossScene = new THREE.Scene();
  const pcam = new THREE.PerspectiveCamera(30, 1, .1, 50); pcam.position.z = 10;
  const cross = crossMesh(); crossScene.add(cross);
  let crossAng = 0, crossBoost = 0;

  // 卡片：3 份 × N 張，無限循環
  const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
  const textures = works.map(w => {
    const rec = { tex: null, aspect: .68 };
    loader.load(w.img, tex => { tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; rec.tex = tex; rec.aspect = tex.image.width / tex.image.height; });
    return rec;
  });
  const geo = new THREE.PlaneGeometry(1, 1, 48, 1);
  const cards = [];
  for (let i = 0; i < TOTAL; i++) {
    const u = {
      uX: { value: 0 }, uS: { value: 1 }, uCardW: { value: .174 }, uMobile: { value: 0 }, uK: { value: 1 }, uRes: { value: new THREE.Vector2() },
      uGrid: { value: 0 }, uGR: { value: new THREE.Vector4() }, uFade: { value: 1 },
      uTex: { value: null }, uHasTex: { value: 0 }, uRev: { value: 0 }, uSeed: { value: Math.random() * 100 }, uHover: { value: 0 },
      uImgAspect: { value: .68 }, uSize: { value: new THREE.Vector2(1, 1) }
    };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: CARD_VS, fragmentShader: CARD_FS, transparent: true, depthTest: false }));
    mesh.frustumCulled = false; scene.add(mesh);
    const label = document.createElement('span'); label.className = 'lab-label'; label.textContent = works[i % N].code; labelsBox.appendChild(label);
    cards.push({ i, w: i % N, mesh, u, label, x: 0, visible: false, revStart: -1e9, hover: 0, primary: false });
  }

  // 尺寸
  let W = 1, H = 1, mobile = false, CARD_W = .174, PITCH = .1786, K = 1;
  function resize() {
    W = innerWidth; H = innerHeight;
    mobile = W < 760;
    // 手機：prompt 的卡寬在直式螢幕會變成細長條，改依螢幕高度算，維持約 .68 的比例
    CARD_W = mobile ? Math.min(.5, .68 * .34 * H / W) : .174; PITCH = mobile ? CARD_W * 1.026 : .1786; K = mobile ? .31 / CARD_W : 1;
    renderer.setSize(W, H, false);
    rt.setSize(Math.round(W * dpr), Math.round(H * dpr));
    glassU.uRes.value.set(W, H);
    pcam.aspect = W / H; pcam.updateProjectionMatrix();
    for (const c of cards) { c.u.uRes.value.set(W, H); c.u.uCardW.value = CARD_W; c.u.uMobile.value = mobile ? 1 : 0; c.u.uK.value = K; }
  }
  resize();
  addEventListener('resize', resize);

  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const topAt = pxX => H * ((mobile ? .26 : .217) - .03 * smoothstep(.30, .45, Math.abs(pxX - W / 2) / W * K));
  const botAt = uX => H * ((mobile ? .60 : .659) - .135 * smoothstep(.12, .39, Math.abs(uX) * K));
  let gridP = 0, gridOn = false;
  // 卡片在螢幕上的矩形（CPU 版的頂點運算，用來放標籤與點選）
  function rectOf(c) {
    const s = c.u.uS.value, cx = W / 2 + c.x * W, hw = CARD_W * W / 2;
    const tl = topAt(cx - hw), tr = topAt(cx + hw), b = botAt(c.x), cy = (Math.min(tl, tr) + b) / 2;
    const strip = { l: cx - hw * s, r: cx + hw * s, t: cy + (Math.min(tl, tr) - cy) * s, b: cy + (b - cy) * s, tl: cy + (tl - cy) * s, tr: cy + (tr - cy) * s };
    if (!c.primary || gridP < .001) return strip;
    const g = gridRect(c.w, W, H, N), gx = g.x + g.w / 2, gy = g.y + g.h / 2;
    const G = { l: gx - g.w / 2 * s, r: gx + g.w / 2 * s, t: gy - g.h / 2 * s, b: gy + g.h / 2 * s };
    const m = (a, b) => a + (b - a) * gridP;
    return { l: m(strip.l, G.l), r: m(strip.r, G.r), t: m(strip.t, G.t), b: m(strip.b, G.b), tl: m(strip.tl, G.t), tr: m(strip.tr, G.t) };
  }

  // 音效（SFX 開啟時）
  let audio = null, sfx = false;
  function blip(freq) {
    if (!sfx) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(.035, t); g.gain.exponentialRampToValueAtTime(.0001, t + .08);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .09);
    } catch { /* 不支援 WebAudio 就安靜 */ }
  }
  sfxBtn.addEventListener('click', () => { sfx = !sfx; sfxBtn.setAttribute('aria-pressed', String(sfx)); if (sfx) blip(660); });

  // 輸入：滾輪、拖曳、方向鍵都只改 target，沒有自動漂移、沒有吸附
  let pos = 0, target = 0;
  const detailOpen = () => detail.classList.contains('open');
  addEventListener('wheel', e => {
    if (detailOpen() || gridOn) return;
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
    target += wheelDelta(e.deltaY * k, e.deltaX * k, mobile);
  }, { passive: false });
  let drag = null, hoverCard = null;
  const pick = (x, y) => {
    let best = null;
    for (const c of cards) {
      if (gridP > .5 ? !c.primary : Math.abs(c.x) > .62) continue;
      const r = rectOf(c); if (x >= r.l && x <= r.r && y >= Math.min(r.t, r.tl, r.tr) && y <= r.b) best = c;
    }
    return best;
  };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, start: target, moved: false, id: e.pointerId }; });
  addEventListener('pointermove', e => {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 5) drag.moved = true;
      if (drag.moved && !gridOn) target = drag.start - dx / W * 1.1;
    }
    hoverCard = e.pointerType === 'mouse' && !drag?.moved ? pick(e.clientX, e.clientY) : null;
    canvas.style.cursor = hoverCard ? 'pointer' : '';
  }, { passive: true });
  addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasDrag = drag.moved; drag = null;
    if (!wasDrag) { const c = pick(e.clientX, e.clientY); if (c) openDetail(c.w); }
  });
  addEventListener('pointercancel', () => { drag = null; });
  addEventListener('keydown', e => {
    const idle = document.activeElement === document.body || document.activeElement === canvas;
    if (!detailOpen() && !gridOn && idle && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(center < 0 ? 0 : center); return; }
    if (detailOpen() || gridOn || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault();
    target = (Math.round(target / PITCH) + (e.key === 'ArrowRight' ? 1 : -1)) * PITCH;
  });
  crossBtn.addEventListener('click', () => { target = (Math.round(target / PITCH) + crossJump(Math.random)) * PITCH; blip(220); });

  // 提示泡泡
  let toastTimer = 0;
  document.querySelectorAll('[data-toast]').forEach(b => b.addEventListener('click', () => {
    toastEl.textContent = b.dataset.toast; toastEl.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1800);
  }));

  // LIST/GRID：每件作品取最靠近中間的那一份，變形成置中格線
  let now = performance.now();
  const workList = $('.lab-list');
  const workButtons = [...workList.querySelectorAll('[data-open]')];
  function positionWorkButtons() {
    if (!gridOn) return;
    for (const button of workButtons) {
      const { x, y, w, h } = gridRect(Number(button.dataset.open), W, H, N);
      Object.assign(button.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    }
  }
  addEventListener('resize', positionWorkButtons);
  gridBtn.addEventListener('click', () => {
    gridOn = !gridOn;
    gridBtn.setAttribute('aria-pressed', String(gridOn));
    document.body.classList.toggle('is-grid', gridOn);
    workList.classList.toggle('sr-only', !gridOn);
    positionWorkButtons();
    if (gridOn) {
      for (let w = 0; w < N; w++) {
        let best = null;
        for (const c of cards) if (c.w === w && (!best || Math.abs(c.x) < Math.abs(best.x))) best = c;
        cards.forEach(c => { if (c.w === w) c.primary = c === best; });
      }
    }
    for (const c of cards) if (c.primary) c.revStart = now + Math.random() * 120;
  });

  // 詳情
  const dImg = detail.querySelector('img'), dPreview = detail.querySelector('.d-preview'),
    dNum = detail.querySelector('.d-num'), dCode = detail.querySelector('.d-code'),
    dTitle = detail.querySelector('.d-title'), dDesc = detail.querySelector('.d-desc'), dGo = detail.querySelector('.d-go'),
    dClose = detail.querySelector('.d-close'), dBlocks = detail.querySelector('.d-blocks');
  const showcase = detail.querySelector('.d-showcase');
  const player = showcase.querySelector('.d-player');
  showcase.querySelector('.d-demo').href = aiot.demo;
  for (const video of aiot.videos) {
    const id = ytId(video.url);
    const link = document.createElement('a');
    link.href = video.url;
    link.textContent = video.title;
    link.target = '_blank';
    link.rel = 'noopener';
    if (id) link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (player.firstElementChild?.dataset.videoId === id) return;
      const iframe = youtubeFrame(id, video.title);
      iframe.dataset.videoId = id;
      player.replaceChildren(iframe);
      player.hidden = false;
    });
    showcase.querySelector('.d-videos').appendChild(link);
  }
  const caption = $('.lab-caption'), hint = $('.lab-hint');
  const share = detail.querySelector('.d-share'), status = detail.querySelector('.d-status');
  canvas.addEventListener('pointerup', () => { hint.hidden = true; }, { once: true });
  share.addEventListener('click', async () => {
    const url = new URL(location.href);
    url.hash = share.dataset.fragment;
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = '已複製';
    } catch {
      status.textContent = url.href;
    }
  });
  let lastFocus = null, closeTimer = 0;
  function openDetail(i) {
    const w = works[i];
    share.dataset.fragment = 'work-' + w.id;
    status.textContent = '';
    hint.hidden = true;
    const isAiot = w.href === 'about.html#aiot';
    showcase.hidden = !isAiot;
    detail.classList.toggle('has-showcase', isAiot);
    dImg.src = w.img; dImg.alt = w.title + ' 海報';
    dPreview.hidden = true;
    const previewSrc = { aiot: 'lab/img/aiot-demo.jpg', fitting: 'lab/img/preview-fitting.webp' }[w.id];
    if (previewSrc) {
      dPreview.src = previewSrc;
      dPreview.alt = w.title + ' 預覽';
      dPreview.decode().then(() => {
        if (dPreview.getAttribute('src') === previewSrc) dPreview.hidden = false;
      }).catch(() => { /* 預覽無法載入時保留完整海報 */ });
    } else {
      dPreview.removeAttribute('src');
      dPreview.alt = '';
    }
    dNum.textContent = 'EXPERIMENT ' + String(i + 1).padStart(2, '0');
    dCode.textContent = w.code; dTitle.textContent = w.title; dDesc.textContent = w.desc;
    dGo.href = w.href;
    dGo.textContent = isAiot ? '看完整專題與海報 →' : w.href === 'about.html' ? '到關於頁看看 →' : '開啟作品 →';
    dBlocks.innerHTML = '';
    for (let k = 0; k < 35; k++) { const s = document.createElement('i'); s.style.animationDelay = (300 + Math.random() * 700) + 'ms'; dBlocks.appendChild(s); }
    // 用 Enter 從空白處開的，關掉後焦點回到清單裡同一件作品，Tab 才接得下去
    lastFocus = document.activeElement === document.body || document.activeElement === canvas
      ? document.querySelector(`[data-open="${i}"]`) : document.activeElement;
    clearTimeout(closeTimer);
    detail.hidden = false; detail.inert = false; detail.scrollTop = 0;
    requestAnimationFrame(() => { if (!detail.inert) detail.classList.add('open'); });
    setInert(true);
    dClose.focus();
    blip(440);
  }
  // 詳情開著時，背景全部 inert，Tab 不會跑出去
  const behind = document.querySelectorAll('.lab-nav, .lab-foot, .style-switcher, .lab-cross, .lab-list, .lab-toast, .hub-launcher');
  function setInert(on) { behind.forEach(el => { el.inert = on; if (on) el.setAttribute('aria-hidden', 'true'); else el.removeAttribute('aria-hidden'); }); }
  function closeDetail() {
    player.replaceChildren();
    player.hidden = true;
    setInert(false);
    if (location.hash === '#' + share.dataset.fragment) {
      const url = new URL(location.href);
      url.hash = '';
      history.replaceState(history.state, '', url);
    }
    detail.classList.remove('open');
    detail.inert = true;
    closeTimer = setTimeout(() => { detail.hidden = true; }, 700);
    lastFocus && lastFocus.focus && lastFocus.focus();
  }
  dClose.addEventListener('click', closeDetail);
  detail.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeDetail(); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...detail.querySelectorAll('a[href], button, iframe')].filter(el => !el.closest('[hidden]'));
    const first = focusable[0], last = focusable.at(-1);
    if (e.shiftKey ? document.activeElement !== first : document.activeElement !== last) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  });
  workButtons.forEach(b => {
    const work = works[Number(b.dataset.open)];
    b.setAttribute('aria-label', `查看作品：${work.title}`);
    const label = document.createElement('span');
    label.textContent = work.title.split(/ · |・/)[0];
    b.replaceChildren(label);
    b.addEventListener('click', () => openDetail(+b.dataset.open));
    // 鍵盤 Tab 到清單裡的作品時，輪播轉到那件，讓看得見的人也知道焦點在哪
    b.addEventListener('focus', () => { if (!gridOn) target += wrap(+b.dataset.open * PITCH - target, N * PITCH); });
  });

  // 主迴圈
  let last = performance.now(), frame = 0, center = -1;
  const t0 = last;
  function loop(t) {
    requestAnimationFrame(loop);
    now = t;
    const dt = Math.min(.1, (t - last) / 1000); last = t;
    // 手機的作品詳情是不透明全螢幕，背景看不到就不重繪（省電、降溫）
    if (mobile && !detail.hidden) return;
    const time = (t - t0) / 1000;
    frame++;
    pos = REDUCED ? target : ease(pos, target, dt);
    gridP = REDUCED ? Number(gridOn) : gridEase(gridP, Number(gridOn), dt);
    if (!gridOn && gridP < .001) for (const c of cards) c.primary = false;
    const spanX = TOTAL * PITCH, xs = [];
    for (const c of cards) {
      c.x = wrap(c.i * PITCH - pos, spanX); xs.push(c.x);
      const u = c.u;
      u.uX.value = c.x;
      const vis = Math.abs(c.x) < (mobile ? 1.2 : .62);
      const tex = textures[c.w];
      if (tex.tex && !u.uHasTex.value) { u.uTex.value = tex.tex; u.uHasTex.value = 1; u.uImgAspect.value = tex.aspect; }
      if (vis && !c.visible && time > 1.5) c.revStart = t + Math.random() * 120;
      c.visible = vis;
      // 開場：依離中心距離錯開揭露；之後每次進入畫面重新揭露 750ms
      const intro = (time - .2 - Math.abs(c.x) * .8) / .9;
      const rev = (t - c.revStart) / 750;
      u.uRev.value = REDUCED ? 1 : Math.min(1, Math.max(0, time < 2.4 && c.revStart < 0 ? intro : rev));
      u.uGrid.value = c.primary ? gridP : 0;
      u.uFade.value = c.primary ? 1 : 1 - gridP;
      if (c.primary) { const g = gridRect(c.w, W, H, N); u.uGR.value.set(g.x, g.y, g.w, g.h); }
      c.hover += ((hoverCard === c ? 1 : 0) - c.hover) * Math.min(1, dt * 12);
      u.uHover.value = c.hover; u.uS.value = 1 + .015 * c.hover;
      const r = rectOf(c);
      u.uSize.value.set((r.r - r.l) * dpr, (r.b - Math.min(r.tl, r.tr)) * dpr);
      const show = (c.primary || gridP < .5) && (vis || c.primary) && u.uFade.value > .02;
      if (show) {
        const ang = Math.atan2(r.tr - r.tl, r.r - r.l);
        c.label.style.transform = `translate(${(r.l + 2).toFixed(1)}px, ${(r.tl - H * .006).toFixed(1)}px) translateY(-100%) rotate(${ang.toFixed(4)}rad)`;
        c.label.style.opacity = c.primary ? '1' : String(1 - gridP);
      } else c.label.style.opacity = '0';
    }
    // 中心卡與亂碼標題
    const w = cards[centerIndex(xs)].w;
    if (!REDUCED && Math.abs(target - pos) > .004) { if (frame % 3 === 0) titleEl.textContent = randomCode(Math.random); }
    else if (titleEl.textContent !== works[w].code) titleEl.textContent = works[w].code;
    if (w !== center) {
      if (center >= 0) blip(1400);
      center = w;
      caption.textContent = works[w].title;
      tickEl.style.left = (w / (N - 1) * 100) + '%';
      nowEl.textContent = works[w].code + ' ' + works[w].title;
    }
    // 十字：自己慢慢轉（約 5 秒一圈），捲得越快轉得越快
    crossBoost += (Math.min(25, Math.abs(target - pos) * 60) - crossBoost) * Math.min(1, dt * 6);
    if (!REDUCED) crossAng += dt * (Math.PI * 2 / 5) * (1 + crossBoost);
    cross.rotation.set(-.32 + (REDUCED ? 0 : .1 * Math.sin(time * .7)), REDUCED ? .5 : crossAng, .12);
    const vh = 2 * pcam.position.z * Math.tan(THREE.MathUtils.degToRad(pcam.fov / 2));
    const size = (mobile ? .14 : .042) * W / H * vh;
    cross.scale.setScalar(size * (1 - gridP));
    cross.position.set(0, -(mobile ? .70 : .76) * vh + vh / 2, 0);
    glassU.uBase.value.lerp(baseTarget, .05);
    glassU.uTime.value = REDUCED ? 0 : time; // 減少動態：流光與雜訊靜止
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(crossScene, pcam);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(glassScene, camera);
  }
  function openSharedWork() {
    const index = works.findIndex(work => location.hash === '#work-' + work.id);
    if (index < 0) return;
    target = pos = index * PITCH;
    openDetail(index);
  }
  addEventListener('hashchange', openSharedWork);
  openSharedWork();
  // 字型最多等 300ms：慢速網路下不讓整個 WebGL 畫面卡在等字型
  Promise.race([document.fonts ? document.fonts.ready : null, new Promise(r => setTimeout(r, 300))]).then(() => requestAnimationFrame(loop));
  return true;
}
