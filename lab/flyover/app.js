// 飛越真實台灣。地形與影像由站內載入，啟用國道路況時才請求即時路況。
import * as THREE from 'three';
import { sunPosition } from '../freeway/sky-core.js';
import { equatorialToHorizontal, precessJ2000, starColor } from '../freeway/astronomy.js';
import { STAR_CATALOG } from '../freeway/star-catalog.js';
import * as S from './shaders.js?v=20261222-stars2';
import { beginFlight, FLIGHT_KEYS, flightConfig, stepFlight } from './manual-flight.js?v=20261215a';

import { readPilot, streamTerrain } from './stream.js?v=20261216-realism';

const DATA = 'data/taroko/';
const LON0 = 121.575, LAT0 = 24.20;
const KX = 111320 * Math.cos(LAT0 * Math.PI / 180);
const KZ = 110574;
const toX = (lon) => (lon - LON0) * KX;
const toZ = (lat) => -(lat - LAT0) * KZ;

const MOBILE = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const $ = (id) => document.getElementById(id);
// ?depth=std 回到一般深度緩衝（只供比對閃爍用）
const LOG_DEPTH = new URLSearchParams(location.search).get('depth') !== 'std';

// ---------- 地名（依最近距離顯示）----------
const PLACES = [
  ['臺北盆地',121.54,25.04],['淡水河口',121.41,25.18],['北海岸',121.63,25.25],
  ['宜蘭平原',121.76,24.72],['臺中',120.67,24.15],['日月潭',120.92,23.86],
  ['合歡山',121.28,24.14],['玉山',120.96,23.47],['阿里山',120.8,23.51],
  ['臺南',120.2,22.99],['高雄',120.3,22.62],['墾丁',120.79,21.95],
  ['臺東',121.14,22.76],['花蓮',121.6,23.98],['縱谷',121.35,23.35],
  ['澎湖',119.57,23.57],['望安',119.5,23.37],['七美',119.43,23.21],['花嶼',119.32,23.4],
  ['小琉球',120.37,22.34],['龜山島',121.95,24.84],['金門',118.35,24.45],['南竿',119.94,26.16],
  ['北竿',120.0,26.22],['莒光',119.96,25.96],['東引',120.49,26.37],['蘭嶼',121.55,22.04],['綠島',121.49,22.66],
  ['清水斷崖', 121.683, 24.215], ['崇德', 121.660, 24.172], ['立霧溪口', 121.652, 24.143],
  ['太魯閣口', 121.620, 24.158], ['砂卡礑', 121.603, 24.162], ['燕子口', 121.568, 24.173],
  ['九曲洞', 121.553, 24.172], ['綠水', 121.513, 24.180], ['天祥', 121.494, 24.181],
].map(([name, lon, lat]) => ({ name, x: toX(lon), z: toZ(lat) }));

// 航線：海上沿清水斷崖 → 立霧溪口 → 沿峽谷到天祥 → 爬升越過稜線回海岸（river=true 的點會吸附到溪谷最低處）
const ROUTE = [
  [121.745, 24.262], [121.716, 24.232], [121.694, 24.196], [121.668, 24.156],
  [121.640, 24.149, 1], [121.621, 24.157, 1], [121.602, 24.162, 1], [121.580, 24.171, 1],
  [121.566, 24.173, 1], [121.551, 24.172, 1], [121.530, 24.176, 1], [121.511, 24.178, 1],
  [121.495, 24.182, 1], [121.478, 24.200], [121.500, 24.236], [121.560, 24.256],
  [121.620, 24.266], [121.680, 24.276], [121.724, 24.282],
];

// 從綠水順流出峽谷，轉向北方沿斷崖飛，跨越山稜返回天祥。
const PILOT_ROUTE = [
  [121.513, 24.180, 1], [121.530, 24.176, 1], [121.551, 24.172, 1], [121.566, 24.173, 1],
  [121.580, 24.171, 1], [121.602, 24.162, 1], [121.621, 24.157, 1], [121.640, 24.149, 1],
  [121.662, 24.149], [121.674, 24.169], [121.686, 24.191], [121.693, 24.211],
  [121.705, 24.230], [121.705, 24.245], [121.672, 24.245], [121.620, 24.219],
  [121.572, 24.205], [121.527, 24.211], [121.495, 24.196], [121.494, 24.181, 1],
];

const WORLD_ROUTES = {
  taiwan: {name:'本島環遊',points:[[121.54,25.04],[121.7,25.15],[121.85,24.7],[121.65,24.12],[121.6,23.98],[121.25,23.3],[121.15,22.75],[120.86,22.3],[120.79,21.96],[120.5,22.35],[120.3,22.62],[120.2,22.99],[120.6,23.5],[120.67,24.15],[120.95,24.65],[121.25,24.95]]},
  north: {name:'北臺灣',points:[[121.54,25.04],[121.42,25.18],[121.63,25.27],[121.9,25.13],[121.95,24.84],[121.86,24.75],[121.55,24.65],[121.3,24.9]]},
  mountains: {name:'中央山脈',points:[[121.28,24.14],[121.1,23.9],[120.92,23.86],[120.8,23.51],[120.96,23.47],[121.15,23.7],[121.35,24.0]]},
  south: {name:'南臺灣',points:[[120.2,22.99],[120.3,22.62],[120.37,22.34],[120.79,21.96],[120.88,22.25],[120.65,22.75],[120.35,23.05]]},
  east: {name:'花東海岸',points:[[121.6,23.98],[121.5,23.65],[121.35,23.35],[121.14,22.76],[121.3,22.9],[121.5,23.3],[121.65,23.8]]},
  penghu: {name:'澎湖群島',points:[[119.57,23.57],[119.63,23.67],[119.55,23.72],[119.48,23.64],[119.47,23.55],[119.5,23.37],[119.43,23.21],[119.32,23.4],[119.48,23.55]]},
  kinmen: {name:'金門',points:[[118.35,24.45],[118.45,24.48],[118.47,24.42],[118.37,24.39],[118.27,24.43],[118.24,24.47]]},
  matsu: {name:'馬祖列島',points:[[119.94,26.16],[120.0,26.22],[120.23,26.27],[120.49,26.37],[120.3,26.43],[119.96,25.96]]},
  islands: {name:'綠島・蘭嶼',points:[[121.50,22.72],[121.49,22.66],[121.58,22.4],[121.57,22.04],[121.5,21.99],[121.45,22.15],[121.4,22.45]]},
};

