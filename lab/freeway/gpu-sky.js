// WebGPU 物理天空 + 雨 + 霧（獨立 #sky-canvas，疊在 MapLibre 上方、車流 overlay 下方，pointer-events:none）。
//
// 分層：地圖在最底；本 canvas 只在「地平線以上」不透明地畫天空（pitch > 30° 才啟用，30°~36° 淡入），
// 地平線附近以 ~0.03 rad 的漸層把天空接到地圖遠端，所以 MapLibre 自己的 sky（若樣式有）會被蓋住，不會雙重疊加。
// 地平線位置由 pitch／fov／bearing 直接由「每個像素的視線方向」得出（視線 z>0 即地平線以上）。
// 霧為全螢幕的螢幕空間指數霧（依視線到地面的距離，visibility < 10 km 才出現）；雨為 compute 粒子（像素空間條紋）。
//
// 開發用 URL 參數（僅供測試強制狀態，正式使用不帶即可）：
//   ?weather=clear|haze|rain|fog   覆寫降雨／PM2.5／能見度／雲量
//   ?pitch=60                      載入後把地圖 pitch 設成指定值
//   ?sunalt=3&sunaz=250            覆寫太陽高度／方位（度）
//   ?time=2026-12-25T21:00+08:00   指定時刻（星空、月亮、太陽都依此時刻計算）
//   ?bearing=90                    載入後把地圖轉向（度，0=北）
// 星表：d3-celestial stars.6.json（BSD-3，Olaf Frohn；源自 Hipparcos）；月亮：SunCalc（BSD-2，Vladimir Agafonkin）
import { hazeFromPm25, raDecToAltAz, starColor, sunPosition } from './sky-core.js';

const MAX_RAIN = 6000;
const FORCED = {
  clear: { precip: 0, pm25: 5, visibility: 24000, cloudLow: 5, cloudMid: 20, cloudHigh: 30 },
  haze: { precip: 0, pm25: 70, visibility: 8000, cloudLow: 10, cloudMid: 10, cloudHigh: 10 },
  rain: { precip: 8, pm25: 15, visibility: 4000, cloudLow: 90, cloudMid: 80, cloudHigh: 60 },
  fog: { precip: 0, pm25: 20, visibility: 400, cloudLow: 60, cloudMid: 20, cloudHigh: 10 },
};

