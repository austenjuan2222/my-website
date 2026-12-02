// 首頁作品實驗室：弧形作品卡（WebGL）＋玻璃邊緣 RGB 流光。
// 風格參考 motionsites「Experiments Gallery」prompt；圖片與文字全部是本站自己的作品。
import * as THREE from 'three';
import { wrap, centerIndex, ease, randomCode, progressToPos } from './lab-core.js';
import { works } from './works.js';

const N = works.length, COPIES = 3, TOTAL = N * COPIES;
const PALETTES = { BLACK: [.055, .055, .065], RED: [.085, .05, .06], GREEN: [.059, .055, .078], YELLOW: [.08, .075, .05], BLUE: [.05, .06, .09] };

const CARD_VS = /* glsl */`
uniform float uX, uS, uCardW, uMobile, uK;
uniform vec2 uRes;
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
  gl_Position = vec4(px / W * 2. - 1., 1. - y / H * 2., 0., 1.);
}`;

const CARD_FS = /* glsl */`
uniform sampler2D uTex;
uniform float uHasTex, uRev, uSeed, uHover, uImgAspect;
uniform vec2 uSize;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 cover(vec2 uv){
  float ca = uSize.x / uSize.y;
  vec2 s = ca > uImgAspect ? vec2(1., uImgAspect / ca) : vec2(ca / uImgAspect, 1.);
  return vec2(.5 + (uv.x - .5) * s.x, 1. - (1. - uv.y) * s.y);
}
void main(){
  vec2 p = (vUv - .5) * uSize;
  float r = .048 * uSize.x;
  vec2 q = abs(p) - (uSize * .5 - r);
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  float a = 1. - smoothstep(-.8, .8, d);
  vec3 dark = vec3(.043, .043, .058);
  vec3 col = uHasTex > .5 ? texture2D(uTex, cover(vUv)).rgb : vec3(.05);
  vec2 grid = vec2(5., 7.);
  vec2 cell = floor(vUv * grid);
  float th = hash(cell + uSeed) * .92 + .04;
  if (th > uRev) {
    if (th - uRev < .12 && uHasTex > .5) {
      vec3 pix = texture2D(uTex, cover((cell + .5) / grid)).rgb * .8;
      col = mix(dark, pix, .85);
    } else col = dark;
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

/**
 * @param {{section:HTMLElement, stage:HTMLElement, detail:HTMLElement}} els
 * @returns {boolean} false 代表無法啟用（沒有 WebGL），呼叫端顯示保底卡牆
 */
export function initLab({ section, stage, detail }) {
  if (!webglOK()) return false;
  document.body.appendChild(detail); // 移出 .page 的堆疊層，才能蓋過小鞭與導覽列
  const canvas = stage.querySelector('.lab-canvas');
  const labelsBox = stage.querySelector('.lab-labels');
  const titleEl = stage.querySelector('.lab-title');
  const nameEl = stage.querySelector('.lab-name');
  const tickEl = stage.querySelector('.lab-tick');
  const countEl = stage.querySelector('.lab-count');
  const crossEl = stage.querySelector('.lab-cross');
  const yearEl = stage.querySelector('.js-year'); if (yearEl) yearEl.textContent = new Date().getFullYear();
  let crossAng = 0;

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false }); } catch { return false; }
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

  // 卡片
  const loader = new THREE.TextureLoader();
  const textures = works.map(w => {
    const rec = { tex: null, aspect: .68 };
    loader.load(w.img, tex => { tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; rec.tex = tex; rec.aspect = tex.image.width / tex.image.height; }, undefined, () => { /* 載入失敗：保持深色卡 */ });
    return rec;
  });
  const geo = new THREE.PlaneGeometry(1, 1, 48, 1);
  const cards = [];
  for (let i = 0; i < TOTAL; i++) {
    const u = {
      uX: { value: 0 }, uS: { value: 1 }, uCardW: { value: .174 }, uMobile: { value: 0 }, uK: { value: 1 }, uRes: { value: new THREE.Vector2() },
      uTex: { value: null }, uHasTex: { value: 0 }, uRev: { value: 0 }, uSeed: { value: Math.random() * 100 }, uHover: { value: 0 },
      uImgAspect: { value: .68 }, uSize: { value: new THREE.Vector2(1, 1) }
    };
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: CARD_VS, fragmentShader: CARD_FS, transparent: true, depthTest: false }));
    mesh.frustumCulled = false; scene.add(mesh);
    const label = document.createElement('span'); label.className = 'lab-label'; label.textContent = works[i % N].code; labelsBox.appendChild(label);
    cards.push({ i, w: i % N, mesh, u, label, x: 0, visible: false, seen: false, revStart: 0, hover: 0 });
  }

  // 尺寸
  let W = 1, H = 1, mobile = false, CARD_W = .174, PITCH = .1786, K = 1;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight;
    mobile = W < 760 || (H > W * 1.1 && W < 1100); // 手機與直立平板用同一套比例
    // 手機／直立平板：卡寬依螢幕高度算，維持約 .68 的直式比例
    CARD_W = mobile ? Math.min(.5, .68 * .34 * H / W) : .174; PITCH = mobile ? CARD_W * 1.08 : .1786; K = mobile ? .31 / CARD_W : 1;
    renderer.setSize(W, H, false);
    rt.setSize(Math.round(W * dpr), Math.round(H * dpr));
    glassU.uRes.value.set(W, H);
    for (const c of cards) { c.u.uRes.value.set(W, H); c.u.uCardW.value = CARD_W; c.u.uMobile.value = mobile ? 1 : 0; c.u.uK.value = K; }
  }
  resize();
  addEventListener('resize', resize);

  const topAt = (pxX) => H * ((mobile ? .26 : .217) - .03 * smoothstep(.30, .45, Math.abs(pxX - W / 2) / W * K));
  const botAt = (uX) => H * ((mobile ? .60 : .659) - .135 * smoothstep(.12, .39, Math.abs(uX) * K));
  function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function rectOf(c) {
    const cx = W / 2 + c.x * W, hw = CARD_W * W / 2 * c.u.uS.value;
    const top = Math.min(topAt(cx - hw), topAt(cx + hw)), bot = botAt(c.x);
    return { l: cx - hw, r: cx + hw, t: top, b: bot };
  }

  // 捲動 → 目標位置（單位：視窗寬）
  let pos = 0, target = 0;
  const span = () => Math.max(1, section.offsetHeight - innerHeight);
  const progress = () => Math.min(1, Math.max(0, (scrollY - section.offsetTop) / span()));
  const scrollToPos = p => scrollTo({ top: section.offsetTop + Math.min(1, Math.max(0, p / ((N - 1) * PITCH))) * span(), behavior: 'auto' });

  // 拖曳、點擊、hover
  let drag = null, hoverCard = null;
  const pick = (x, y) => {
    let best = null;
    for (const c of cards) { if (Math.abs(c.x) > .62) continue; const r = rectOf(c); if (x >= r.l && x <= r.r && y >= r.t && y <= r.b) best = c; }
    return best;
  };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, pos, moved: false, id: e.pointerId }; });
  addEventListener('pointermove', e => {
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 5) drag.moved = true;
      if (drag.moved && e.pointerType === 'mouse') scrollToPos(drag.pos - dx / W * 1.1);
    }
    const sr = stage.getBoundingClientRect();
    hoverCard = e.pointerType === 'mouse' ? pick(e.clientX - sr.left, e.clientY - sr.top) : null;
    canvas.style.cursor = hoverCard ? 'pointer' : '';
  }, { passive: true });
  addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasDrag = drag.moved; drag = null;
    if (wasDrag) return;
    const sr = stage.getBoundingClientRect();
    const c = pick(e.clientX - sr.left, e.clientY - sr.top);
    if (c) openDetail(c.w);
  });
  addEventListener('keydown', e => {
    if (detail.classList.contains('open') || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    const r = stage.getBoundingClientRect(); if (r.bottom < innerHeight * .5 || r.top > innerHeight * .5) return;
    e.preventDefault();
    const idx = Math.round(target / PITCH) + (e.key === 'ArrowRight' ? 1 : -1);
    scrollToPos(Math.min(N - 1, Math.max(0, idx)) * PITCH);
  });

  // 調色盤
  stage.querySelectorAll('[data-palette]').forEach(b => b.addEventListener('click', () => {
    baseTarget.set(...PALETTES[b.dataset.palette]);
    stage.querySelectorAll('[data-palette]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
  }));

  // 詳情
  const dImg = detail.querySelector('img'), dNum = detail.querySelector('.lab-d-num'), dCode = detail.querySelector('.lab-d-code'),
    dTitle = detail.querySelector('.lab-d-title'), dDesc = detail.querySelector('.lab-d-desc'), dGo = detail.querySelector('.lab-d-go'),
    dClose = detail.querySelector('.lab-d-close'), dBlocks = detail.querySelector('.lab-d-blocks');
  let lastFocus = null;
  function openDetail(i) {
    const w = works[i];
    dImg.src = w.img; dImg.alt = w.title + ' 畫面';
    dNum.textContent = 'EXPERIMENT ' + String(i + 1).padStart(2, '0');
    dCode.textContent = w.code; dTitle.textContent = w.title; dDesc.textContent = w.desc;
    dGo.href = w.href; dGo.textContent = w.href === '#pet' ? '叫小鞭出來聊天 →' : '開啟作品 →';
    dBlocks.innerHTML = '';
    for (let k = 0; k < 35; k++) { const s = document.createElement('i'); s.style.animationDelay = (300 + Math.random() * 700) + 'ms'; dBlocks.appendChild(s); }
    lastFocus = document.activeElement;
    detail.hidden = false; requestAnimationFrame(() => detail.classList.add('open'));
    dClose.focus();
  }
  function closeDetail() {
    detail.classList.remove('open');
    setTimeout(() => { detail.hidden = true; }, 500);
    lastFocus && lastFocus.focus && lastFocus.focus();
  }
  dClose.addEventListener('click', closeDetail);
  detail.addEventListener('click', e => { if (e.target === detail) closeDetail(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && detail.classList.contains('open')) closeDetail(); });
  dGo.addEventListener('click', e => {
    const href = dGo.getAttribute('href');
    if (href.startsWith('#')) {
      e.preventDefault(); closeDetail();
      if (href === '#pet') { const hit = document.querySelector('.pet-hit'); hit && hit.click(); }
      else { const t = document.querySelector(href); t && setTimeout(() => scrollTo({ top: t.getBoundingClientRect().top + scrollY - 70 }), 520); }
    }
  });

  // 只在看得到時渲染
  let onScreen = true;
  new IntersectionObserver(([en]) => { onScreen = en.isIntersecting; }).observe(stage);

  // 主迴圈
  let last = performance.now(), frame = 0, center = -1, t0 = last;
  const intro = t0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!onScreen) return;
    frame++;
    target = progressToPos(progress(), N) * PITCH;
    pos = ease(pos, target, dt);
    const spanX = TOTAL * PITCH;
    const xs = [];
    for (const c of cards) {
      c.x = wrap(c.i * PITCH - pos, spanX); xs.push(c.x);
      c.u.uX.value = c.x;
      const vis = Math.abs(c.x) < (mobile ? 1.2 : .62);
      const tex = textures[c.w];
      if (tex.tex && !c.u.uHasTex.value) { c.u.uTex.value = tex.tex; c.u.uHasTex.value = 1; c.u.uImgAspect.value = tex.aspect; }
      if (vis && !c.visible) { c.revStart = c.seen ? now + Math.random() * 120 : intro + 200 + Math.abs(c.x) * 800; c.seen = true; }
      c.visible = vis;
      c.u.uRev.value = vis ? Math.min(1, Math.max(0, (now - c.revStart) / 750)) : 0;
      c.hover += ((hoverCard === c ? 1 : 0) - c.hover) * Math.min(1, dt * 12);
      c.u.uHover.value = c.hover; c.u.uS.value = 1 + .015 * c.hover;
      const r = rectOf(c);
      c.u.uSize.value.set((r.r - r.l) * dpr, (r.b - r.t) * dpr);
      // 標籤：貼著卡片左上角，跟著上緣斜度轉
      if (vis && Math.abs(c.x) < .62) {
        const yl = topAt(r.l), yr = topAt(r.r);
        const ang = Math.atan2(yr - yl, r.r - r.l);
        c.label.style.transform = `translate(${(r.l + 2).toFixed(1)}px, ${(yl - H * .006).toFixed(1)}px) translateY(-100%) rotate(${ang.toFixed(4)}rad)`;
        c.label.style.opacity = '1';
      } else c.label.style.opacity = '0';
    }
    // 中心卡
    const mid = centerIndex(xs);
    const w = cards[mid].w;
    const moving = Math.abs(target - pos) > .004;
    if (moving) { if (frame % 3 === 0) titleEl.textContent = randomCode(Math.random); }
    else if (titleEl.textContent !== works[w].code) titleEl.textContent = works[w].code;
    if (w !== center) {
      center = w;
      nameEl.textContent = works[w].title;
      tickEl.style.left = (w / (N - 1) * 100) + '%';
      if (countEl) countEl.textContent = String(w + 1).padStart(2, '0') + ' / ' + N;
    }
    // 旋轉十字：捲得越快轉得越快
    crossAng = (crossAng + dt * (40 + Math.min(900, Math.abs(target - pos) * 6000))) % 360;
    if (crossEl) crossEl.style.transform = `rotateX(-18deg) rotateY(${crossAng.toFixed(1)}deg)`;
    glassU.uBase.value.lerp(baseTarget, .05);
    glassU.uTime.value = (now - t0) / 1000;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(glassScene, camera);
  }
  requestAnimationFrame(loop);

  // 鍵盤可用的作品清單（螢幕閱讀器也讀得到）
  stage.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openDetail(+b.dataset.open)));
  return true;
}
