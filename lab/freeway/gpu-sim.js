// 國道數位孿生：WebGPU 車流模擬與繪製。
// Compute 部分忠實移植 sim-core.js 的 stepCPU（資料配置見該檔標頭：每組 seg*lanes+lane 一個固定環形槽位）。
// 跟車查找：採「每組固定槽位環形陣列」，不需排序（車輛不會在車道內超車，環形順序＝路上順序）。
//   pass 1 (p1)   ：每槽位一個執行緒，讀舊的 pos/v，IDM 算新 pos/v 寫到 out（不就地改，避免讀寫競爭）。
//   apply         ：每槽位一個執行緒，把 out 寫回 pos/v。
//   pass 2 (p2)   ：每組一個執行緒，前車越過路段尾端 → 彈出，推入下游組的尾端（atomic）。
//     gCount 與 gTail 為 atomic；不變式 tail = head - count（環內）。彈出只動 head/count，
//     推入只動 tail/count，所以同一步內「某組彈出」與「別組推入同一個下游組」互不踩踏。
// 繪製：instanced quad（沿路段方向，依 v/v0 著色），view-projection 取自 map.transform.mercatorMatrix
// （MapLibre 5.6：mercator [0,1] → clip，已含傾斜／旋轉／FOV），每幀同步；頂點相對於網路中心，避免 f32 抖動。
import { allocateVehicles, clampDt, VEHICLE_LEN } from './sim-core.js';
import { weatherFactor } from './sky-core.js';

const EARTH_CIRC = 40075016.686;
const LANE_WIDTH_M = 3.6;
const VEH_WIDTH_M = 1.8;
const MIN_LEN_PX = 4;
const MIN_WIDTH_PX = 2.2;
const MAX_VEHICLES = 20000;
const MIN_VEHICLES = 1500;
const TARGET_FPS = 30;

