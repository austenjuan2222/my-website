import { beginFlight, flightConfig, FLIGHT_KEYS, stepFlight } from '../flyover/manual-flight.js?v=20261215a';
import { compass } from './app.js?v=20261219-true-sky';

const ORIGIN_LON = 121;
const ORIGIN_LAT = 24;
const METERS_LON = 111320 * Math.cos(ORIGIN_LAT * Math.PI / 180);
const METERS_LAT = 110574;
const xFor = (lon) => (lon - ORIGIN_LON) * METERS_LON;
const zFor = (lat) => (ORIGIN_LAT - lat) * METERS_LAT;
const coordinatesOf = (x, z) => [ORIGIN_LON + x / METERS_LON, ORIGIN_LAT - z / METERS_LAT];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (degrees) => ((degrees % 360) + 360) % 360;
const toDegrees = (radians) => radians * 180 / Math.PI;
const actions = new Set(Object.values(FLIGHT_KEYS));
const bounds = { x0: xFor(118.02), x1: xFor(122.35), z0: zFor(26.52), z1: zFor(21.70) };
const config = { ...flightConfig(bounds, true), cruise: 65, clearance: 110 };

/** Run free flight on the same camera that draws the terrain, streets, and traffic. */
export function attachFreeFlight({ map, button, controls, status, allowStart = () => true, startOptions = () => undefined }) {
  const events = new AbortController();
  const options = { signal: events.signal };
  const heldKeys = new Set();
  const heldPointers = new Map();
  const heldActions = new Set();
  let flight = null;
  let launch = null;
  let frameId = 0;
  let lastFrame = null;
  let lastHud = -Infinity;
  let blurred = false;
  let paused = false;
  let viewPitch = 68;
  let clampToGround;

  const sampleHeight = (x, z) => {
    const elevation = map.queryTerrainElevation?.(coordinatesOf(x, z));
    return Number.isFinite(elevation) ? elevation : 0;
  };

  function clearControls() {
    heldKeys.clear();
    heldPointers.clear();
    for (const control of controls.querySelectorAll('.holding')) control.classList.remove('holding');
  }

  function flightCamera() {
    const { x, z, y, heading, bank, pitch } = flight;
    return map.calculateCameraOptionsFromCameraLngLatAltRotation(
      coordinatesOf(x, z), y, wrap(toDegrees(heading)),
      clamp(viewPitch - toDegrees(pitch) * 0.35, 35, map.getMaxPitch()), toDegrees(bank) * 0.35,
    );
  }

  function applyCamera(camera = flightCamera()) {
    map.jumpTo(camera, { taiwanFreeFlight: true });
  }

  function showStatus() {
    const bearing = wrap(Math.round(toDegrees(flight.heading)));
    const heading = String(bearing).padStart(3, '0');
    const boundary = flight.blocked ? ' · 已到圖資邊界，請轉向' : '';
    status.textContent = `航向 ${compass(bearing)} ${heading}° · 海拔 ${Math.round(flight.y).toLocaleString('zh-TW')} m · ${Math.round(flight.speed * 3.6)} km/h${boundary}`;
  }

  function step(now) {
    if (!flight) return;
    frameId = requestAnimationFrame(step);
    if (document.hidden || blurred || paused) {
      lastFrame = null;
      return;
    }
    lastFrame ??= now;
    const elapsed = now - lastFrame;
    if (elapsed < 32) return;
    lastFrame = now;
    heldActions.clear();
    for (const key of heldKeys) heldActions.add(FLIGHT_KEYS[key]);
    for (const pointer of heldPointers.values()) {
      heldActions.add(pointer.control.dataset.flight);
      pointer.sampled = true;
    }
    stepFlight(flight, heldActions, Math.min(0.1, elapsed / 1000), config, sampleHeight);
    applyCamera();
    if (now - lastHud >= 250) {
      showStatus();
      lastHud = now;
    }
  }

  function start({ center, heading, altitude, pitch } = {}) {
    if (flight || !allowStart() || typeof map.calculateCameraOptionsFromCameraLngLatAltRotation !== 'function') return false;
    const current = map.getCenter();
    const lon = center?.[0] ?? current.lng, lat = center?.[1] ?? current.lat;
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Number.isFinite(current.lng) || !Number.isFinite(current.lat)) return false;
    const x = clamp(xFor(wrap(lon + 180) - 180), config.x0, config.x1);
    const z = clamp(zFor(lat), config.z0, config.z1);
    const bearing = Number.isFinite(heading) ? heading : map.getBearing();
    const startAltitude = Number.isFinite(altitude) ? altitude : sampleHeight(x, z) + (map.getZoom() >= 15 ? 290 : 420);
    viewPitch = Number.isFinite(pitch) ? pitch : 68;
    launch = { position: { x, y: startAltitude, z }, heading: wrap(Number.isFinite(bearing) ? bearing : 0) * Math.PI / 180 };
    flight = beginFlight(launch.position, launch.heading, config, sampleHeight);
    // Flight owns the camera elevation; terrain tiles must not recenter it.
    clampToGround = map.getCenterClampedToGround();
    map.setCenterClampedToGround(false);
    launch.camera = flightCamera();
    blurred = false;
    lastFrame = null;
    lastHud = -Infinity;
    button.setAttribute('aria-pressed', 'true');
    controls.hidden = false;
    applyCamera(launch.camera);
    showStatus();
    frameId = requestAnimationFrame(step);
    return true;
  }

  function stop() {
    if (!flight) return;
    flight = null;
    launch = null;
    map.setCenterClampedToGround(clampToGround);
    cancelAnimationFrame(frameId);
    clearControls();
    button.setAttribute('aria-pressed', 'false');
    controls.hidden = true;
    status.textContent = '';
  }

  function reset() {
    if (!flight || paused) return;
    clearControls();
    lastFrame = null;
    flight = beginFlight(launch.position, launch.heading, config, sampleHeight);
    applyCamera(launch.camera);
    showStatus();
  }

  function onMapMove(event) {
    // 手動拖曳、縮放、或選擇路段時，將控制權還給地圖。
    if (!event.taiwanFreeFlight) stop();
  }

  function tapControl(action) {
    stepFlight(flight, new Set([action]), 0.12, config, sampleHeight);
    applyCamera();
    showStatus();
  }

  function releasePointer(event) {
    const pointer = heldPointers.get(event.pointerId);
    if (!pointer) return;
    heldPointers.delete(event.pointerId);
    const { control, sampled } = pointer;
    if (![...heldPointers.values()].some(pointer => pointer.control === control)) control.classList.remove('holding');
    if (!sampled && event.type === 'pointerup' && flight && !paused) tapControl(control.dataset.flight);
  }

  button.setAttribute('aria-pressed', 'false');
  controls.hidden = true;
  button.addEventListener('click', () => flight ? stop() : start(startOptions()), options);
  controls.addEventListener('pointerdown', (event) => {
    const control = event.target.closest('[data-flight]');
    if (!flight || paused || event.button !== 0 || !actions.has(control?.dataset.flight)) return;
    heldPointers.set(event.pointerId, { control, sampled: false });
    control.setPointerCapture(event.pointerId);
    control.classList.add('holding');
  }, options);
  for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture']) controls.addEventListener(kind, releasePointer, options);
  controls.addEventListener('click', (event) => {
    const action = event.target.closest('[data-flight]')?.dataset.flight;
    if (!flight || paused || event.detail !== 0 || !actions.has(action)) return;
    tapControl(action);
  }, options);
  // MapLibre 的鍵盤手勢在 canvas 上處理，飛行時先攔截方向鍵。
  document.addEventListener('keydown', (event) => {
    if (!flight || paused || event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(FLIGHT_KEYS, event.code)) return;
    if (event.target.closest?.('input, select, textarea, [contenteditable]:not([contenteditable="false"])')) return;
    event.preventDefault();
    event.stopPropagation();
    heldKeys.add(event.code);
  }, { ...options, capture: true });
  document.addEventListener('keyup', (event) => heldKeys.delete(event.code), options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearControls(); }, options);
  window.addEventListener('blur', () => { blurred = true; clearControls(); }, options);
  window.addEventListener('focus', () => { blurred = false; }, options);
  map.on('movestart', onMapMove);

  return {
    start, stop, reset,
    pause(value) { paused = value; clearControls(); lastFrame = null; },
    get active() { return flight !== null; },
    destroy() { stop(); events.abort(); map.off('movestart', onMapMove); },
  };
}
