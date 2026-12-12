// Freeway twin: road network + CPU reference traffic simulation (IDM car following).
// Pure ES module, no DOM/Node APIs: runs in browser and node. Reference for gpu-sim.js (WebGPU compute).
//
// ---------------------------------------------------------------------------
// DATA LAYOUT (everything flat typed arrays so it maps 1:1 onto GPU storage buffers)
//
// Group g = segIndex * lanes + lane. Each group owns a fixed ring of `gCap[g]` vehicle slots
// at slots [gBase[g], gBase[g] + gCap[g]) of the vehicle arrays (WGSL: array<u32>/array<f32>).
//
// Vehicle arrays, length n (= total slots), indexed by slot:
//   seg    Uint32Array  segment index (u32)          pos   Float32Array  metres along segment (f32)
//   lane   Uint8Array   lane 0..lanes-1 (store u32)  v     Float32Array  speed m/s (f32)
//   active Uint8Array   1 = slot holds a vehicle (store u32)
// Group arrays, length segs*lanes (u32 each):
//   gBase  first slot     gCap  ring capacity     gHead  slot of FRONT vehicle     gCount  vehicles in ring
//
// FOLLOWING-VEHICLE LOOKUP (no sorting, O(1)): vehicles never overtake inside a lane, so ring
// order == road order. Front vehicle sits at slot `gHead`; the k-th vehicle behind it (k=0 is the
// front) sits at gBase + ((gHead - k) mod gCap) and its leader is k-1, i.e. the next slot
// forward: leaderSlot = gBase + ((slot - gBase + 1) mod gCap) for k>0.
// The front vehicle's leader is the REAR vehicle (slot gBase + ((gHead - gCount + 1) mod gCap))
// of the downstream group (net.segs[s].next[0], same lane); gap = (lengthM - pos) + leaderPos - L.
// With no downstream segment it wraps to its own group's rear (ring road).
//
// Per-step structure, GPU friendly (each vehicle reads only OLD state, writes only its own slot):
//   pass 1 (parallel over slots): compute a, v', pos' from leaders' old pos/v; pos' is clamped to
//          leaderOldPos - L so gap >= 0 is guaranteed regardless of dt.
//   pass 2 (parallel over groups, one thread per group): if front vehicle pos >= lengthM, pop it
//          (gHead--, gCount--) and push it at the rear of the destination group
//          (slot gBase' + ((gHead' - gCount') mod gCap'), gCount'++) if that rear has room
//          (rearPos >= L + newPos); otherwise hold at the segment end. On GPU the push into a
//          shared destination needs atomicAdd on gCount (merges are rare).
// Network arrays for GPU: concat segs' merc (xy) and cum into storage buffers + offsets.
// ---------------------------------------------------------------------------

export const VEHICLE_LEN = 4.5; // m
const EARTH_CIRC = 40075016.686; // m
const MAX_DT = 0.1;
const SLOT_MIN_SPACING = 5.0; // m, physical ring capacity limit

export function lonLatToMerc([lon, lat]) {
  const x = (lon + 180) / 360;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  return [x, y];
}

// metres per Mercator unit at a given merc y (conformal projection => same for x and y)
function metersPerUnit(y) {
  const lat = (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - Math.PI / 2);
  return EARTH_CIRC * Math.cos(lat);
}

export function clampDt(dt) {
  return dt > MAX_DT ? MAX_DT : dt;
}

export function buildNetwork(sections, { lanes = 3, joinMeters = 80 } = {}) {
  const segs = [];
  const meta = [];
  for (const sec of sections) {
    if (!sec.path || sec.path.length < 2) continue;
    const n = sec.path.length;
    const merc = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      const [x, y] = lonLatToMerc(sec.path[i]);
      merc[2 * i] = x;
      merc[2 * i + 1] = y;
    }
    const cum = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      const k = metersPerUnit((merc[2 * i + 1] + merc[2 * i - 1]) / 2);
      cum[i] = cum[i - 1] + Math.hypot(merc[2 * i] - merc[2 * i - 2], merc[2 * i + 1] - merc[2 * i - 1]) * k;
    }
    const lengthM = cum[n - 1];
    if (!(lengthM > 0)) continue;
    segs.push({ id: sec.id, merc, cum, lengthM, limit: sec.limit, next: [] });
    meta.push({ road: sec.road, dir: sec.dir });
  }
  for (let i = 0; i < segs.length; i++) {
    const a = segs[i];
    const ae = a.merc.length - 2;
    const k = metersPerUnit(a.merc[ae + 1]);
    const cand = [];
    for (let j = 0; j < segs.length; j++) {
      if (j === i || meta[j].road !== meta[i].road || meta[j].dir !== meta[i].dir) continue;
      const d = Math.hypot(segs[j].merc[0] - a.merc[ae], segs[j].merc[1] - a.merc[ae + 1]) * k;
      if (d < joinMeters) cand.push([d, j]);
    }
    cand.sort((p, q) => p[0] - q[0]);
    a.next = cand.map((c) => c[1]);
  }
  return { segs, lanes };
}