const COMPUTE_WGSL = /* wgsl */ `
struct P { dt: f32, gapMul: f32, lanes: u32, n: u32, G: u32, L: f32, p0: u32, p1: u32 };
struct Veh { pos: f32, v: f32, grp: u32, alive: u32 };
struct Grp { base: u32, cap: u32, head: u32, tail: atomic<u32>, count: atomic<u32> };
struct Seg { len: f32, next: u32, ptOff: u32, ptCnt: u32 };

@group(0) @binding(0) var<uniform> P0: P;
@group(0) @binding(1) var<storage, read_write> veh: array<Veh>;
@group(0) @binding(2) var<storage, read_write> outPV: array<vec2<f32>>;
@group(0) @binding(3) var<storage, read_write> grp: array<Grp>;
@group(0) @binding(4) var<storage, read> segs: array<Seg>;
@group(0) @binding(5) var<storage, read> tgt: array<f32>;

fn idm(v: f32, vl: f32, gap: f32, v0: f32, T: f32) -> f32 {
  let a = 1.4; let b = 2.0; let s0 = 2.0;
  let g = max(gap, 0.1);
  let dv = v - vl;
  let sStar = s0 + max(0.0, v * T + (v * dv) / (2.0 * sqrt(a * b)));
  let r = v / v0;
  let free = r * r * r * r;
  return a * (1.0 - free - (sStar * sStar) / (g * g));
}

@compute @workgroup_size(64)
fn p1(@builtin(global_invocation_id) id: vec3<u32>) {
  let slot = id.x;
  if (slot >= P0.n) { return; }
  let me = veh[slot];
  if (me.alive == 0u) { return; }
  let L = P0.L;
  let dt = P0.dt;
  let g = me.grp;
  let base = grp[g].base;
  let cap = grp[g].cap;
  let head = grp[g].head;
  let c = atomicLoad(&grp[g].count);
  let k = (head + cap - slot) % cap; // 0 = front
  let lanes = P0.lanes;
  let s = g / lanes;
  let lane = g % lanes;
  let v0 = max(0.5, tgt[s]);
  let len = segs[s].len;
  let nxt = segs[s].next;
  let ng = nxt * lanes + lane;
  var gap = 1e6;
  var vl = me.v;
  var maxPos = 3.0e38;
  if (k > 0u) {
    let ls = base + ((slot - base + 1u) % cap);
    let lv = veh[ls];
    gap = lv.pos - me.pos - L;
    vl = lv.v;
    maxPos = lv.pos - L;
  } else {
    let nc = atomicLoad(&grp[ng].count);
    if (nc > 0u && !(ng == g && c == 1u)) {
      let nb = grp[ng].base;
      let ncap = grp[ng].cap;
      let nh = grp[ng].head;
      let ls = nb + ((nh - nb + 1u + ncap - nc) % ncap);
      let lv = veh[ls];
      let lead = lv.pos + len;
      gap = lead - me.pos - L;
      vl = lv.v;
      maxPos = lead - L;
    }
  }
  let a = idm(me.v, vl, gap, v0, 1.5 * P0.gapMul);
  var vv = max(0.0, me.v + a * dt);
  var p = me.pos + 0.5 * (me.v + vv) * dt;
  if (p > maxPos) { p = max(me.pos, maxPos); }
  vv = min(vv, (p - me.pos) / dt);
  outPV[slot] = vec2<f32>(p, vv);
}

@compute @workgroup_size(64)
fn apply(@builtin(global_invocation_id) id: vec3<u32>) {
  let slot = id.x;
  if (slot >= P0.n) { return; }
  if (veh[slot].alive == 0u) { return; }
  let o = outPV[slot];
  veh[slot].pos = o.x;
  veh[slot].v = o.y;
}

@compute @workgroup_size(64)
fn p2(@builtin(global_invocation_id) id: vec3<u32>) {
  let g = id.x;
  if (g >= P0.G) { return; }
  let c = atomicLoad(&grp[g].count);
  if (c == 0u) { return; }
  let lanes = P0.lanes;
  let s = g / lanes;
  let lane = g % lanes;
  let len = segs[s].len;
  let slot = grp[g].head;
  if (veh[slot].pos < len) { return; }
  let ng = segs[s].next * lanes + lane;
  let over = veh[slot].pos - len;
  let own = ng == g;
  let nb = grp[ng].base;
  let ncap = grp[ng].cap;
  let nc = atomicLoad(&grp[ng].count);
  var ok = own || nc < ncap;
  if (ok && nc > 0u && !(own && c == 1u)) {
    let rear = nb + ((atomicLoad(&grp[ng].tail) - nb + 1u) % ncap);
    ok = (veh[rear].pos - P0.L >= over) && !(own && rear == slot);
  }
  if (ok && !own) { // reserve room in the destination (merges can race)
    let old = atomicAdd(&grp[ng].count, 1u);
    if (old >= ncap) { atomicSub(&grp[ng].count, 1u); ok = false; }
  }
  if (!ok) { veh[slot].pos = len; veh[slot].v = 0.0; return; }
  let pv = veh[slot].v;
  let base = grp[g].base;
  let cap = grp[g].cap;
  veh[slot].alive = 0u;
  grp[g].head = base + ((slot - base + cap - 1u) % cap);
  atomicSub(&grp[g].count, 1u);
  if (own) { atomicAdd(&grp[ng].count, 1u); }
  var dst = nb;
  for (var i = 0u; i < 64u; i = i + 1u) {
    let t = atomicLoad(&grp[ng].tail);
    let nt = nb + ((t - nb + ncap - 1u) % ncap);
    let r = atomicCompareExchangeWeak(&grp[ng].tail, t, nt);
    if (r.exchanged) { dst = t; break; }
  }
  veh[dst] = Veh(over, pv, ng, 1u);
}
`;