const WGSL = /* wgsl */ `
struct U {
  a: vec4f, // res.xy, tan(fov/2), skyFade
  b: vec4f, // pitch, bearing, haze, cloud
  c: vec4f, // sunDir.xyz, time
  d: vec4f, // fogDensity, rainCount, dt, wind
  e: vec4f, // fogColor.rgb, rainAlpha
  f: vec4f, // moonDir.xyz（ENU，z 向上）, 月面亮部比例
  g: vec4f, // starVis, 0, 0, 0
};
@group(0) @binding(0) var<uniform> u: U;

// ---------- 天空 / 霧 ----------
struct VOut { @builtin(position) pos: vec4f, @location(0) ndc: vec2f };
@vertex fn vsFull(@builtin(vertex_index) i: u32) -> VOut {
  var p = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  var o: VOut; o.pos = vec4f(p[i], 0, 1); o.ndc = p[i]; return o;
}

const RE: f32 = 6360000.0;
const RA: f32 = 6420000.0;
const HR: f32 = 8000.0;
const HM: f32 = 1200.0;
const BR = vec3f(5.8e-6, 13.5e-6, 33.1e-6);
const BM: f32 = 21e-6;
// 臭氧吸收（只吸收不散射）：讓天頂更藍、黃昏不偏綠。以 Rayleigh 密度近似其柱量（×2.5）
const BO = vec3f(0.650e-6, 1.881e-6, 0.085e-6) * 2.5;
const PI: f32 = 3.14159265;

// 射線與大氣球殼的離開距離（起點在球內）
fn atmoExit(o: vec3f, d: vec3f) -> f32 {
  let b = dot(o, d);
  let c = dot(o, o) - RA * RA;
  return -b + sqrt(max(b * b - c, 0.0));
}
fn hitsEarth(o: vec3f, d: vec3f) -> bool {
  let b = dot(o, d);
  let c = dot(o, o) - RE * RE;
  return (b * b - c > 0.0) && (-b > 0.0);
}

fn hash2(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), w.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), w.x), w.y);
}

fn atmosphere(rd: vec3f, sd: vec3f, haze: f32) -> vec3f {
  let ro = vec3f(0.0, 0.0, RE + 200.0);
  let mieK = BM * (1.0 + haze * 7.0);       // 霾提高 Mie 係數
  let hm = HM * (1.0 + haze * 1.6);         // 並把氣膠層墊高
  let g = 0.76 - haze * 0.12;
  let tmax = atmoExit(ro, rd);
  let ds = tmax / 16.0;
  var t = 0.0;
  var odR = 0.0; var odM = 0.0;
  var sumR = vec3f(0.0); var sumM = vec3f(0.0);
  let mu = dot(rd, sd);
  let phR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  let phM = 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  for (var i = 0; i < 16; i++) {
    let p = ro + rd * (t + ds * 0.5);
    let h = length(p) - RE;
    let hr = exp(-h / HR) * ds;
    let hmv = exp(-h / hm) * ds;
    odR += hr; odM += hmv;
    if (!hitsEarth(p, sd)) {
      let dl = atmoExit(p, sd) / 8.0;
      var lR = 0.0; var lM = 0.0;
      for (var j = 0; j < 8; j++) {
        let q = p + sd * (dl * (f32(j) + 0.5));
        let hq = length(q) - RE;
        lR += exp(-hq / HR) * dl;
        lM += exp(-hq / hm) * dl;
      }
      let tau = (BR + BO) * (odR + lR) + mieK * 1.1 * (odM + lM);
      let att = exp(-tau);
      sumR += hr * att;
      sumM += hmv * att;
    }
    t += ds;
  }
  return (sumR * BR * phR + sumM * mieK * phM) * 22.0;
}

fn sunTransmit(sd: vec3f, haze: f32) -> vec3f {
  let ro = vec3f(0.0, 0.0, RE + 200.0);
  if (hitsEarth(ro, sd)) { return vec3f(0.0); }
  let hm = HM * (1.0 + haze * 1.6);
  let dl = atmoExit(ro, sd) / 8.0;
  var lR = 0.0; var lM = 0.0;
  for (var j = 0; j < 8; j++) {
    let hq = length(ro + sd * (dl * (f32(j) + 0.5))) - RE;
    lR += exp(-hq / HR) * dl;
    lM += exp(-hq / hm) * dl;
  }
  return exp(-((BR + BO) * lR + BM * (1.0 + haze * 7.0) * 1.1 * lM));
}

@fragment fn fsSky(in: VOut) -> @location(0) vec4f {
  let res = u.a.xy; let th = u.a.z; let skyFade = u.a.w;
  let pitch = u.b.x; let bearing = u.b.y; let haze = u.b.z; let cloud = u.b.w;
  let sunW = u.c.xyz;
  // 相機基底（世界 ENU，z 向上）：pitch 為偏離鉛直向下的角度
  let sp = sin(pitch); let cp = cos(pitch); let sb = sin(bearing); let cb = cos(bearing);
  let fwd = vec3f(sb * sp, cb * sp, -cp);
  let up = vec3f(sb * cp, cb * cp, sp);
  let right = vec3f(cb, -sb, 0.0);
  let aspect = res.x / res.y;
  var rd = normalize(fwd + in.ndc.x * aspect * th * right + in.ndc.y * th * up);

  var col = vec3f(0.0);
  var alpha = 0.0;

  // --- 天空（地平線以上，附漸層融入地圖遠端） ---
  // 地平線以上不透明；地平線以下是「空氣透視」：遠方地面被大氣顏色蓋過，霾越重蓋得越深
  let aerial = smoothstep(-(0.025 + 0.06 * haze), 0.0, rd.z) * (0.35 + 0.35 * haze);
  let skyA = max(smoothstep(-0.004, 0.004, rd.z), aerial) * skyFade;
  if (skyA > 0.0) {
    let rdc = normalize(vec3f(rd.x, rd.y, max(rd.z, 0.0006)));
    var s = atmosphere(rdc, sunW, haze);
    let night = vec3f(0.012, 0.022, 0.06) * (1.0 + 1.5 * (1.0 - clamp(rdc.z * 3.0, 0.0, 1.0)));
    s = s + night;
    let lum = dot(s, vec3f(0.299, 0.587, 0.114));
    let dayK = clamp((sunW.z * 57.2958 + 4.0) / 20.0, 0.0, 1.0);
    let horizon = 1.0 - clamp(rdc.z * 4.0, 0.0, 1.0);          // 越靠地平線越接近 1
    // 霾：白天是貼近地平線的乳白氣膠層（不是整片變灰），天頂仍保留一些藍
    let milky = vec3f(0.80, 0.78, 0.72) * (0.25 + 0.75 * dayK) * (0.5 + 0.5 * clamp(sunW.z * 4.0 + 0.3, 0.0, 1.0));
    s = mix(s, max(s, milky * (0.35 + 0.65 * horizon)), haze * (0.35 + 0.5 * horizon) * dayK);
    s = mix(s, vec3f(lum) * vec3f(1.02, 1.0, 0.95), haze * 0.18);
    // 夜間城市光害：霾越重，地平線的橘色天光越亮
    s = s + vec3f(0.11, 0.065, 0.035) * (0.25 + 1.1 * haze) * horizon * horizon * (1.0 - dayK);
    // 雲量：調暗、壓平（對比降低、色彩變灰）
    let flat = vec3f(lum) * 0.62 + vec3f(0.01, 0.012, 0.02);
    s = mix(s, flat, cloud * 0.75);
    s = s * (1.0 - 0.3 * cloud);
    // 太陽盤與光暈
    let ang = acos(clamp(dot(rdc, sunW), -1.0, 1.0));
    let tr = sunTransmit(sunW, haze);
    let sunOpen = (1.0 - cloud * 0.92) * (1.0 - haze * 0.55);
    let disk = 1.0 - smoothstep(0.011, 0.015, ang);
    let glow = exp(-ang * 9.0) * 0.55 + exp(-ang * 45.0) * 0.8;
    s = s + tr * vec3f(1.0, 0.93, 0.8) * (disk * 14.0 + glow * 3.0) * sunOpen;
    // 月亮：位置與月相來自 SunCalc；亮面由「月面法線 · 太陽方向」決定，所以盈虧方向也是真的
    let md = u.f.xyz;
    if (md.z > -0.03) {
      let mr = 0.009;                                   // 角半徑，放大為真實值 2 倍
      let ca = dot(rdc, md);
      let mang = acos(clamp(ca, -1.0, 1.0));
      let moonOpen = (1.0 - cloud * 0.9) * (1.0 - haze * 0.5) * smoothstep(-0.03, 0.01, md.z);
      let mext = exp(-vec3f(0.06, 0.12, 0.26) / max(md.z + 0.02, 0.02));   // 低空時偏橘
      if (mang < mr * 1.05) {
        let t1 = normalize(cross(md, vec3f(0.0, 0.0, 1.0)) + vec3f(1e-5, 0.0, 0.0));
        let t2 = cross(t1, md);
        let o = vec2f(dot(rdc, t1), dot(rdc, t2)) / mr;
        let r2 = dot(o, o);
        let n = normalize(o.x * t1 + o.y * t2 - sqrt(max(1.0 - r2, 0.0)) * md);
        let lit = smoothstep(-0.05, 0.08, dot(n, sunW));
        let mar = 0.72 + 0.28 * vnoise(o * 2.3 + vec2f(3.1, 1.7)) * vnoise(o * 5.1 + vec2f(0.4, 7.2)) * 1.6;
        let edge = 1.0 - smoothstep(0.92, 1.0, sqrt(r2));
        let mc = vec3f(0.96, 0.94, 0.88) * mar * (lit * 1.5 + 0.045) * mext;
        s = s * (1.0 - edge * moonOpen * max(lit, 1.0 - dayK)) + mc * edge * moonOpen;
      }
      let fr = u.f.w;
      s = s + vec3f(0.55, 0.6, 0.72) * fr * (exp(-mang * 45.0) * 0.35 + exp(-mang * 8.0) * 0.06) * moonOpen * mext * (1.0 - dayK);
      s = s + vec3f(0.008, 0.013, 0.026) * fr * clamp(md.z * 3.0, 0.0, 1.0) * (1.0 - dayK) * (1.0 - cloud * 0.5);   // 月光照亮夜空
    }
    // 色調映射
    s = vec3f(1.0) - exp(-s * 1.6);
    s = pow(s, vec3f(0.92));
    col = s * skyA;
    alpha = skyA;
  }

  // --- 螢幕空間指數霧（疊在整個畫面，越遠越濃） ---
  let fogD = u.d.x;
  if (fogD > 0.0) {
    var distN = 40.0;                       // 相對於「相機到畫面中心」的距離；地平線以上視為最遠
    if (rd.z < -0.0005) { distN = min(cp / (-rd.z), 40.0); }
    let f = clamp(0.88 * fogD * (1.0 - exp(-distN * 0.35)), 0.0, 0.9);
    let fc = u.e.rgb;
    col = col * (1.0 - f) + fc * f;
    alpha = alpha * (1.0 - f) + f;
  }
  return vec4f(col, alpha);
}

// ---------- 雨（compute + 條紋） ----------
struct P { pos: vec2f, vel: vec2f };
@group(1) @binding(0) var<storage, read_write> parts: array<P>;
@group(2) @binding(0) var<storage, read> partsR: array<P>;

fn hash11(x: f32) -> f32 { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }

@compute @workgroup_size(64) fn csRain(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  if (f32(i) >= u.d.y) { return; }
  var p = parts[i];
  let dt = u.d.z;
  p.pos.y += p.vel.x * dt;
  p.pos.x += u.d.w * p.vel.x * dt;
  if (p.pos.y > 1.04) {
    p.pos.y = p.pos.y - 1.08;
    p.pos.x = hash11(f32(i) * 1.7 + u.c.w * 0.37);
  }
  if (p.pos.x > 1.05) { p.pos.x -= 1.1; }
  parts[i] = p;
}

struct RV { @builtin(position) pos: vec4f, @location(0) a: f32 };
@vertex fn vsRain(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RV {
  let p = partsR[ii];
  let res = u.a.xy;
  let headPx = p.pos * res;
  let dirPx = normalize(vec2f(u.d.w, 1.0));               // 往下並依風向傾斜
  let len = (14.0 + p.vel.y * 26.0) * (res.y / 900.0);     // vel.y：個別長度係數 0..1
  let tailPx = headPx - dirPx * len;
  let side = vec2f(-dirPx.y, dirPx.x) * (0.7 * max(res.y / 900.0, 1.0));
  var corner = array<vec2f, 6>(vec2f(0,-1), vec2f(0,1), vec2f(1,-1), vec2f(1,-1), vec2f(0,1), vec2f(1,1));
  let c = corner[vi];
  let base = mix(tailPx, headPx, c.x);
  let px = base + side * c.y;
  var o: RV;
  o.pos = vec4f(px.x / res.x * 2.0 - 1.0, 1.0 - px.y / res.y * 2.0, 0.0, 1.0);
  o.a = mix(0.1, 1.0, c.x) * (0.45 + 0.55 * p.vel.y);
  return o;
}
@fragment fn fsRain(in: RV) -> @location(0) vec4f {
  let a = in.a * u.e.w;
  return vec4f(vec3f(0.72, 0.82, 0.95) * a, a);
}

// ---------- 真實星空（d3-celestial／Hipparcos 星表，JS 端每 5 秒換算成地平方向） ----------
struct Star { d: vec4f, c: vec4f };   // d: 方向 ENU + 亮度；c: 顏色 + 半徑(px)
@group(1) @binding(0) var<storage, read> stars: array<Star>;
struct SV { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec3f, @location(2) a: f32 };
@vertex fn vsStar(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SV {
  let st = stars[ii];
  let res = u.a.xy; let th = u.a.z;
  let pitch = u.b.x; let bearing = u.b.y;
  let sp = sin(pitch); let cp = cos(pitch); let sb = sin(bearing); let cb = cos(bearing);
  let fwd = vec3f(sb * sp, cb * sp, -cp);
  let up = vec3f(sb * cp, cb * cp, sp);
  let right = vec3f(cb, -sb, 0.0);
  let v = st.d.xyz;
  let z = dot(v, fwd);
  var corner = array<vec2f, 6>(vec2f(-1,-1), vec2f(1,-1), vec2f(-1,1), vec2f(-1,1), vec2f(1,-1), vec2f(1,1));
  let c = corner[vi];
  var o: SV;
  o.uv = c; o.col = st.c.rgb;
  if (z <= 0.01 || v.z < 0.0) { o.pos = vec4f(2.0, 2.0, 0.0, 1.0); o.a = 0.0; return o; }
  let ndc = vec2f(dot(v, right) / (z * th * res.x / res.y), dot(v, up) / (z * th));
  let px = st.c.w * max(res.y / 900.0, 1.0);
  o.pos = vec4f(ndc + c * px * 2.0 / res, 0.0, 1.0);
  let tw = 0.75 + 0.25 * sin(u.c.w * (2.0 + f32(ii % 7u)) + f32(ii) * 1.37);   // 閃爍，靠地平線更明顯
  let ext = exp(-0.035 / max(v.z, 0.02));                                       // 大氣消光
  o.a = st.d.w * u.g.x * ext * mix(1.0, tw, 1.0 - clamp(v.z * 2.0, 0.0, 1.0) * 0.6) * smoothstep(0.0, 0.03, v.z);
  return o;
}
@fragment fn fsStar(in: SV) -> @location(0) vec4f {
  let r2 = dot(in.uv, in.uv);
  let k = (exp(-r2 * 5.0) + 0.25 * exp(-r2 * 1.2)) * in.a * 2.6;
  return vec4f(in.col * k, 0.0);
}
`;