const IDM_DEFAULT = { a: 1.4, b: 2.0, T: 1.5, s0: 2, delta: 4 };

export function idmAccel(v, vLead, gap, v0, p = IDM_DEFAULT) {
  const { a, b, T, s0, delta } = { ...IDM_DEFAULT, ...p };
  const g = Math.max(gap, 0.1);
  const dv = v - vLead;
  const sStar = s0 + Math.max(0, v * T + (v * dv) / (2 * Math.sqrt(a * b)));
  const free = v0 > 0 ? Math.pow(v / v0, delta) : 1;
  return a * (1 - free - (sStar * sStar) / (g * g));
}

export function allocateVehicles(net, { max = 20000, densityPerKm = 12 } = {}) {
  const { segs, lanes } = net;
  const G = segs.length * lanes;
  const raw = new Float64Array(G);
  let total = 0;
  for (let s = 0; s < segs.length; s++) {
    for (let l = 0; l < lanes; l++) {
      const r = ((segs[s].lengthM / 1000) * densityPerKm) / lanes;
      raw[s * lanes + l] = r;
      total += r;
    }
  }
  const scale = total > max ? max / total : 1;
  const gCount = new Uint32Array(G);
  const gCap = new Uint32Array(G);
  const gBase = new Uint32Array(G);
  const gHead = new Uint32Array(G);
  let carry = 0, used = 0, slots = 0;
  for (let g = 0; g < G; g++) {
    const phys = Math.max(1, Math.floor(segs[(g / lanes) | 0].lengthM / SLOT_MIN_SPACING));
    carry += raw[g] * scale;
    let c = Math.min(Math.floor(carry), phys, max - used);
    if (c < 0) c = 0;
    carry -= c;
    gCount[g] = c;
    used += c;
    gCap[g] = Math.max(c, Math.min(phys, c * 2 + 2));
    gBase[g] = slots;
    slots += gCap[g];
  }
  const state = {
    n: slots, lanes, gBase, gCap, gHead, gCount,
    seg: new Uint32Array(slots), pos: new Float32Array(slots), lane: new Uint8Array(slots),
    v: new Float32Array(slots), active: new Uint8Array(slots),
    _pos: new Float32Array(slots), _v: new Float32Array(slots),
  };
  for (let g = 0; g < G; g++) {
    const c = gCount[g];
    const s = (g / lanes) | 0, l = g % lanes;
    gHead[g] = c > 0 ? gBase[g] + c - 1 : gBase[g];
    const sp = segs[s].lengthM / Math.max(c, 1);
    const v = Math.min((segs[s].limit * 0.8) / 3.6, Math.max(0, (sp - VEHICLE_LEN - 2) / 1.5));
    for (let k = 0; k < c; k++) { // k=0 front
      const slot = gBase[g] + ((gHead[g] - gBase[g] - k + gCap[g]) % gCap[g]);
      state.seg[slot] = s;
      state.lane[slot] = l;
      state.pos[slot] = (c - k - 0.5) * sp;
      state.v[slot] = v;
      state.active[slot] = 1;
    }
  }
  return state;
}