const TIMES = { dawn: [6, 35], morning: [9, 30], dusk: [16, 35], night: [21, 30] };
const CLIFF_START = { lon: 121.6904, lat: 24.2145, altitude: 112, heading: 57, fov: 28, pitch: 2, viewLeft: 9 };
const CLIFF_PHOTO_TIME = '2021-08-14T09:45:29+08:00';
const WEATHER = {
  clear: { turbidity: 3.0, rayleigh: 2.2, mie: 0.004, fog: 1 / 60000, mist: 0.0, cloud: 0.25 },
  haze: { turbidity: 5.5, rayleigh: 2.0, mie: 0.006, fog: 1 / 26000, mist: 0.55, cloud: 0.45 },
  sea: { turbidity: 4.0, rayleigh: 2.1, mie: 0.005, fog: 1 / 32000, mist: 1.0, cloud: 0.35 },
};

// ---------- Preetham：在 CPU 算同一套係數，供 shader 與光照使用 ----------
const totalRayleigh = new THREE.Vector3(5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5);
const MieConst = new THREE.Vector3(1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14);
function atmosphere(sunDir, w) {
  const cosZ = THREE.MathUtils.clamp(sunDir.y, -1, 1);
  const sunE = 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(cosZ)) / 1.5)));
  const sunfade = 1 - THREE.MathUtils.clamp(1 - Math.exp(sunDir.y / 450000), 0, 1);
  const betaR = totalRayleigh.clone().multiplyScalar(w.rayleigh - (1 - sunfade));
  const c = 0.2 * w.turbidity * 10e-18;
  const betaM = MieConst.clone().multiplyScalar(0.434 * c * w.mie);
  // 太陽直射光：沿太陽方向的消光
  const z = Math.acos(Math.max(0, sunDir.y));
  const inv = 1 / (Math.cos(z) + 0.15 * Math.pow(93.885 - (z * 180 / Math.PI), -1.253));
  const ext = (i) => Math.exp(-(betaR.getComponent(i) * 8400 * inv + betaM.getComponent(i) * 1250 * inv));
  const vis = THREE.MathUtils.smoothstep(sunDir.y, -0.015, 0.06);
  const sunColor = new THREE.Vector3(ext(0), ext(1), ext(2)).multiplyScalar(3.1 * vis);
  // 天空散射光：低太陽時偏藍且變暗
  const alt = Math.max(sunDir.y, -0.2);
  const dayK = THREE.MathUtils.smoothstep(alt, -0.12, 0.35);
  const ambient = new THREE.Vector3(0.30, 0.40, 0.58).multiplyScalar(0.06 + 0.94 * dayK)
    .add(new THREE.Vector3(0.10, 0.06, 0.03).multiplyScalar(THREE.MathUtils.smoothstep(alt, -0.05, 0.05) * (1 - dayK)))
    // 夜空微光：太陽沒入地平線後保留一點偏藍的天光，山形才看得出來
    .add(new THREE.Vector3(0.022, 0.030, 0.055).multiplyScalar(1 - THREE.MathUtils.smoothstep(sunDir.y, -0.2, -0.02)));
  return { sunE, sunfade, betaR, betaM, sunColor, ambient };
}

