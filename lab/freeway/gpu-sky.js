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
import { hazeFromPm25 } from './sky-core.js';
import { precessJ2000, localSiderealDegrees, moonState, starColor } from './astronomy.js';
import { STAR_CATALOG } from './star-catalog.js';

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
  f: vec4f, // moonDir.xyz, angularRadius
  g: vec4f, // illuminatedFraction, moonlight, latitude, localSiderealTime
  h: vec4f, // astronomical sunDir.xyz, reserved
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
    let moonOpen = (1.0 - cloud * 0.92) * (1.0 - haze * 0.65);
    let moonNight = 1.0 - smoothstep(-0.12, 0.05, sunW.z);
    let moonlight = u.g.y * moonOpen * moonNight;
    // A second scattering source follows the actual Moon, with visual night exposure.
    if (moonlight > 0.001) {
      s += atmosphere(rdc, u.f.xyz, haze) * moonlight * 0.003;
    }
    let lum = dot(s, vec3f(0.299, 0.587, 0.114));
    let dayK = clamp((sunW.z * 57.2958 + 4.0) / 20.0, 0.0, 1.0);
    let horizon = 1.0 - clamp(rdc.z * 4.0, 0.0, 1.0);          // 越靠地平線越接近 1
    // Daytime aerosol scattering brightens the horizon.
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
    // 色調映射
    let moonDir = u.f.xyz;
    let moonCos = dot(rd, moonDir);
    let lunarOffset = (rd - moonDir * moonCos) / u.f.w;
    let lunarR2 = dot(lunarOffset, lunarOffset);
    if (moonCos > 0.0 && lunarR2 < 1.0 && rd.z > 0.0) {
      let surface = lunarOffset - moonDir * sqrt(1.0 - lunarR2);
      let tangentSun = u.h.xyz - moonDir * dot(u.h.xyz, moonDir);
      let phaseZ = 2.0 * u.g.x - 1.0;
      let light = tangentSun / max(length(tangentSun), 0.00001) * sqrt(max(0.0, 1.0 - phaseZ * phaseZ)) - moonDir * phaseZ;
      let lit = max(0.0, dot(surface, light));
      let edge = 1.0 - smoothstep(0.93, 1.0, lunarR2);
      let lunarColor = vec3f(0.83, 0.86, 0.92) * (lit * 1.6 + 0.008);
      s = mix(s, lunarColor * sunTransmit(moonDir, haze), edge * moonOpen);
    }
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

