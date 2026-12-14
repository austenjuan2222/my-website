import * as THREE from 'three';

const ROOT = 'data/taiwan/pilot-v1/';
const COLS = 10, ROWS = 7;

export async function readPilot() {
  const response = await fetch(ROOT + 'index.json');
  if (!response.ok) throw new Error('找不到試飛區索引，請返回環線');
  return { ...await response.json(), root: ROOT };
}

// Keep the coarse grid's exact indexed boundary at every LOD. Collapse odd
// boundary vertices onto the previous even sample, including at corners.
function stitch(geometry, coarse, w, h) {
  const indices = geometry.index.array;
  // Flip the final diagonal so collapsing both edges at the SE corner
  // leaves two triangles instead of one vertical sliver and a T-junction.
  const end = w * h - 1;
  indices.set([end - w - 1, end - 1, end, end - w - 1, end, end - w], indices.length - 6);
  for (let i = 0; i < indices.length; i++) {
    const c = indices[i] % w, r = Math.floor(indices[i] / w);
    if ((c === 0 || c === w - 1) && r % 2) indices[i] -= w;
    if ((r === 0 || r === h - 1) && c % 2) indices[i]--;
  }

  // At fade=0 the child must match the parent's triangular surface, including
  // cell centres on the NE–SW diagonal (bilinear sampling would pop there).
  const heights = new Float32Array(w * h);
  const parent = coarse.attributes.position;
  const stride = (w + 1) / 2;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const a = Math.floor(r / 2) * stride + Math.ceil(c / 2);
    const b = Math.ceil(r / 2) * stride + Math.floor(c / 2);
    // Interpolating between float32 bounds can shift a shared vertex one
    // ULP. Copy the parent's exact XYZ where the two lattices coincide.
    if (a === b) geometry.attributes.position.copyAt(r * w + c, parent, a);
    heights[r * w + c] = (parent.getY(a) + parent.getY(b)) / 2;
  }
  geometry.setAttribute('coarseHeight', new THREE.BufferAttribute(heights, 1));
}

async function photo(url, signal, anisotropy) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(response.status);
  const image = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY' });
  const map = new THREE.Texture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.needsUpdate = true;
  return map;
}

function releaseMap(map) {
  map.dispose();
  map.image.close();
}

export function streamTerrain({ index, inner, scene, material, gridGeometry, normalTexture, loadHeight, mobile }) {
  const dx = (inner.w - 1) / COLS, dz = (inner.h - 1) / ROWS;
  const tiles = [];
  material.defines = { PILOT: 1 };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const coarse = gridGeometry(inner, c * dx, (c + 1) * dx, r * dz, (r + 1) * dz, 1, false);
    const mesh = new THREE.Mesh(coarse, material);
    scene.add(mesh);
    const entry = index.tiles.find(t => t.c === c && t.r === r);
    if (!entry) continue;
    coarse.computeBoundingBox();
    const box = coarse.boundingBox;
    tiles.push({ entry, mesh, coarse, box, tries: 0, retry: 0, touched: 0 });
  }
  const active = new Set();
  const limit = mobile ? 4 : 8;
  let loading = 0, nextCheck = 0;
  let queue = [];
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4();

  function evict(tile) {
    tile.mesh.geometry.dispose();
    releaseMap(tile.mesh.material.uniforms.uDetail.value);
    tile.mesh.material.uniforms.uDetailNormal.value.dispose();
    tile.mesh.material.dispose();
    tile.mesh.geometry = tile.coarse;
    tile.mesh.material = material;
    active.delete(tile);
  }

  // Two jobs, each with one height and one image request. Neither half is
  // published until both decode, and stale work cannot displace a visible tile.
  async function load(tile) {
    loading++;
    const controller = tile.controller = new AbortController();
    const { signal } = controller;
    const { entry, mesh, box } = tile;
    const imageFile = mobile && entry.mobileMap ? entry.mobileMap : entry.map;
    const pair = await Promise.allSettled([
      loadHeight(ROOT + entry.height, signal),
      photo(ROOT + imageFile, signal, material.uniforms.uMap.value.anisotropy),
    ]);
    const [hm, map] = pair.map(result => result.value);
    try {
      if (signal.aborted) return;
      if (!map || hm?.w !== dx * 2 + 1 || hm.h !== dz * 2 + 1) {
        tile.tries++;
        tile.retry = performance.now() + 900;
        return;
      }
      if (active.size >= limit) {
        const victim = [...active].filter(t => !queue.includes(t)).sort((a, b) => a.touched - b.touched)[0];
        if (!victim) return;
        evict(victim);
      }
      const grid = { ...hm, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z };
      const fine = gridGeometry(grid, 0, hm.w - 1, 0, hm.h - 1, 1, false);
      stitch(fine, tile.coarse, hm.w, hm.h);
      // Reuse global lighting, normal and imagery samplers. Cloning uniforms
      // here would duplicate textures and disconnect the weather controls.
      const detail = new THREE.ShaderMaterial({
        defines: { PILOT: 1, DETAIL: 1 },
        uniforms: {
          ...material.uniforms,
          uDetail: { value: map }, uDetailNormal: { value: normalTexture(grid) }, uFade: { value: 0 },
        },
        vertexShader: material.vertexShader, fragmentShader: material.fragmentShader,
      });
      mesh.geometry = fine;
      mesh.material = detail;
      tile.touched = performance.now();
      active.add(tile);
    } finally {
      if (map && !active.has(tile)) releaseMap(map);
      tile.controller = null;
      loading--;
      nextCheck = 0;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) for (const t of tiles) t.controller?.abort();
    nextCheck = 0;
  });

  return (camera, future, now, dt) => {
    for (const t of active) {
      const fade = t.mesh.material.uniforms.uFade;
      fade.value = Math.min(1, fade.value + dt * 2);
    }
    if (now < nextCheck) return;
    nextCheck = now + 150;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const t of tiles) {
      const dist = t.box.distanceToPoint(camera.position);
      const visible = frustum.intersectsBox(t.box);
      const ahead = t.box.distanceToPoint(future);
      t.score = Math.min(visible ? dist : Infinity, ahead + 1500);
      if (visible && active.has(t)) t.touched = now;
    }
    queue = tiles.filter(t => t.score < 4900)
      .sort((a, b) => a.score - b.score).slice(0, limit);
    for (const t of tiles) if (t.controller && !queue.includes(t)) t.controller.abort();
    const pending = queue.filter(t => !active.has(t) && t.tries < 2);
    for (const t of pending) {
      if (loading >= 2) break;
      if (!t.controller && now >= t.retry) load(t);
    }
    const state = document.body.dataset;
    state.streamPending = String(pending.length + [...active].filter(t => t.mesh.material.uniforms.uFade.value < 1).length);
    state.streamActive = String(active.size);
    state.streamFailed = String(tiles.filter(t => t.tries >= 2).length);
  };
}
