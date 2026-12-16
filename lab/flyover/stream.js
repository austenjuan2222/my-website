import * as THREE from 'three';
import { stitchGeometry } from './terrain-lod.js?v=20261214-taiwan-v1';

const ROOT = 'data/taiwan/pilot-v1/';
const COLS = 10, ROWS = 7;

export async function readPilot(root = ROOT) {
  const response = await fetch(root + 'index.json');
  if (!response.ok) throw new Error('找不到試飛區索引，請返回環線');
  return { ...await response.json(), root };
}

// Keep the coarse grid's exact indexed boundary at every LOD. Collapse odd
// boundary vertices onto the previous even sample, including at corners.
function stitch(geometry, coarse, w, h, ratio) {
  geometry.setAttribute('coarseHeight', new THREE.BufferAttribute(stitchGeometry(geometry, coarse, w, h, ratio), 1));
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
  const cols = index.cols || COLS, rows = index.rows || ROWS;
  const ratio = index.detailRatio || 2;
  const dx = (inner.w - 1) / cols, dz = (inner.h - 1) / rows;
  const tiles = [];
  material.defines = { PILOT: 1 };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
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
  const limit = mobile ? 5 : 16;
  let loading = 0, nextCheck = 0;
  let queue = [];
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4();

  // A temporary outage must not permanently exhaust retries for this flight.
  // Keep the parent visible and retry only after connectivity returns.
  addEventListener('online', () => {
    for (const tile of tiles) {
      tile.tries = 0;
      tile.retry = 0;
    }
    nextCheck = 0;
  });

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
      loadHeight(index.root + entry.height, signal),
      photo(index.root + imageFile, signal, material.uniforms.uMap.value.anisotropy),
    ]);
    const [hm, map] = pair.map(result => result.value);
    try {
      if (signal.aborted) return;
      if (!map || hm?.w !== dx * ratio + 1 || hm.h !== dz * ratio + 1) {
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
      stitch(fine, tile.coarse, hm.w, hm.h, ratio);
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
    queue = tiles.filter(t => t.score < (index.detailDistance || 4900))
      .sort((a, b) => a.score - b.score).slice(0, limit);
    for (const t of tiles) if (t.controller && !queue.includes(t)) t.controller.abort();
    const pending = queue.filter(t => !active.has(t) && t.tries < 2);
    for (const t of pending) {
      if (loading >= (mobile ? 2 : 3)) break;
      if (!t.controller && now >= t.retry) load(t);
    }
    const state = document.body.dataset;
    state.streamPending = String(pending.length + [...active].filter(t => t.mesh.material.uniforms.uFade.value < 1).length);
    state.streamActive = String(active.size);
    state.streamFailed = String(tiles.filter(t => t.tries >= 2).length);
  };
}