async function loadStars() {
  try {
    const r = await fetch(new URL('../../data/freeway/stars.json', import.meta.url));
    return r.ok ? await r.json() : [];
  } catch { return []; }
}

async function loadSunCalc() {
  try {
    if (!globalThis.SunCalc) await import('../vendor/suncalc.js');   // UMD：在瀏覽器掛到 window.SunCalc
    return globalThis.SunCalc || null;
  } catch { return null; }
}

export async function startGpuSky({ device, canvas, map, getWeather }) {
  const params = new URLSearchParams(location.search);
  const forced = FORCED[params.get('weather')] || null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  device.addEventListener?.('uncapturederror', (e) => console.error('[gpu-sky] WebGPU 錯誤', e.error?.message || e.error));

  const ctx = canvas.getContext('webgpu');
  if (!ctx) throw new Error('無法取得 WebGPU canvas context');
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: 'premultiplied' });

  const module = device.createShaderModule({ code: WGSL });
  const info = await module.getCompilationInfo?.();
  const errs = (info?.messages || []).filter((m) => m.type === 'error');
  if (errs.length) throw new Error('gpu-sky WGSL: ' + errs.map((m) => `${m.lineNum}:${m.message}`).join('; '));

  const ubo = device.createBuffer({ size: 7 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const partBuf = device.createBuffer({ size: MAX_RAIN * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const init = new Float32Array(MAX_RAIN * 4);
  for (let i = 0; i < MAX_RAIN; i++) {
    init[i * 4] = Math.random(); init[i * 4 + 1] = Math.random();
    init[i * 4 + 2] = 0.9 + Math.random() * 0.8; // 下落速度（螢幕高度／秒）
    init[i * 4 + 3] = Math.random();             // 長度係數
  }
  device.queue.writeBuffer(partBuf, 0, init);

  const V = GPUShaderStage.VERTEX, F = GPUShaderStage.FRAGMENT, C = GPUShaderStage.COMPUTE;
  const bgl0 = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V | F | C, buffer: { type: 'uniform' } }] });
  const bglEmpty = device.createBindGroupLayout({ entries: [] });
  const bglC = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: C, buffer: { type: 'storage' } }] });
  const bglR = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V, buffer: { type: 'read-only-storage' } }] });
  const bind0 = device.createBindGroup({ layout: bgl0, entries: [{ binding: 0, resource: { buffer: ubo } }] });
  const bindEmpty = device.createBindGroup({ layout: bglEmpty, entries: [] });
  const bindC = device.createBindGroup({ layout: bglC, entries: [{ binding: 0, resource: { buffer: partBuf } }] });
  const bindR = device.createBindGroup({ layout: bglR, entries: [{ binding: 0, resource: { buffer: partBuf } }] });
  const layoutSky = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });
  const layoutC = device.createPipelineLayout({ bindGroupLayouts: [bgl0, bglC] });
  const layoutR = device.createPipelineLayout({ bindGroupLayouts: [bgl0, bglEmpty, bglR] });
  const blend = {
    color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  };
  const skyPipe = device.createRenderPipeline({
    layout: layoutSky, vertex: { module, entryPoint: 'vsFull' },
    fragment: { module, entryPoint: 'fsSky', targets: [{ format, blend }] }, primitive: { topology: 'triangle-list' },
  });
  const rainPipe = device.createRenderPipeline({
    layout: layoutR, vertex: { module, entryPoint: 'vsRain' },
    fragment: { module, entryPoint: 'fsRain', targets: [{ format, blend }] }, primitive: { topology: 'triangle-list' },
  });
  const rainCompute = device.createComputePipeline({ layout: layoutC, compute: { module, entryPoint: 'csRain' } });

  // ---- 真實星空與月亮 ----
  const catalog = await loadStars();
  const nStars = catalog.length;
  const starBuf = device.createBuffer({ size: Math.max(1, nStars) * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const starData = new Float32Array(Math.max(1, nStars) * 8);
  catalog.forEach(([, , mag, bv], i) => {
    const [r, g, b] = starColor(bv);
    starData[i * 8 + 3] = Math.min(2.4, Math.max(0.18, Math.sqrt(Math.pow(10, -0.4 * (mag - 1))) * 1.6));
    starData[i * 8 + 4] = r; starData[i * 8 + 5] = g; starData[i * 8 + 6] = b;
    starData[i * 8 + 7] = 1.6 + 2.6 * Math.max(0, Math.min(1, (4.5 - mag) / 6));
  });
  const bindS = device.createBindGroup({ layout: bglR, entries: [{ binding: 0, resource: { buffer: starBuf } }] });
  const layoutS = device.createPipelineLayout({ bindGroupLayouts: [bgl0, bglR] });
  const additive = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } };
  const starPipe = device.createRenderPipeline({
    layout: layoutS, vertex: { module, entryPoint: 'vsStar' },
    fragment: { module, entryPoint: 'fsStar', targets: [{ format, blend: additive }] }, primitive: { topology: 'triangle-list' },
  });
  const SunCalc = await loadSunCalc();
  let starsAt = 0, moon = { dir: [0, 0, -1], fraction: 0 };
  function updateSkyObjects(date, lat, lon) {
    for (let i = 0; i < nStars; i++) {
      const [ra, dec] = catalog[i];
      const { altitudeDeg, azimuthDeg } = raDecToAltAz(ra, dec, date, lat, lon);
      const al = altitudeDeg * Math.PI / 180, az = azimuthDeg * Math.PI / 180;
      starData[i * 8] = Math.sin(az) * Math.cos(al);
      starData[i * 8 + 1] = Math.cos(az) * Math.cos(al);
      starData[i * 8 + 2] = Math.sin(al);
    }
    if (nStars) device.queue.writeBuffer(starBuf, 0, starData);
    if (SunCalc) {
      const mp = SunCalc.getMoonPosition(date, lat, lon);       // azimuth 自南向西量，換成自北順時針
      const az = mp.azimuth + Math.PI, al = mp.altitude;
      moon = { dir: [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)], fraction: SunCalc.getMoonIllumination(date).fraction };
    }
  }

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function fovTan() {
    let f = map.transform?.fov;
    if (!(f > 0)) f = 36.87;
    if (f < 3) f = f * 180 / Math.PI; // 若為弧度
    return Math.tan((f * Math.PI / 180) / 2);
  }

  /** 地平線在畫面上的 y（0 = 頂端，1 = 底端，可為負或 >1）；除錯與測試用。 */
  function horizonY() {
    const p = map.getPitch() * Math.PI / 180;
    if (p >= Math.PI / 2) return 0.5;
    return 0.5 - Math.tan(Math.PI / 2 - p) / fovTan() / 2;
  }

  if (params.get('pitch')) map.jumpTo({ pitch: Number(params.get('pitch')) });
  if (params.get('bearing')) map.jumpTo({ bearing: Number(params.get('bearing')) });
  const timeOverride = params.get('time') ? new Date(params.get('time')) : null;
  const simDate = () => (timeOverride && !isNaN(timeOverride) ? timeOverride : new Date());

  const ud = new Float32Array(28);
  let last = performance.now();
  let t0 = last;
  let running = true;
  let skyShown = false;

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    resize();
    const w = { ...getWeather(), ...(forced || {}) };
    const mc = map.getCenter();
    const sun = timeOverride ? sunPosition(simDate(), mc.lat, mc.lng) : { ...(w.sun || { altitudeDeg: 30, azimuthDeg: 180 }) };
    if (params.get('sunalt')) sun.altitudeDeg = Number(params.get('sunalt'));
    if (params.get('sunaz')) sun.azimuthDeg = Number(params.get('sunaz'));

    const pitchDeg = map.getPitch();
    const skyFade = Math.max(0, Math.min(1, (pitchDeg - 30) / 6));
    const haze = hazeFromPm25(w.pm25 || 0);
    const cloud = Math.min(1, ((w.cloudLow || 0) + 0.7 * (w.cloudMid || 0) + 0.4 * (w.cloudHigh || 0)) / 100 + Math.min(0.4, (w.precip || 0) / 10));
    const rainN = reduced ? 0 : Math.round(Math.max(0, Math.min(MAX_RAIN, (w.precip || 0) * 800)));
    const vis = w.visibility ?? 24000;
    const fogDensity = Math.max(0, Math.min(1, 1 - (vis - 300) / (10000 - 300)));

    const sunAlt = sun.altitudeDeg * Math.PI / 180, sunAz = sun.azimuthDeg * Math.PI / 180;
    const sd = [Math.sin(sunAz) * Math.cos(sunAlt), Math.cos(sunAz) * Math.cos(sunAlt), Math.sin(sunAlt)];
    // 霧色：白天灰藍、夜晚深藍；黃昏偏暖
    const day = Math.max(0, Math.min(1, (sun.altitudeDeg + 4) / 20));
    const warm = Math.max(0, 1 - Math.abs(sun.altitudeDeg - 2) / 8) * 0.25;
    const fog = [0.045 + 0.55 * day + warm, 0.06 + 0.6 * day + warm * 0.5, 0.11 + 0.66 * day];

    const needSky = skyFade > 0;
    const needDraw = needSky || fogDensity > 0 || rainN > 0;

    ud.set([canvas.width, canvas.height, fovTan(), skyFade], 0);
    // MapLibre 的地圖在 0.85×幾何地平線處就截斷（transform 的 horizon 係數），
    // 用「等效 pitch」讓天空的地平線剛好接在地圖遠端，中間不會露出一條暗帶
    const effPitch = Math.PI / 2 - Math.atan(0.85 * Math.tan(Math.PI / 2 - pitchDeg * Math.PI / 180));
    ud.set([effPitch, map.getBearing() * Math.PI / 180, haze, cloud], 4);
    ud.set([sd[0], sd[1], sd[2], (now - t0) / 1000], 8);
    ud.set([fogDensity, rainN, dt, 0.18], 12);
    ud.set([fog[0], fog[1], fog[2], Math.min(0.55, 0.2 + (w.precip || 0) * 0.05)], 16);
    const c = map.getCenter();
    if (now - starsAt > 5000) { starsAt = now; updateSkyObjects(simDate(), c.lat, c.lng); }
    const moonUp = Math.max(0, Math.min(1, moon.dir[2] * 5));
    const starVis = Math.max(0, Math.min(1, (-sun.altitudeDeg - 4) / 8)) * (1 - cloud * 0.9) * (1 - haze * 0.8) * (1 - 0.45 * moon.fraction * moonUp) * skyFade;
    ud.set([moon.dir[0], moon.dir[1], moon.dir[2], moon.fraction], 20);
    ud.set([starVis, 0, 0, 0], 24);
    device.queue.writeBuffer(ubo, 0, ud);

    if (!needDraw) {
      if (skyShown) { // 清成透明一次
        const enc = device.createCommandEncoder();
        enc.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store' }] }).end();
        device.queue.submit([enc.finish()]);
        skyShown = false;
      }
      return;
    }
    skyShown = true;
    const enc = device.createCommandEncoder();
    if (rainN > 0) {
      const cp = enc.beginComputePass();
      cp.setPipeline(rainCompute); cp.setBindGroup(0, bind0); cp.setBindGroup(1, bindC);
      cp.dispatchWorkgroups(Math.ceil(rainN / 64));
      cp.end();
    }
    const pass = enc.beginRenderPass({
      colorAttachments: [{ view: ctx.getCurrentTexture().createView(), clearValue: [0, 0, 0, 0], loadOp: 'clear', storeOp: 'store' }],
    });
    pass.setBindGroup(0, bind0);
    pass.setPipeline(skyPipe); pass.draw(3);
    if (needSky && starVis > 0.01 && nStars) { pass.setBindGroup(1, bindS); pass.setPipeline(starPipe); pass.draw(6, nStars); }
    if (rainN > 0) { pass.setBindGroup(1, bindEmpty); pass.setBindGroup(2, bindR); pass.setPipeline(rainPipe); pass.draw(6, rainN); }
    pass.end();
    device.queue.submit([enc.finish()]);
  }
  requestAnimationFrame(frame);

  return {
    horizonY,
    stop() { running = false; },
  };
}
