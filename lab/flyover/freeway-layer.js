import * as THREE from '../lib/three/three.module.min.js';
import { liveUrl, speedColor } from '../freeway/app.js';

const ROAD_DATA = new URL('../../data/freeway/sections.json', import.meta.url);
const SNAPSHOT = new URL('../../data/freeway/live-snapshot.json', import.meta.url);
const LIVE_ENDPOINT = 'https://freeway-live.austenjuan4.workers.dev';
const REFRESH_MS = 60_000;
const MAX_LIVE_AGE_MS = 5 * REFRESH_MS;
const NO_SPEED = '#aab9cc';

async function getJson(url, signal, cache = 'default') {
  if (signal.aborted) throw signal.reason;
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, 8000);
  signal.addEventListener('abort', abort, { once: true });
  try {
    const response = await fetch(url, { signal: controller.signal, cache });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

function sampleSection(path, project, heightAt) {
  const points = [];
  let previous = null;
  for (const coordinate of path) {
    const p = project(...coordinate);
    if (!p.every(Number.isFinite)) { previous = null; points.push(null); continue; }
    const [x, z] = p;
    if (!previous) {
      const ground = heightAt(x, z);
      points.push(Number.isFinite(ground) ? [x, ground, z] : null);
      previous = p;
      continue;
    }
    const [ax, az] = previous;
    const length = Math.hypot(x - ax, z - az);
    if (length === 0) continue;
    const steps = Math.ceil(length / 125);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, px = ax + (x - ax) * t, pz = az + (z - az) * t;
      const ground = heightAt(px, pz);
      points.push(Number.isFinite(ground) ? [px, ground, pz] : null);
    }
    previous = p;
  }
  return points;
}

function roadGeometry(sections, project, heightAt) {
  const positions = [], indices = [], ranges = [];
  for (const section of sections) {
    if (!Array.isArray(section?.path) || section.path.length < 2) continue;
    const points = sampleSection(section.path, project, heightAt);
    const start = positions.length / 3;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p) continue;
      const prev = points[i - 1], next = points[i + 1];
      if (!prev && !next) continue;
      const a = prev ?? p, b = next ?? p;
      const dx = b[0] - a[0], dz = b[2] - a[2];
      const length = Math.hypot(dx, dz) || 1;
      const nx = -dz / length, nz = dx / length;
      const v = positions.length / 3;
      // Elevate above the coarse terrain. The right side of each travel
      // direction gives opposing speed colors distinct ribbons where paths meet.
      positions.push(p[0] + nx * 3, p[1] + 35, p[2] + nz * 3,
        p[0] + nx * 27, p[1] + 35, p[2] + nz * 27);
      if (prev) indices.push(v - 2, v - 1, v, v, v - 1, v + 1);
    }
    const end = positions.length / 3;
    if (end > start) ranges.push({ id: section.id, start, end });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(positions.length), 3));
  geometry.setIndex(indices);
  return { geometry, ranges };
}

function colorRoads(geometry, ranges, data) {
  const attribute = geometry.getAttribute('color');
  const color = new THREE.Color();
  for (const { id, start, end } of ranges) {
    const speed = data?.s?.[id]?.[0];
    color.set(Number.isFinite(speed) && speed > 0 ? speedColor(speed) : NO_SPEED);
    for (let i = start; i < end; i++) attribute.setXYZ(i, color.r, color.g, color.b);
  }
  attribute.needsUpdate = true;
}

function hasSpeeds(data) {
  return Boolean(data?.s && Object.values(data.s).some(entry => Number.isFinite(entry?.[0]) && entry[0] > 0));
}

function liveKind(data) {
  const age = Date.now() - Date.parse(data.t);
  return age >= -REFRESH_MS && age <= MAX_LIVE_AGE_MS ? 'live' : 'snapshot';
}

// A single terrain-aligned mesh, lazy I/O and no per-frame work when enabled.
export function createFreewayLayer({ scene, project, heightAt, onStatus = () => {} }) {
  let mesh, ranges = [], data, request, timer, visible = false, disposed = false;

  async function refresh() {
    const controller = request = new AbortController();
    const { signal } = controller;
    try {
      if (!mesh) {
        const source = await getJson(ROAD_DATA, signal);
        if (signal.aborted) return;
        const road = roadGeometry(source.sections ?? [], project, heightAt);
        ranges = road.ranges;
        if (!ranges.length) { road.geometry.dispose(); throw new Error('No covered freeway sections'); }
        const material = new THREE.MeshBasicMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          transparent: true,
          opacity: 0.88,
          toneMapped: false,
        });
        mesh = new THREE.Mesh(road.geometry, material);
        mesh.name = 'freeway-overlay';
        colorRoads(mesh.geometry, ranges, data);
        scene.add(mesh);
      }
      let kind;
      try {
        const latest = await getJson(liveUrl(LIVE_ENDPOINT), signal, 'no-store');
        if (!hasSpeeds(latest)) throw new Error('Empty speed data');
        data = latest;
        kind = liveKind(data);
      } catch {
        if (signal.aborted) return;
        if (!data) data = await getJson(SNAPSHOT, signal).catch(() => null);
        kind = hasSpeeds(data) ? 'snapshot' : 'network';
      }
      if (signal.aborted) return;
      colorRoads(mesh.geometry, ranges, data);
      onStatus({ kind, time: data?.t ?? '', sections: ranges.length });
    } catch {
      if (!signal.aborted) onStatus({ kind: 'unavailable', time: '', sections: 0 });
    } finally {
      if (request === controller) {
        request = null;
        if (visible && !disposed) timer = setTimeout(refresh, REFRESH_MS);
      }
    }
  }

  function setVisible(value) {
    if (disposed || value === visible) return;
    visible = value;
    if (mesh) mesh.visible = value;
    if (value) {
      onStatus({ kind: 'loading', time: '', sections: ranges.length });
      void refresh();
    } else {
      clearTimeout(timer);
      request?.abort();
      request = null;
    }
  }

  return {
    setVisible,
    dispose() {
      setVisible(false);
      disposed = true;
      if (!mesh) return;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