// ---------- 載入 ----------
async function loadHeight(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(response.status);
  const blob = await response.blob();
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const cv = document.createElement('canvas');
  cv.width = bmp.width; cv.height = bmp.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const px = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  bmp.close();
  const h = new Float32Array(cv.width * cv.height);
  for (let i = 0; i < h.length; i++) h[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 10;
  return { w: cv.width, h: cv.height, data: h };
}

function makeGrid(meta, hm) {
  const x0 = toX(meta.w), x1 = toX(meta.e), z0 = toZ(meta.n), z1 = toZ(meta.s);
  return {
    ...hm, x0, x1, z0, z1,
    at(x, z) {
      const u = (x - x0) / (x1 - x0) * (hm.w - 1);
      const v = (z - z0) / (z1 - z0) * (hm.h - 1);
      if (u < 0 || v < 0 || u > hm.w - 1 || v > hm.h - 1) return null;
      const c = Math.min(Math.floor(u), hm.w - 2), r = Math.min(Math.floor(v), hm.h - 2);
      const fu = u - c, fv = v - r, d = hm.data, W = hm.w;
      return (d[r * W + c] * (1 - fu) + d[r * W + c + 1] * fu) * (1 - fv)
        + (d[(r + 1) * W + c] * (1 - fu) + d[(r + 1) * W + c + 1] * fu) * fv;
    },
  };
}

function normalTexture(g) {
  const { w, h, data } = g;
  const dx = (g.x1 - g.x0) / (w - 1), dz = (g.z1 - g.z0) / (h - 1);
  const out = new Uint8Array(w * h * 4);
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const hl = data[r * w + Math.max(c - 1, 0)], hr = data[r * w + Math.min(c + 1, w - 1)];
      const hu = data[Math.max(r - 1, 0) * w + c], hd = data[Math.min(r + 1, h - 1) * w + c];
      let nx = -(hr - hl) / (2 * dx), ny = 1, nz = -(hd - hu) / (2 * dz);
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (r * w + c) * 4;
      out[i] = (nx * 0.5 + 0.5) * 255; out[i + 1] = (ny * 0.5 + 0.5) * 255; out[i + 2] = (nz * 0.5 + 0.5) * 255; out[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// 到陸地（高於 2 m）的距離場，兩趟倒角距離轉換；海面據此染出近岸淺灘。
function coastDistance(g, range = 6000, landThreshold = 2) {
  const { w, h, data } = g;
  const dx = (g.x1 - g.x0) / (w - 1), dz = Math.abs(g.z1 - g.z0) / (h - 1), dd = Math.hypot(dx, dz);
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = data[i] > landThreshold ? 0 : range;
  const relax = (i, j, c) => { if (j >= 0 && d[j] + c < d[i]) d[i] = d[j] + c; };
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = r * w + c;
    if (c) relax(i, i - 1, dx);
    if (r) { relax(i, i - w, dz); if (c) relax(i, i - w - 1, dd); if (c < w - 1) relax(i, i - w + 1, dd); }
  }
  for (let r = h - 1; r >= 0; r--) for (let c = w - 1; c >= 0; c--) {
    const i = r * w + c;
    if (c < w - 1) relax(i, i + 1, dx);
    if (r < h - 1) { relax(i, i + w, dz); if (c < w - 1) relax(i, i + w + 1, dd); if (c) relax(i, i + w - 1, dd); }
  }
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(Math.min(d[i], range) / range * 255);
  const t = new THREE.DataTexture(out, w, h, THREE.RedFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function cliffCoast(sampleHeight) {
  const x0 = toX(121.627), x1 = toX(121.743), z0 = toZ(24.28), z1 = toZ(24.132);
  const w = 384, h = 384, range = 720;
  const data = new Float32Array(w * h);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    data[r * w + c] = sampleHeight(x0 + (x1 - x0) * c / (w - 1), z0 + (z1 - z0) * r / (h - 1)) ?? 0;
  }
  return { texture: coastDistance({ w, h, x0, x1, z0, z1, data }, range, 1), bounds: new THREE.Vector4(x0, x1, z0, z1), range };
}

function heightTexture(g) {
  const half = new Uint16Array(g.data.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(g.data[i]);
  const t = new THREE.DataTexture(half, g.w, g.h, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// 由格網的一塊（c0..c1, r0..r1）建網格；flatEdge 時外框壓到海平面，避免看到切面
function gridGeometry(g, c0, c1, r0, r1, step, flatEdge) {
  const cols = []; for (let c = c0; c < c1; c += step) cols.push(c); cols.push(c1);
  const rows = []; for (let r = r0; r < r1; r += step) rows.push(r); rows.push(r1);
  const nx = cols.length, nz = rows.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  let k = 0;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const c = cols[i], r = rows[j];
      const edge = flatEdge && (c === 0 || r === 0 || c === g.w - 1 || r === g.h - 1);
      pos[k * 3] = g.x0 + (g.x1 - g.x0) * c / (g.w - 1);
      pos[k * 3 + 1] = edge ? -30 : g.data[r * g.w + c];
      pos[k * 3 + 2] = g.z0 + (g.z1 - g.z0) * r / (g.h - 1);
      uv[k * 2] = (c - c0) / (c1 - c0);
      uv[k * 2 + 1] = 1 - (r - r0) / (r1 - r0);
      k++;
    }
  }
  const Index = nx * nz < 65535 ? Uint16Array : Uint32Array;
  const idx = new Index((nx - 1) * (nz - 1) * 6);
  let q = 0;
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b;
      idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

function fullscreenPass(renderer, material, w, h) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
  rt.texture.minFilter = THREE.LinearFilter; rt.texture.magFilter = THREE.LinearFilter;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const cam = new THREE.Camera();
  return {
    rt, run() {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    },
  };
}

// ---------- 航線 ----------
function buildPath(heightAt, route = ROUTE, world = false) {
  const pts = route.map(([lon, lat, river]) => {
    let x = toX(lon), z = toZ(lat);
    if (river) { // 在 450 m 內找最低點
      let best = heightAt(x, z), bx = x, bz = z;
      for (let dz = -450; dz <= 450; dz += 30) for (let dx = -450; dx <= 450; dx += 30) {
        if (dx * dx + dz * dz > 450 * 450) continue;
        const h = heightAt(x + dx, z + dz);
        if (h < best) { best = h; bx = x + dx; bz = z + dz; }
      }
      x = bx; z = bz;
    }
    return new THREE.Vector3(x, 0, z);
  });
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const N = 3000;
  const P = curve.getSpacedPoints(N).slice(0, N);
  const req = P.map((p) => {
    const g = heightAt(p.x, p.z);
    let m = g;
    for (let a = 0; a < 8; a++) for (const r of (world ? [500, 1200] : [70, 150])) {
      m = Math.max(m, heightAt(p.x + Math.cos(a * 0.785) * r, p.z + Math.sin(a * 0.785) * r));
    }
    return world ? Math.max(g + 1500, m + 1200, 1500) : Math.max(g + 330, m + 160, 160);
  });
  const W = 30;
  const runMax = req.map((_, i) => { let m = 0; for (let k = -W; k <= W; k++) m = Math.max(m, req[(i + k + N) % N]); return m; });
  const alt = runMax.map((_, i) => { let s = 0; for (let k = -W; k <= W; k++) s += runMax[(i + k + N) % N]; return s / (2 * W + 1); });
  P.forEach((p, i) => { p.y = alt[i]; });
  const len = curve.getLength();
  return { P, N, len };
}

// ---------- 主程式 ----------
export async function start() {
  const q = new URLSearchParams(location.search);
  const bar = document.querySelector('.bar');
  const measureBar = () => document.documentElement.style.setProperty('--flight-bar-height', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  new ResizeObserver(measureBar).observe(bar);
  measureBar();
  const routeKey = q.get('route') || 'taiwan';
  const cliff = routeKey === 'cliff';
  const world = Object.hasOwn(WORLD_ROUTES, routeKey);
  const pilot = world || cliff || routeKey === 'stream';
  $('route').value = pilot || routeKey === 'demo' ? routeKey : 'demo';
  $('route').addEventListener('change', e => {
    const next = new URL(location.href);
    next.search = new URLSearchParams({ route: e.target.value }).toString();
    if ($('flight-mode')?.getAttribute('aria-pressed') === 'true') next.searchParams.set('flight', 'manual');
    if ($('flight-traffic')?.getAttribute('aria-pressed') === 'true') next.searchParams.set('traffic', '1');
    location.assign(next.href);
  });
  if (cliff) {
    document.title = '飛越真實台灣・清水斷崖 | Meng-Chieh';
    document.querySelector('.title p').textContent = '清水斷崖・自由飛行';
    $('scene').setAttribute('aria-label', '清水斷崖 3D 飛行畫面，可拖曳環顧');
  } else if (world) {
    document.title = `飛越真實台灣・${WORLD_ROUTES[routeKey].name} | Meng-Chieh`;
    document.querySelector('.title p').textContent = WORLD_ROUTES[routeKey].name + '　衛星實景巡航';
    $('scene').setAttribute('aria-label', WORLD_ROUTES[routeKey].name + ' 3D 飛行畫面，可拖曳環顧');
    $('source-credit').innerHTML = '影像：Contains modified Copernicus Sentinel data 2023–2026；Sentinel-2 COGs / Element 84 / AWS。<br>地形：Copernicus GLO-30 DSM；produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.<br>影像拍攝年份依區域不同，並非即時畫面。全臺巡航的近景精細度低於太魯閣示範；雲霧為情境模擬。<br><a href="data/taiwan/island-v1/sources.json">逐景日期、來源與授權</a>。地形與影像從本站載入；開啟國道圖層才讀取路況資料。';
  }
  document.body.classList.toggle('stream-pilot', pilot);
  const status = $('status');
  const canvas = $('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: LOG_DEPTH && !(MOBILE && world) });
    if (!renderer.capabilities.isWebGL2) throw new Error('需要 WebGL2');
  } catch (e) {
    status.textContent = '這台裝置的瀏覽器不支援 WebGL2，無法顯示 3D 地形。';
    status.classList.add('error');
    return;
  }
  // 手機的全臺航線不用對數深度（會關掉 early-z，行動 GPU 吃不消）：改用隨離地高度放大的近裁面，
  // 加上海面 polygonOffset 讓地形在深度相近時永遠贏過海面。
  const useLog = renderer.capabilities.logarithmicDepthBuffer;
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const EXPOSURE = 0.55;
  renderer.toneMappingExposure = EXPOSURE;

  let done = 0;
  let total = pilot ? 6 : 8;
  const tick = (p) => p.then((v) => { done++; status.textContent = `載入真實地形與影像… ${Math.round(done / total * 100)}%`; return v; });
  const texLoader = new THREE.TextureLoader();
  const loadTex = (u, root = DATA) => texLoader.loadAsync(root + u).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  });
  const index = pilot ? await tick(readPilot(world ? 'data/taiwan/island-v1/' : undefined)) : null;
  const meta = await tick(fetch((world ? index.root : DATA) + 'meta.json').then((r) => {
    if (!r.ok) throw new Error('找不到地形範圍資料');
    return r.json();
  }));
  const maxTexture = renderer.capabilities.maxTextureSize;
  const corridor = !pilot && maxTexture >= 2496 ? meta.gorge?.corridor : null;
  const core = !pilot && !MOBILE && maxTexture >= 2304 ? meta.gorge?.core : null;
  const corridorFile = (MOBILE || maxTexture < 3712) ? corridor?.mobileFile : corridor?.file;
  const loadDetail = (file) => {
    if (!file) return null;
    total++;
    return tick(loadTex(file).catch(() => null));
  };
  const [hIn, hOut, t00, t01, t10, t11, tOut, tCorridor, tCore] = pilot ? await Promise.all([
    tick(loadHeight(index.root + index.parentHeight)), tick(loadHeight(world ? index.root + index.parentHeight : DATA + 'height-outer.png')),
    tick(loadTex(index.parentMap, index.root)), null, null, null,
    tick(loadTex(index.outerMap, index.root)), null, null,
  ]) : await Promise.all([
    tick(loadHeight(DATA + 'height-inner.png')), tick(loadHeight(DATA + 'height-outer.png')),
    tick(loadTex('ortho-inner-00.jpg')), tick(loadTex('ortho-inner-01.jpg')),
    tick(loadTex('ortho-inner-10.jpg')), tick(loadTex('ortho-inner-11.jpg')), tick(loadTex('ortho-outer.jpg')),
    loadDetail(corridorFile), loadDetail(core?.file),
  ]);
  const inner = makeGrid(meta.inner, hIn);
  const outer = makeGrid(meta.outer, hOut);
  const sampleHeight = (x, z) => inner.at(x, z) ?? outer.at(x, z);
  const heightAt = (x, z) => sampleHeight(x, z) ?? 0;

  const scene = new THREE.Scene();
  const defaultFov = MOBILE ? 62 : 55;
  const camera = new THREE.PerspectiveCamera(defaultFov, innerWidth / innerHeight, 8, world ? 400000 : 160000);

  const shared = {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uBetaR: { value: new THREE.Vector3() }, uBetaM: { value: new THREE.Vector3() },
    uSunE: { value: 0 }, uSunfade: { value: 1 },
    uSunColor: { value: new THREE.Vector3() }, uAmbient: { value: new THREE.Vector3() },
    uTime: { value: 0 }, uFogDensity: { value: 1 / 30000 }, uMist: { value: 0.5 }, uCloud: { value: 0.4 },
    uMistSteps: { value: MOBILE ? 6 : 10 },
    uOceanOct: { value: MOBILE ? 4 : 7 }, uLite: { value: MOBILE ? 1 : 0 },
    uCinematic: { value: 0 },
    uCliffPreview: { value: 0 },
    uCliffPhotoLight: { value: 0 },
    uNight: { value: 0 },
  };

  // 天空
  const sky = new THREE.Mesh(new THREE.SphereGeometry(140000, 48, 24), new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: S.skyVert, fragmentShader: S.skyFrag, side: THREE.BackSide, depthWrite: false,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // 星空：真實星表依當下時間換算到天球，太陽低於地平線約 6° 後才看得到
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_CATALOG.length * 3);
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(STAR_CATALOG.flatMap(st => starColor(st[4]))), 3));
  starGeo.setAttribute('aMag', new THREE.BufferAttribute(new Float32Array(STAR_CATALOG.map(st => st[3])), 1));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(STAR_CATALOG.map((st, i) => (i * 0.618034) % 1)), 1));
  const starFade = shared.uNight;
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({
    uniforms: { ...shared, uStarFade: shared.uNight, uPixel: { value: renderer.getPixelRatio() } },
    vertexShader: S.starVert, fragmentShader: S.starFrag,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -0.5;
  scene.add(stars);
  function placeStars(date) {
    STAR_CATALOG.forEach(([, ra, dec], i) => {
      const p = precessJ2000(ra, dec, date);
      const [e, n, u] = equatorialToHorizontal(p.raDeg, p.decDeg, date, LAT0, LON0).direction;
      starPos[i * 3] = e; starPos[i * 3 + 1] = u; starPos[i * 3 + 2] = -n;
    });
    starGeo.attributes.position.needsUpdate = true;
  }

  // 一次性：內圈的陰影與環境遮蔽
  const hTex = heightTexture(inner);
  const size = new THREE.Vector2(inner.x1 - inner.x0, inner.z1 - inner.z0);
  const lightingScale = MOBILE ? Math.min(1, 768 / inner.w) : 1;
  const lightW = Math.round(inner.w * lightingScale);
  const lightH = Math.round(inner.h * lightingScale);
  const shadowPass = fullscreenPass(renderer, new THREE.ShaderMaterial({
    uniforms: { uHeight: { value: hTex }, uSunDir: shared.uSunDir, uSize: { value: size } },
    vertexShader: S.quadVert, fragmentShader: S.shadowFrag,
  }), lightW, lightH);
  const aoPass = fullscreenPass(renderer, new THREE.ShaderMaterial({
    uniforms: { uHeight: { value: hTex }, uSize: { value: size } },
    vertexShader: S.quadVert, fragmentShader: S.aoFrag,
  }), lightW, lightH);
  aoPass.run();

  const lightNorm = { value: 1 };
  const detailBounds = (box) => box
    ? new THREE.Vector4(toX(box.w), toX(box.e), toZ(box.n), toZ(box.s))
    : new THREE.Vector4();
  const terrainMat = (map, g, isOuter, nTex) => new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uMap: { value: map }, uNormal: { value: nTex },
      uCorridor: { value: tCorridor || map }, uCore: { value: tCore || map },
      uCorridorBounds: { value: detailBounds(corridor) }, uCoreBounds: { value: detailBounds(core) },
      uCorridorFeather: { value: !isOuter && tCorridor ? corridor.feather : 0 },
      uCoreFeather: { value: !isOuter && tCore ? core.feather : 0 },
      uShadow: { value: shadowPass.rt.texture }, uAO: { value: aoPass.rt.texture },
      uBounds: { value: new THREE.Vector4(g.x0, g.x1, g.z0, g.z1) },
      uHole: { value: new THREE.Vector4(inner.x0 + 30, inner.x1 - 30, inner.z0 + 30, inner.z1 - 30) },
      uLightNorm: lightNorm, uIsOuter: { value: isOuter ? 1 : 0 },
    },
    vertexShader: S.terrainVert, fragmentShader: S.terrainFrag,
  });
  const nIn = normalTexture(inner), nOut = normalTexture(outer);
  let updateTiles;
  if (pilot) {
    updateTiles = streamTerrain({
      index, inner, scene, material: terrainMat(t00, inner, false, nIn), gridGeometry, normalTexture, loadHeight, mobile: MOBILE,
    });
  } else {
    // 手機約每 60 公尺一點，避免 20 公尺 DTM 讓行動網格倍增。
    const step = MOBILE ? Math.max(2, Math.round(60 * (inner.w - 1) / size.x)) : 1;
    const hc = Math.floor((inner.w - 1) / 2), hr = Math.floor((inner.h - 1) / 2);
    const tiles = [[t00, 0, hc, 0, hr], [t01, hc, inner.w - 1, 0, hr], [t10, 0, hc, hr, inner.h - 1], [t11, hc, inner.w - 1, hr, inner.h - 1]];
    for (const [tex, c0, c1, r0, r1] of tiles) {
      scene.add(new THREE.Mesh(gridGeometry(inner, c0, c1, r0, r1, step, false), terrainMat(tex, inner, false, nIn)));
    }
  }
  scene.add(new THREE.Mesh(gridGeometry(outer, 0, outer.w - 1, 0, outer.h - 1, 2, true), terrainMat(tOut, outer, true, nOut)));

  // 海
  const seaSize = world ? 1200000 : 320000;
  const shore = cliff ? cliffCoast(sampleHeight) : null;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(seaSize, seaSize).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: {
      ...shared, uCoast: { value: coastDistance(outer) }, uCoastBounds: { value: new THREE.Vector4(outer.x0, outer.x1, outer.z0, outer.z1) },
      uShore: { value: shore?.texture ?? null }, uShoreBounds: { value: shore?.bounds ?? new THREE.Vector4() },
      uShoreRange: { value: shore?.range ?? 0 },
    },
    vertexShader: S.terrainVert, fragmentShader: S.waterFrag,
  }));
  water.position.y = 1.0;
  if (!useLog) { water.material.polygonOffset = true; water.material.polygonOffsetFactor = 2; water.material.polygonOffsetUnits = 8; }
  scene.add(water);

  // ---------- 時間與天氣 ----------
  const state = { timeKey: cliff ? 'morning' : 'auto', weather: cliff ? 'clear' : 'haze', speed: 1 };
  if (cliff) {
    for (const chip of document.querySelectorAll('[data-time], [data-weather]')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.time === state.timeKey || chip.dataset.weather === state.weather));
    }
  }
  const twDate = (hh, mm) => {
    const now = new Date();
    const tw = new Date(now.getTime() + 8 * 3600e3);
    return new Date(Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth(), tw.getUTCDate(), hh - 8, mm));
  };
  const fmt = (d) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(11, 16);
  function resolveTime() {
    if (cliff && state.timeKey === 'morning') return new Date(CLIFF_PHOTO_TIME);
    if (state.timeKey === 'now') return new Date();
    // 自動＝台灣當下時間；晚上就是真的夜空與星星
    if (state.timeKey === 'auto') return new Date();
    return twDate(...TIMES[state.timeKey]);
  }
  function applySky() {
    const date = resolveTime();
    const sp = sunPosition(date, LAT0, LON0);
    const alt = sp.altitudeDeg * Math.PI / 180, az = sp.azimuthDeg * Math.PI / 180;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    const photoLight = cliff && state.timeKey === 'morning' && state.weather === 'clear';
    const w = photoLight ? { turbidity: 3.2, rayleigh: 2.1, mie: 0.003, fog: 1 / 38000, mist: 0, cloud: 0.45 } : WEATHER[state.weather];
    shared.uCliffPhotoLight.value = Number(photoLight);
    const a = atmosphere(dir, w);
    shared.uSunDir.value.copy(dir);
    shared.uBetaR.value.copy(a.betaR); shared.uBetaM.value.copy(a.betaM);
    shared.uSunE.value = a.sunE; shared.uSunfade.value = a.sunfade;
    shared.uSunColor.value.copy(a.sunColor); shared.uAmbient.value.copy(a.ambient);
    shared.uFogDensity.value = w.fog; shared.uMist.value = w.mist; shared.uCloud.value = w.cloud;
    starFade.value = 1 - THREE.MathUtils.smoothstep(dir.y, -0.21, -0.1);
    if (starFade.value > 0) placeStars(date);
    // 光照正規化：以太陽高度 55° 的晴天中午為基準，讓正射影像在白天接近原色
    const ref = atmosphere(new THREE.Vector3(0, Math.sin(0.96), -Math.cos(0.96)), WEATHER.clear);
    lightNorm.value = 1.3 / EXPOSURE / (ref.sunColor.y * Math.sin(0.96) + ref.ambient.y);
    shadowPass.run();
    $('clock').textContent = `${fmt(date)}　太陽仰角 ${sp.altitudeDeg.toFixed(0)}°`;
  }
  applySky();

  // ---------- 飛行 ----------
  const path = buildPath(heightAt, world ? WORLD_ROUTES[routeKey].points : pilot ? PILOT_ROUTE : ROUTE, world);
  const speed = world ? 550 : pilot ? 125 : 62;
  const look = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, dragging: false, lastInput: -1e9 };
  const controls = $('flight-controls');
  const modeButton = $('flight-mode');
  const clip = $('cliff-film');
  const headingField = $('flight-heading');
  const speedField = $('flight-speed');
  const manualConfig = flightConfig(outer, world);
  const pressedKeys = new Set(), pressedPointers = new Map(), pressedActions = new Set();
  let freeFlight = null;
  let s = 0.02; // 航線進度（0..1）
  let roll = 0, paused = false, last = performance.now();
  const posAt = (u) => {
    const f = ((u % 1) + 1) % 1 * path.N;
    const i = Math.floor(f), t = f - i;
    return path.P[i].clone().lerp(path.P[(i + 1) % path.N], t);
  };
  const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
  const manualAhead = new THREE.Vector3(), viewDirection = new THREE.Vector3();
  let lastHeading = null;

  function releaseControls() {
    pressedKeys.clear();
    pressedPointers.clear();
    for (const button of controls?.querySelectorAll('[data-flight]') ?? []) button.classList.remove('holding');
  }

  function setManual(on, launch = false) {
    if (on) {
      const start = lastHeading === null ? posAt(s) : camera.position;
      const ahead = posAt(s + (world ? 3000 : 420) / path.len);
      if (lastHeading !== null) camera.getWorldDirection(viewDirection);
      let heading = lastHeading === null
        ? Math.atan2(ahead.x - start.x, start.z - ahead.z)
        : Math.atan2(viewDirection.x, -viewDirection.z);
      let position = start;
      if (launch && cliff) {
        position = { x: toX(CLIFF_START.lon), y: CLIFF_START.altitude, z: toZ(CLIFF_START.lat) };
        heading = THREE.MathUtils.degToRad(CLIFF_START.heading);
      } else if (launch && q.has('lon') && q.has('lat')) {
        const x = toX(Number(q.get('lon'))), z = toZ(Number(q.get('lat')));
        if (x >= manualConfig.x0 && x <= manualConfig.x1 && z >= manualConfig.z0 && z <= manualConfig.z1) {
          position = { x, z, y: Math.max(850, heightAt(x, z) + (world ? 850 : 260)) };
          const seededHeading = Number(q.get('heading'));
          if (q.has('heading') && Number.isFinite(seededHeading)) heading = (seededHeading % 360) * Math.PI / 180;
        }
      }
      freeFlight = beginFlight(position, heading, manualConfig, heightAt);
      Object.assign(look, { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, dragging: false });
    } else {
      if (cliff && freeFlight) {
        // 回巡航時沿同一段海岸接回航線，避免跳到太魯閣另一端。
        let nearest = Infinity;
        path.P.forEach((point, index) => {
          const distance = (point.x - freeFlight.x) ** 2 + (point.z - freeFlight.z) ** 2;
          if (distance < nearest) { nearest = distance; s = index / path.N; }
        });
      }
      freeFlight = null;
      lastHeading = null;
      roll = 0;
    }
    releaseControls();
    if (modeButton) {
      modeButton.setAttribute('aria-pressed', String(on));
      modeButton.textContent = on ? '返回自動巡航' : '自由飛行';
    }
    if (controls) controls.hidden = !on;
    if (headingField) headingField.hidden = !on;
    if (speedField) speedField.hidden = !on;
    $('fast').disabled = on;
    camera.fov = on && cliff && !MOBILE ? CLIFF_START.fov : defaultFov;
    camera.updateProjectionMatrix();
    document.body.classList.toggle('manual-flight', on);
    shared.uCinematic.value = Number(on);
    shared.uCliffPreview.value = Number(cliff && on);
  }

  function frame(now) {
    if (clip.open || ((pilot || freeFlight) && document.hidden)) {
      last = now;
      requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!paused) {
      if (!freeFlight) s += dt * speed * state.speed / path.len;
      shared.uTime.value += dt;
    }

    if (!look.dragging && now - look.lastInput > 2500) { look.tYaw *= 0.97; look.tPitch *= 0.97; }
    look.yaw += (look.tYaw - look.yaw) * Math.min(dt * 6, 1);
    look.pitch += (look.tPitch - look.pitch) * Math.min(dt * 6, 1);

    let prefetch;
    if (freeFlight) {
      if (!paused) {
        pressedActions.clear();
        for (const key of pressedKeys) pressedActions.add(FLIGHT_KEYS[key]);
        for (const button of pressedPointers.values()) pressedActions.add(button.dataset.flight);
        stepFlight(freeFlight, pressedActions, dt, manualConfig, heightAt);
      }
      const p = freeFlight;
      camera.position.set(p.x, p.y, p.z);
      const pitch = cliff ? THREE.MathUtils.degToRad(CLIFF_START.pitch) : -0.15;
      const viewLeft = cliff ? THREE.MathUtils.degToRad(CLIFF_START.viewLeft) : 0;
      tmpE.set(p.pitch + pitch + look.pitch, -p.heading + viewLeft + look.yaw, p.bank);
      const distance = p.speed * 3;
      prefetch = manualAhead.set(p.x + Math.sin(p.heading) * distance, p.y, p.z - Math.cos(p.heading) * distance);
    } else {
      const p = posAt(s);
      const ahead = posAt(s + (world ? 3000 : 420) / path.len);
      const far = posAt(s + (world ? 6000 : 900) / path.len);
      const dir = ahead.clone().sub(p);
      const heading = Math.atan2(dir.x, -dir.z);
      const pitch = Math.atan2(far.y - p.y, Math.hypot(far.x - p.x, far.z - p.z)) * 0.6 - 0.09;
      if (lastHeading !== null) {
        let dh = heading - lastHeading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        const targetRoll = THREE.MathUtils.clamp(-dh / Math.max(dt, 1e-3) * 0.9, -0.3, 0.3);
        roll += (targetRoll - roll) * Math.min(dt * 1.5, 1);
      }
      lastHeading = heading;

      // 輕微晃動，像真實空拍機
      const wob = shared.uTime.value;
      const progress = s % 1;
      const coast = pilot && !world ? THREE.MathUtils.smoothstep(progress, 0.30, 0.40)
        * (1 - THREE.MathUtils.smoothstep(progress, 0.46, 0.52)) : 0;
      // 沿海段拉高並望向東北方遠處的岬角，避免轉彎時正對山壁。
      camera.position.set(p.x, p.y + coast * 300 + Math.sin(wob * 0.7) * 4, p.z);
      const viewPitch = THREE.MathUtils.lerp(pitch - (pilot ? 0.15 : 0), -0.17, coast);
      const viewHeading = THREE.MathUtils.lerp(heading, 0.48, coast);
      tmpE.set(viewPitch + look.pitch + Math.sin(wob * 0.53) * 0.004,
        -viewHeading + look.yaw, roll + Math.sin(wob * 0.41) * 0.004);
      if (updateTiles) prefetch = posAt(s + 3 * speed * state.speed / path.len);
    }
    camera.quaternion.setFromEuler(tmpE);
    if (!useLog && world) {
      // 取正下方與周圍 120／400 m 兩圈的最高地形，貼著岩壁飛時 near 不會切進山壁；上限 150 m 小於取樣半徑。
      let ground = heightAt(camera.position.x, camera.position.z);
      for (const r of [120, 400]) for (let k = 0; k < 8; k++) ground = Math.max(ground, heightAt(camera.position.x + r * Math.cos(k * Math.PI / 4), camera.position.z + r * Math.sin(k * Math.PI / 4)));
      const near = THREE.MathUtils.clamp(0.08 * (camera.position.y - ground), 8, 150);
      if (Math.abs(near - camera.near) > camera.near * 0.1) { camera.near = near; camera.updateProjectionMatrix(); }
    }
    sky.position.copy(camera.position);
    if (updateTiles) updateTiles(camera, prefetch, now, dt);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // HUD
  setInterval(() => {
    const p = camera.position;
    let best = null, bd = world ? 30000 : 4500;
    for (const pl of PLACES) { const d = Math.hypot(pl.x - p.x, pl.z - p.z); if (d < bd) { bd = d; best = pl; } }
    $('place').textContent = best ? best.name : world ? WORLD_ROUTES[routeKey].name : (p.x > toX(121.66) ? '太平洋' : '中央山脈北段');
    $('alt').textContent = `海拔 ${Math.round(p.y).toLocaleString('zh-TW')} m`;
    if (freeFlight) {
      const heading = Math.round(freeFlight.heading * 180 / Math.PI);
      if (headingField) headingField.textContent = `航向 ${String((heading + 360) % 360).padStart(3, '0')}°`;
      if (speedField) speedField.textContent = freeFlight.blocked ? '已到圖資邊界，請轉向' : `${Math.round(freeFlight.speed * 3.6)} km/h`;
    }
  }, 300);

  // 操作：拖曳看四周，放開後慢慢回到航向
  canvas.addEventListener('pointerdown', (e) => { look.dragging = true; look.px = e.clientX; look.py = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!look.dragging) return;
    look.tYaw += (e.clientX - look.px) * 0.004; look.tPitch = THREE.MathUtils.clamp(look.tPitch + (e.clientY - look.py) * 0.003, -0.9, 0.6);
    look.px = e.clientX; look.py = e.clientY; look.lastInput = performance.now();
  });
  const up = () => { look.dragging = false; look.lastInput = performance.now(); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  const bindChips = (group, key, fn) => {
    for (const b of document.querySelectorAll(`[data-${group}]`)) {
      b.addEventListener('click', () => {
        state[key] = b.dataset[group];
        for (const o of document.querySelectorAll(`[data-${group}]`)) o.setAttribute('aria-pressed', String(o === b));
        fn();
      });
    }
  };
  bindChips('time', 'timeKey', applySky);
  bindChips('weather', 'weather', applySky);
  if (cliff) {
    const clipButton = $('cliff-film-open');
    const video = clip.querySelector('video');
    clipButton.hidden = false;
    clipButton.addEventListener('click', () => {
      releaseControls();
      if (!video.getAttribute('src')) video.src = video.dataset.src;
      clip.showModal();
      video.currentTime = 0;
      void video.play().catch(() => {});
    });
    clip.addEventListener('close', () => video.pause());
  }
  $('pause').addEventListener('click', () => { paused = !paused; $('pause').textContent = paused ? '繼續飛行' : '暫停'; });
  $('fast').addEventListener('click', () => { state.speed = state.speed === 1 ? 4 : 1; $('fast').setAttribute('aria-pressed', String(state.speed > 1)); });
  modeButton?.addEventListener('click', () => setManual(!freeFlight));
  for (const button of controls?.querySelectorAll('button[data-flight]') ?? []) {
    button.addEventListener('pointerdown', (e) => {
      if (!freeFlight || e.button !== 0) return;
      pressedPointers.set(e.pointerId, button);
      button.setPointerCapture(e.pointerId);
      button.classList.add('holding');
    });
    const release = (e) => {
      pressedPointers.delete(e.pointerId);
      if (![...pressedPointers.values()].includes(button)) button.classList.remove('holding');
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, release);
    button.addEventListener('click', (e) => {
      if (e.detail === 0 && freeFlight && !paused) {
        stepFlight(freeFlight, new Set([button.dataset.flight]), 0.12, manualConfig, heightAt);
      }
    });
  }
  addEventListener('blur', releaseControls);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseControls(); });
  document.addEventListener('keydown', (e) => {
    if (clip.open || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target instanceof Element ? e.target : null;
    const editing = target?.isContentEditable || target?.closest('input,select,textarea');
    if (freeFlight && Object.hasOwn(FLIGHT_KEYS, e.code) && !editing) {
      e.preventDefault();
      pressedKeys.add(e.code);
      return;
    }
    if (e.code !== 'Space' || e.repeat || editing || target?.closest('button,a,summary')) return;
    e.preventDefault();
    $('pause').click();
  });
  document.addEventListener('keyup', (e) => pressedKeys.delete(e.code));

  const trafficButton = $('flight-traffic'), trafficStatus = $('flight-traffic-status');
  if (trafficButton) {
    let enabled = false, pending;
    const statusText = {
      loading: '載入國道路況…',
      live: '即時國道路況',
      snapshot: '國道路況快照',
      network: '國道路網・暫無車速資料',
      unavailable: '此區域暫無國道路況',
    };
    const reportTraffic = ({ kind, time }) => {
      if (!trafficStatus || !enabled) return;
      const date = new Date(time ?? '');
      const timestamp = kind === 'snapshot' ? new Date(date.getTime() + 8 * 3600e3) : date;
      const updated = Number.isFinite(timestamp.getTime()) && (kind === 'live' || kind === 'snapshot')
        ? ` · ${kind === 'snapshot' ? timestamp.toISOString().slice(0, 16).replace('T', ' ') : fmt(timestamp)}` : '';
      trafficStatus.textContent = (statusText[kind] ?? statusText.unavailable) + updated;
    };
    const toggleTraffic = async () => {
      enabled = !enabled;
      trafficButton.setAttribute('aria-pressed', String(enabled));
      if (trafficStatus) trafficStatus.hidden = !enabled;
      if (enabled) {
        reportTraffic({ kind: 'loading' });
        pending ??= import('./freeway-layer.js?v=20261215a').then(({ createFreewayLayer }) => createFreewayLayer({
          scene, project: (lon, lat) => [toX(lon), toZ(lat)], heightAt: sampleHeight, onStatus: reportTraffic,
        }));
      }
      try { (await pending)?.setVisible(enabled); }
      catch {
        pending = undefined;
        reportTraffic({ kind: 'unavailable' });
      }
    };
    trafficButton.addEventListener('click', toggleTraffic);
    if (q.get('traffic') === '1') toggleTraffic();
  }

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  // 供截圖驗證用：?t=0.3 指定航線位置並暫停
  const startAt = parseFloat(q.get('t'));
  if (Number.isFinite(startAt)) {
    s = startAt;
    $('pause').click();
  }
  for (const [parameter, group] of [['w', 'weather'], ['time', 'time']]) {
    if (!q.has(parameter)) continue;
    [...document.querySelectorAll(`[data-${group}]`)].find(button => button.dataset[group] === q.get(parameter))?.click();
  }
  if (cliff || q.get('flight') === 'manual') setManual(true, true);
  status.textContent = '';
  document.body.classList.add('ready');
  requestAnimationFrame((t) => { last = t; frame(t); });
}