export function stepCPU(state, net, targetSpeedMs, dt, weather = { speedMul: 1, gapMul: 1 }) {
  dt = clampDt(dt);
  if (!(dt > 0)) return;
  const { segs, lanes } = net;
  const { gBase, gCap, gHead, gCount, pos, v, seg } = state;
  const speedMul = weather.speedMul ?? 1, gapMul = weather.gapMul ?? 1;
  const np = state._pos, nv = state._v;
  const G = segs.length * lanes;
  const L = VEHICLE_LEN;

  // pass 1: new pos/v for every slot from OLD state
  for (let g = 0; g < G; g++) {
    const c = gCount[g];
    if (c === 0) continue;
    const s = (g / lanes) | 0, lane = g % lanes;
    const base = gBase[g], cap = gCap[g];
    const v0 = Math.max(0.5, targetSpeedMs[s] * speedMul);
    const len = segs[s].lengthM;
    const nxt = segs[s].next.length ? segs[s].next[0] : s;
    const ng = nxt * lanes + lane;
    for (let k = 0; k < c; k++) {
      const slot = base + ((gHead[g] - base - k + cap) % cap);
      let gap = 1e6, vl = v[slot], maxPos = Infinity;
      if (k > 0) {
        const ls = base + ((slot - base + 1) % cap);
        gap = pos[ls] - pos[slot] - L;
        vl = v[ls];
        maxPos = pos[ls] - L;
      } else if (gCount[ng] > 0 && !(ng === g && c === 1)) {
        const nb = gBase[ng], ncap = gCap[ng];
        const ls = nb + ((gHead[ng] - nb - gCount[ng] + 1 + ncap) % ncap);
        const lead = pos[ls] + len;
        gap = lead - pos[slot] - L;
        vl = v[ls];
        maxPos = lead - L;
      }
      const a = idmAccel(v[slot], vl, gap, v0, { T: 1.5 * gapMul });
      let vv = Math.max(0, v[slot] + a * dt);
      let p = pos[slot] + 0.5 * (v[slot] + vv) * dt;
      if (p > maxPos) p = Math.max(pos[slot], maxPos);
      vv = Math.min(vv, (p - pos[slot]) / dt);
      np[slot] = p;
      nv[slot] = vv;
    }
  }
  for (let g = 0; g < G; g++) { // apply
    const base = gBase[g], cap = gCap[g];
    for (let k = 0; k < gCount[g]; k++) {
      const slot = base + ((gHead[g] - base - k + cap) % cap);
      pos[slot] = np[slot];
      v[slot] = nv[slot];
    }
  }

  // pass 2: front vehicle crosses segment end -> rear of downstream group (or own group)
  for (let g = 0; g < G; g++) {
    if (gCount[g] === 0) continue;
    const s = (g / lanes) | 0, lane = g % lanes;
    const len = segs[s].lengthM;
    const slot = gHead[g];
    if (pos[slot] < len) continue;
    const nxt = segs[s].next.length ? segs[s].next[0] : s;
    const ng = nxt * lanes + lane;
    const over = pos[slot] - len;
    const own = ng === g;
    const room = own || gCount[ng] < gCap[ng];
    let ok = room;
    if (ok && gCount[ng] > 0 && !(own && gCount[g] === 1)) {
      const nb = gBase[ng], ncap = gCap[ng];
      const rear = nb + ((gHead[ng] - nb - gCount[ng] + 1 + ncap) % ncap);
      ok = pos[rear] - L >= over && !(own && rear === slot);
    }
    if (!ok) { pos[slot] = len; v[slot] = 0; continue; }
    const pv = v[slot];
    // pop
    state.active[slot] = 0;
    gHead[g] = gBase[g] + ((gHead[g] - gBase[g] - 1 + gCap[g]) % gCap[g]);
    gCount[g]--;
    // push at rear of destination
    const nb = gBase[ng], ncap = gCap[ng];
    const dst = gCount[ng] === 0
      ? gHead[ng]
      : nb + ((gHead[ng] - nb - gCount[ng] + ncap) % ncap);
    gCount[ng]++;
    state.seg[dst] = nxt;
    state.lane[dst] = lane;
    state.pos[dst] = over;
    state.v[dst] = pv;
    state.active[dst] = 1;
  }
}

export function positionAt(seg, posM) {
  const { merc, cum } = seg;
  const n = cum.length;
  if (posM <= 0) return [merc[0], merc[1]];
  if (posM >= cum[n - 1]) return [merc[2 * n - 2], merc[2 * n - 1]];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= posM) lo = mid; else hi = mid;
  }
  const t = (posM - cum[lo]) / (cum[hi] - cum[lo]);
  return [
    merc[2 * lo] + (merc[2 * hi] - merc[2 * lo]) * t,
    merc[2 * lo + 1] + (merc[2 * hi + 1] - merc[2 * lo + 1]) * t,
  ];
}