// Catalog points are projected with the same ENU camera as the atmosphere.
struct Star { directionMag: vec4f, colorSeed: vec4f };
@group(3) @binding(0) var<storage, read> stars: array<Star>;
struct SV { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) color: vec3f };
@vertex fn vsStar(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SV {
  let star = stars[ii];
  let equatorial = star.directionMag.xyz;
  let sl = sin(u.g.w); let cl = cos(u.g.w);
  let sp = sin(u.g.z); let cp = cos(u.g.z);
  let meridian = cl * equatorial.x + sl * equatorial.y;
  var direction = vec3f(-sl * equatorial.x + cl * equatorial.y, -sp * meridian + cp * equatorial.z, cp * meridian + sp * equatorial.z);
  let geometricAltitude = asin(clamp(direction.z, -1.0, 1.0));
  if (geometricAltitude >= 0.0 && geometricAltitude < 1.56) {
    let altitudeDeg = geometricAltitude * 57.2957795;
    let refracted = geometricAltitude + (1.02 / tan((altitudeDeg + 10.3 / (altitudeDeg + 5.11)) * PI / 180.0) / 60.0) * PI / 180.0;
    direction = vec3f(normalize(direction.xy) * cos(refracted), sin(refracted));
  }
  let pitch = u.b.x; let bearing = u.b.y;
  let fwd = vec3f(sin(bearing) * sin(pitch), cos(bearing) * sin(pitch), -cos(pitch));
  let up = vec3f(sin(bearing) * cos(pitch), cos(bearing) * cos(pitch), sin(pitch));
  let right = vec3f(cos(bearing), -sin(bearing), 0.0);
  let depth = dot(direction, fwd);
  let corners = array<vec2f, 6>(vec2f(-1,-1), vec2f(1,-1), vec2f(-1,1), vec2f(-1,1), vec2f(1,-1), vec2f(1,1));
  let uv = corners[vi];
  let magnitude = star.directionMag.w;
  let flux = pow(10.0, -0.4 * magnitude);
  let radiusPx = 1.0 + 1.1 * pow(max(flux, 0.0), 0.2);
  let center = vec2f(dot(direction, right) / (u.a.x / u.a.y), dot(direction, up)) / (max(depth, 0.001) * u.a.z);
  var out: SV;
  out.pos = vec4f(center + uv * radiusPx * 2.0 / u.a.xy, 0.0, 1.0);
  out.uv = uv;
  let darkness = 1.0 - smoothstep(-0.21, -0.07, u.c.z);
  let extinction = exp(-0.16 / max(direction.z, 0.04));
  let weather = (1.0 - u.b.w) * (1.0 - u.b.z) * (1.0 - u.d.x);
  let moonWash = 1.0 / (1.0 + 3.0 * u.g.y);
  let twinkle = 0.9 + 0.1 * sin(u.c.w * 2.0 + star.colorSeed.w);
  let visibility = select(0.0, 1.0, depth > 0.0 && geometricAltitude > 0.0 && dot(direction, u.f.xyz) < cos(u.f.w));
  out.color = star.colorSeed.rgb * min(1.5, pow(flux, 0.55) * 2.5) * extinction * darkness * weather * moonWash * twinkle * visibility * u.a.w;
  return out;
}
@fragment fn fsStar(in: SV) -> @location(0) vec4f {
  let profile = exp(-dot(in.uv, in.uv) * 3.0) * (1.0 - smoothstep(0.7, 1.0, length(in.uv)));
  return vec4f(in.color * profile, 0.0);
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
`;

export async function startGpuSky({ device, canvas, map, getWeather, isActive = () => true }) {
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

  const ubo = device.createBuffer({ size: 8 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const starBuf = device.createBuffer({ size: STAR_CATALOG.length * 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const starData = new Float32Array(STAR_CATALOG.length * 8);
  const starColors = STAR_CATALOG.map(row => starColor(row[4]));
  let starEpochDay = NaN;
  let astronomyTime = -Infinity, astronomyLat = NaN, astronomyLon = NaN, moon;
  function updateAstronomy(date, latitude, longitude) {
    // Precess once per UTC day; the shader rotates the catalog continuously with the observer.
    const epochDay = Math.floor(date.getTime() / 86400000);
    if (epochDay !== starEpochDay) {
      starEpochDay = epochDay;
      STAR_CATALOG.forEach(([id, ra, dec, magnitude], i) => {
        const epoch = precessJ2000(ra, dec, date);
        const a = epoch.raDeg * Math.PI / 180, d = epoch.decDeg * Math.PI / 180;
        starData.set([Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d), magnitude, ...starColors[i], id % 6283 / 1000], i * 8);
      });
      device.queue.writeBuffer(starBuf, 0, starData);
    }
    if (Math.abs(date.getTime() - astronomyTime) < 1000 && Math.abs(latitude - astronomyLat) < 0.0001 && Math.abs(longitude - astronomyLon) < 0.0001) return;
    astronomyTime = date.getTime(); astronomyLat = latitude; astronomyLon = longitude;
    moon = moonState(date, latitude, longitude);
  }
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
  const bglS = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: V, buffer: { type: 'read-only-storage' } }] });
  const bindS = device.createBindGroup({ layout: bglS, entries: [{ binding: 0, resource: { buffer: starBuf } }] });
  const bind0 = device.createBindGroup({ layout: bgl0, entries: [{ binding: 0, resource: { buffer: ubo } }] });
  const bindEmpty = device.createBindGroup({ layout: bglEmpty, entries: [] });
  const bindC = device.createBindGroup({ layout: bglC, entries: [{ binding: 0, resource: { buffer: partBuf } }] });
  const bindR = device.createBindGroup({ layout: bglR, entries: [{ binding: 0, resource: { buffer: partBuf } }] });
  const layoutSky = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });
  const layoutS = device.createPipelineLayout({ bindGroupLayouts: [bgl0, bglEmpty, bglEmpty, bglS] });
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
  const starPipe = device.createRenderPipeline({
    layout: layoutS, vertex: { module, entryPoint: 'vsStar' },
    fragment: { module, entryPoint: 'fsStar', targets: [{ format, blend: {
      color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
      alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' },
    } }] }, primitive: { topology: 'triangle-list' },
  });
  const rainPipe = device.createRenderPipeline({
    layout: layoutR, vertex: { module, entryPoint: 'vsRain' },
    fragment: { module, entryPoint: 'fsRain', targets: [{ format, blend }] }, primitive: { topology: 'triangle-list' },
  });
  const rainCompute = device.createComputePipeline({ layout: layoutC, compute: { module, entryPoint: 'csRain' } });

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

  const ud = new Float32Array(32);
  let last = performance.now();
  let t0 = last;
  let running = true;
  let skyShown = false;

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (!isActive()) return;
    resize();
    const w = { ...getWeather(), ...(forced || {}) };
    const center = map.getCenter();
    const suppliedDate = w.date instanceof Date ? w.date : new Date(w.date ?? Date.now());
    const date = Number.isFinite(suppliedDate.getTime()) ? suppliedDate : new Date();
    updateAstronomy(date, center.lat, center.lng);
    const sun = { ...(w.sun || { altitudeDeg: 30, azimuthDeg: 180 }) };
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
    ud.set([...moon.direction, moon.angularRadius], 20);
    ud.set([moon.fraction, moon.moonlight, center.lat * Math.PI / 180, localSiderealDegrees(date, center.lng) * Math.PI / 180], 24);
    ud.set([...moon.sunDirection, 0], 28);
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
    if (needSky && sun.altitudeDeg < -4) {
      pass.setPipeline(starPipe); pass.setBindGroup(1, bindEmpty); pass.setBindGroup(2, bindEmpty); pass.setBindGroup(3, bindS);
      pass.draw(6, STAR_CATALOG.length);
    }
    if (rainN > 0) { pass.setBindGroup(1, bindEmpty); pass.setBindGroup(2, bindR); pass.setPipeline(rainPipe); pass.draw(6, rainN); }
    pass.end();
    device.queue.submit([enc.finish()]);
  }
  requestAnimationFrame(frame);

  return {
    horizonY,
    stop() { running = false; ubo.destroy(); partBuf.destroy(); starBuf.destroy(); },
  };
}