const RENDER_WGSL = /* wgsl */ `
struct R { m: mat4x4<f32>, mPerM: f32, worldSize: f32, minL: f32, minW: f32,
           lanes: u32, laneW: f32, vehL: f32, vehW: f32 };
struct Veh { pos: f32, v: f32, grp: u32, alive: u32 };
struct Seg { len: f32, next: u32, ptOff: u32, ptCnt: u32 };
@group(0) @binding(0) var<uniform> U: R;
@group(0) @binding(1) var<storage, read> veh: array<Veh>;
@group(0) @binding(2) var<storage, read> segs: array<Seg>;
@group(0) @binding(3) var<storage, read> pts: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> tgt: array<f32>;

struct VOut { @builtin(position) pos: vec4<f32>, @location(0) col: vec3<f32> };

fn ramp(r: f32) -> vec3<f32> {
  let red = vec3<f32>(1.0, 0.478, 0.565);
  let yel = vec3<f32>(1.0, 0.827, 0.42);
  let grn = vec3<f32>(0.365, 0.941, 0.659);
  if (r < 0.5) { return mix(red, yel, r * 2.0); }
  return mix(yel, grn, min((r - 0.5) * 2.0, 1.0));
}

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var o: VOut;
  o.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
  o.col = vec3<f32>(0.0);
  let me = veh[ii];
  if (me.alive == 0u) { return o; }
  let s = me.grp / U.lanes;
  let lane = me.grp % U.lanes;
  let sg = segs[s];
  var lo = sg.ptOff;
  var hi = sg.ptOff + sg.ptCnt - 1u;
  let p = clamp(me.pos, 0.0, sg.len);
  for (var i = 0u; i < 24u; i = i + 1u) {
    if (hi - lo <= 1u) { break; }
    let mid = (lo + hi) / 2u;
    if (pts[mid].z <= p) { lo = mid; } else { hi = mid; }
  }
  let a = pts[lo];
  let b = pts[hi];
  let d = b.xy - a.xy;
  let dl = max(length(d), 1e-12);
  let dir = d / dl;
  let t = clamp((p - a.z) / max(b.z - a.z, 1e-6), 0.0, 1.0);
  let perp = vec2<f32>(-dir.y, dir.x);
  let off = (f32(lane) - 0.5 * f32(U.lanes - 1u)) * U.laneW * U.mPerM;
  let center = a.xy + d * t + perp * off;
  let lenM = max(U.vehL * U.mPerM, U.minL / U.worldSize);
  let widM = max(U.vehW * U.mPerM, U.minW / U.worldSize);
  var cs = array<vec2<f32>, 6>(
    vec2<f32>(-0.5, -0.5), vec2<f32>(0.5, -0.5), vec2<f32>(0.5, 0.5),
    vec2<f32>(-0.5, -0.5), vec2<f32>(0.5, 0.5), vec2<f32>(-0.5, 0.5));
  let q = cs[vi];
  let w = center + dir * (q.x * lenM) + perp * (q.y * widM);
  o.pos = U.m * vec4<f32>(w, 0.0, 1.0);
  o.col = ramp(clamp(me.v / max(0.5, tgt[s]), 0.0, 1.0));
  return o;
}

@fragment
fn fs(i: VOut) -> @location(0) vec4<f32> {
  return vec4<f32>(i.col * 0.95, 0.95);
}
`;

function makeBuffer(device, data, usage) {
  const buf = device.createBuffer({ size: Math.max(16, (data.byteLength + 3) & ~3), usage: usage | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buf, 0, data.buffer, data.byteOffset, data.byteLength);
  return buf;
}

export async function startGpuSim({ device, canvas, map, net, getTargetSpeeds, getWeather, isActive = () => true }) {
  if (!device || !canvas || !map || !net || !net.segs.length) return null;
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timeScale = reduced ? 0.5 : 1;
  const ceiling = reduced ? 6000 : MAX_VEHICLES;

  device.addEventListener('uncapturederror', (e) => console.error('[gpu-sim] WebGPU error:', e.error?.message || e.error));
  device.lost.then((info) => console.warn('[gpu-sim] device lost:', info.message));

  const { segs, lanes } = net;
  const nSegs = segs.length;
  const G = nSegs * lanes;

  // ---- 靜態路網：折線 (x,y 相對原點, cum) 與路段表 ----
  let ox = 0, oy = 0, cnt = 0, totalPts = 0;
  for (const sg of segs) {
    for (let i = 0; i < sg.merc.length; i += 2) { ox += sg.merc[i]; oy += sg.merc[i + 1]; cnt++; }
    totalPts += sg.cum.length;
  }
  ox /= cnt; oy /= cnt;
  const lat0 = 2 * Math.atan(Math.exp(Math.PI * (1 - 2 * oy))) - Math.PI / 2;
  const mPerM = 1 / (EARTH_CIRC * Math.cos(lat0)); // mercator units per metre at network centre
  const ptsArr = new Float32Array(totalPts * 4);
  const segBuf = new ArrayBuffer(nSegs * 16);
  const segF = new Float32Array(segBuf), segU = new Uint32Array(segBuf);
  let po = 0;
  for (let s = 0; s < nSegs; s++) {
    const sg = segs[s];
    const n = sg.cum.length;
    for (let i = 0; i < n; i++) {
      ptsArr[(po + i) * 4] = sg.merc[2 * i] - ox;
      ptsArr[(po + i) * 4 + 1] = sg.merc[2 * i + 1] - oy;
      ptsArr[(po + i) * 4 + 2] = sg.cum[i];
    }
    segF[s * 4] = sg.lengthM;
    segU[s * 4 + 1] = sg.next.length ? sg.next[0] : s;
    segU[s * 4 + 2] = po;
    segU[s * 4 + 3] = n;
    po += n;
  }

  const S = GPUBufferUsage.STORAGE;
  const ptsBuf = makeBuffer(device, ptsArr, S);
  const segsBuf = makeBuffer(device, new Uint8Array(segBuf), S);
  const targetBuf = device.createBuffer({ size: Math.max(16, nSegs * 4), usage: S | GPUBufferUsage.COPY_DST });
  const pBuf = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const rBuf = device.createBuffer({ size: 96, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  // ---- pipelines ----
  const cMod = device.createShaderModule({ code: COMPUTE_WGSL });
  const rMod = device.createShaderModule({ code: RENDER_WGSL });
  const cBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
    ],
  });
  const cLayout = device.createPipelineLayout({ bindGroupLayouts: [cBgl] });
  const mk = (entryPoint) => device.createComputePipelineAsync({ layout: cLayout, compute: { module: cMod, entryPoint } });
  const format = navigator.gpu.getPreferredCanvasFormat();
  const ctx = canvas.getContext('webgpu');
  ctx.configure({ device, format, alphaMode: 'premultiplied' });
  const [p1, applyP, p2, rPipe] = await Promise.all([
    mk('p1'), mk('apply'), mk('p2'),
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: rMod, entryPoint: 'vs' },
      fragment: {
        module: rMod, entryPoint: 'fs',
        targets: [{
          format,
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
          },
        }],
      },
      primitive: { topology: 'triangle-list' },
    }),
  ]);

  // ---- 車輛狀態（可重建以調整車輛數）----
  let st = null; // { n, vehBuf, outBuf, grpBuf, cBind, rBind, count }
  function build(max) {
    const state = allocateVehicles(net, { max });
    const n = state.n;
    const vAB = new ArrayBuffer(n * 16);
    const vF = new Float32Array(vAB), vU = new Uint32Array(vAB);
    for (let i = 0; i < n; i++) {
      vF[i * 4] = state.pos[i];
      vF[i * 4 + 1] = state.v[i];
      vU[i * 4 + 2] = state.active[i] ? state.seg[i] * lanes + state.lane[i] : 0;
      vU[i * 4 + 3] = state.active[i];
    }
    const gU = new Uint32Array(G * 5);
    let count = 0;
    for (let g = 0; g < G; g++) {
      const base = state.gBase[g], cap = state.gCap[g], c = state.gCount[g];
      const head = state.gHead[g];
      gU[g * 5] = base; gU[g * 5 + 1] = cap; gU[g * 5 + 2] = head;
      gU[g * 5 + 3] = base + ((head - base - c + cap) % cap); // tail = head - count
      gU[g * 5 + 4] = c;
      count += c;
    }
    // inactive slots must still carry a valid group (their ring) so a push into them is consistent
    for (let g = 0; g < G; g++) {
      for (let k = 0; k < state.gCap[g]; k++) {
        const i = state.gBase[g] + k;
        if (!state.active[i]) vU[i * 4 + 2] = g;
      }
    }
    const vehBuf = makeBuffer(device, new Uint8Array(vAB), S);
    const outBuf = device.createBuffer({ size: Math.max(16, n * 8), usage: S });
    const grpBuf = makeBuffer(device, gU, S);
    const cBind = device.createBindGroup({
      layout: cBgl,
      entries: [
        { binding: 0, resource: { buffer: pBuf } },
        { binding: 1, resource: { buffer: vehBuf } },
        { binding: 2, resource: { buffer: outBuf } },
        { binding: 3, resource: { buffer: grpBuf } },
        { binding: 4, resource: { buffer: segsBuf } },
        { binding: 5, resource: { buffer: targetBuf } },
      ],
    });
    const rBind = device.createBindGroup({
      layout: rPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: rBuf } },
        { binding: 1, resource: { buffer: vehBuf } },
        { binding: 2, resource: { buffer: segsBuf } },
        { binding: 3, resource: { buffer: ptsBuf } },
        { binding: 4, resource: { buffer: targetBuf } },
      ],
    });
    const old = st;
    st = { n, vehBuf, outBuf, grpBuf, cBind, rBind, count };
    if (old) { old.vehBuf.destroy(); old.outBuf.destroy(); old.grpBuf.destroy(); }
  }

  function uploadTargets() {
    const t = getTargetSpeeds();
    if (t && t.length === nSegs) device.queue.writeBuffer(targetBuf, 0, t.buffer, t.byteOffset, t.byteLength);
  }
  uploadTargets();

  let maxVeh = ceiling;
  let bestKnownBad = Infinity; // 曾經掉到 30FPS 以下的車輛數，之後不再往上爬到這之上
  build(maxVeh);

  // ---- HUD ----
  let hud = document.getElementById('sim-stats');
  if (!hud) {
    const panelRow = document.getElementById('avg-speed')?.parentElement;
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = '<span>車輛數／FPS</span><span id="sim-stats">—</span>';
    if (panelRow) panelRow.after(row);
    hud = row.querySelector('#sim-stats');
  }

  // ---- 地圖同步 ----
  const mat = new Float32Array(16);
  function viewMatrix() {
    const tr = map.transform;
    let M = tr.mercatorMatrix;
    if (!M) { // 後備：viewProj 以世界像素為單位，乘 worldSize 變成 mercator 單位
      const V = tr.modelViewProjectionMatrix, w = tr.worldSize;
      M = Array.from(V);
      for (let i = 0; i < 12; i++) M[i] *= w;
    }
    for (let i = 0; i < 12; i++) mat[i] = M[i];
    for (let i = 0; i < 4; i++) mat[12 + i] = M[i] * ox + M[4 + i] * oy + M[12 + i];
    return tr.worldSize;
  }

  const rData = new ArrayBuffer(96);
  const rF = new Float32Array(rData), rU = new Uint32Array(rData);
  const pData = new ArrayBuffer(32);
  const pF = new Float32Array(pData), pU = new Uint32Array(pData);

  let lastT = performance.now(), lastTarget = lastT, hudT = lastT;
  let winStart = lastT, winFrames = 0, fps = 0, warm = 0, goodWindows = 0;
  let raf = 0, stopped = false;

  function fit() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function tune(now) { // 每 ~1.5 秒量一次 FPS，必要時重建車輛數
    winFrames++;
    const span = now - winStart;
    if (span < 1500) return;
    fps = (winFrames * 1000) / span;
    winStart = now; winFrames = 0;
    if (++warm <= 2) return; // 前幾個視窗含編譯／暖機，不當依據
    if (fps < TARGET_FPS && maxVeh > MIN_VEHICLES) {
      bestKnownBad = Math.min(bestKnownBad, maxVeh);
      maxVeh = Math.max(MIN_VEHICLES, Math.floor(maxVeh * Math.min(0.7, Math.max(0.3, (fps / TARGET_FPS) * 0.9))));
      goodWindows = 0;
      build(maxVeh);
      warm = 1; // 重建後再暖機一個視窗
    } else if (fps >= 55 && maxVeh < ceiling && maxVeh * 1.2 < bestKnownBad) {
      if (++goodWindows >= 4) { goodWindows = 0; maxVeh = Math.min(ceiling, Math.floor(maxVeh * 1.2)); build(maxVeh); warm = 1; }
    } else goodWindows = 0;
  }

  function frame(now) {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    let dt = (now - lastT) / 1000;
    lastT = now;
    if (!isActive()) { winStart = now; winFrames = 0; return; }
    if (dt > 3) { winStart = now; winFrames = 0; dt = 0.016; } // 分頁被切走後回來（慢機器的長幀不算）
    fit();
    if (now - lastTarget > 1000) { lastTarget = now; uploadTargets(); }
    const wx = getWeather ? weatherFactor(getWeather()) : { gapMul: 1 };
    const sdt = clampDt(dt * timeScale);

    pF[0] = sdt; pF[1] = wx.gapMul ?? 1; pU[2] = lanes; pU[3] = st.n; pU[4] = G; pF[5] = VEHICLE_LEN;
    device.queue.writeBuffer(pBuf, 0, pData);

    const ws = viewMatrix();
    rF.set(mat, 0);
    rF[16] = mPerM; rF[17] = ws; rF[18] = MIN_LEN_PX; rF[19] = MIN_WIDTH_PX;
    rU[20] = lanes; rF[21] = LANE_WIDTH_M; rF[22] = VEHICLE_LEN; rF[23] = VEH_WIDTH_M;
    device.queue.writeBuffer(rBuf, 0, rData);

    const enc = device.createCommandEncoder();
    if (sdt > 0) {
      const cp = enc.beginComputePass();
      cp.setBindGroup(0, st.cBind);
      const slotGroups = Math.ceil(st.n / 64);
      cp.setPipeline(p1); cp.dispatchWorkgroups(slotGroups);
      cp.setPipeline(applyP); cp.dispatchWorkgroups(slotGroups);
      cp.setPipeline(p2); cp.dispatchWorkgroups(Math.ceil(G / 64));
      cp.end();
    }
    const rp = enc.beginRenderPass({
      colorAttachments: [{
        view: ctx.getCurrentTexture().createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store',
      }],
    });
    rp.setPipeline(rPipe);
    rp.setBindGroup(0, st.rBind);
    rp.draw(6, st.n);
    rp.end();
    device.queue.submit([enc.finish()]);

    tune(now);
    if (now - hudT > 500) {
      hudT = now;
      if (hud) hud.textContent = `${st.count.toLocaleString('en-US')} 輛／${fps ? Math.round(fps) : '…'} FPS`;
    }
  }
  raf = requestAnimationFrame(frame);

  return {
    stop() { stopped = true; cancelAnimationFrame(raf); },
    stats: () => ({ vehicles: st.count, fps, maxVeh }),
  };
}
