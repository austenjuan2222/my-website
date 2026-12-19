import { equatorialToHorizontal, precessJ2000, starColor } from './astronomy.js';
import { STAR_CATALOG } from './star-catalog.js';

const RAD = Math.PI / 180;
const DEFAULT_FOV = 2 * Math.atan(1 / 3) / RAD;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const MAX_CANVAS_PIXELS = 3_000_000;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smoothstep = (low, high, value) => {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Project an ENU direction to CSS pixels using the map's perspective camera. */
export function createStarProjection(width, height, { pitch = 0, bearing = 0, roll = 0, fov = DEFAULT_FOV, padding = {} } = {}) {
  const focal = height / (2 * Math.tan(fov * RAD / 2));
  const cx = clamp((width + (padding.left ?? 0) - (padding.right ?? 0)) / 2, 0, width);
  const cy = clamp((height + (padding.top ?? 0) - (padding.bottom ?? 0)) / 2, 0, height);
  const sb = Math.sin(bearing * RAD), cb = Math.cos(bearing * RAD);
  const sp = Math.sin(pitch * RAD), cp = Math.cos(pitch * RAD);
  const sr = Math.sin(roll * RAD), cr = Math.cos(roll * RAD);
  return (east, north, up) => {
    const heading = east * sb + north * cb;
    const depth = heading * sp - up * cp;
    if (depth <= 0.001) return null;
    const right = east * cb - north * sb;
    const vertical = heading * cp + up * sp;
    const scale = focal / depth;
    // MapLibre rotates by negative roll before transforming to screen pixels.
    return [cx + (right * cr - vertical * sr) * scale, cy - (right * sr + vertical * cr) * scale];
  };
}

function visibility(weather) {
  if (weather.skyReady === false) return 0;
  const { cloudLow = 0, cloudMid = 0, cloudHigh = 0, precip = 0, visibility: range = 24000 } = weather;
  const percent = (n) => clamp(n / 100, 0, 1);
  const cloud = (1 - percent(cloudLow)) * (1 - 0.85 * percent(cloudMid)) * (1 - 0.6 * percent(cloudHigh));
  const clearAir = smoothstep(500, 14000, range);
  const dark = 1 - smoothstep(-18, -6, weather.sun?.altitudeDeg ?? 30);
  return cloud * clearAir * dark * (1 - clamp(precip / 5, 0, 1));
}

/** The canvas is behind the MapLibre canvas, so opaque terrain masks the stars. */
export function createTerrainStars(map, canvas, getWeather) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const stars = STAR_CATALOG.map(([, ra, dec, magnitude, bv]) => {
    const flux = 10 ** (-0.4 * magnitude);
    const rgb = starColor(bv).map((c) => Math.round(c * 255));
    return {
      ra, dec, color: `rgb(${rgb.join(',')})`,
      radius: 0.62 + 1.22 * flux ** 0.2,
      alpha: Math.min(1, 0.23 + 1.02 * flux ** 0.37),
    };
  });
  let epochDay = NaN;
  let observer = null;
  let visible = [];
  let projectionKey = '';

  function updateDirections(date, lat, lng) {
    const minute = Math.floor(date.getTime() / MINUTE_MS);
    const day = Math.floor(date.getTime() / DAY_MS);
    if (observer?.minute === minute && Math.abs(lat - observer.lat) < 0.04 && Math.abs(lng - observer.lng) < 0.04) return;
    if (epochDay !== day) {
      epochDay = day;
      for (const star of stars) star.epoch = precessJ2000(star.ra, star.dec, date);
    }

    observer = { minute, lat, lng };
    visible = [];
    for (const star of stars) {
      const { epoch, color, radius, alpha } = star;
      const { direction, geometricAltitudeDeg } = equatorialToHorizontal(epoch.raDeg, epoch.decDeg, date, lat, lng);
      if (geometricAltitudeDeg <= 0) continue;
      const extinction = Math.exp(-0.05 / Math.max(direction[2], 0.033));
      visible.push({ direction, color, radius, alpha: alpha * extinction });
    }
    projectionKey = '';
  }

  return function draw() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 1.75, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
    const pixelWidth = Math.max(1, Math.floor(width * dpr)), pixelHeight = Math.max(1, Math.floor(height * dpr));
    const weather = getWeather();
    const alpha = visibility(weather);
    const camera = {
      pitch: map.getPitch(), bearing: map.getBearing(), roll: map.getRoll?.() ?? 0,
      fov: map.getVerticalFieldOfView?.() ?? DEFAULT_FOV, padding: map.getPadding?.() ?? {},
    };
    if (alpha > 0.015) {
      const { lat, lng } = weather.observer ?? map.getCenter();
      const supplied = weather.date instanceof Date ? weather.date.getTime() : NaN;
      updateDirections(Number.isFinite(supplied) ? weather.date : new Date(), lat, lng);
    }
    const key = JSON.stringify([width, height, pixelWidth, pixelHeight, alpha, camera]);
    if (key === projectionKey) return;
    projectionKey = key;

    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (alpha <= 0.015) return;

    const project = createStarProjection(width, height, camera);
    for (const star of visible) {
      const intensity = alpha * star.alpha;
      if (intensity < 0.035) continue;
      const point = project(...star.direction);
      if (!point) continue;
      const [x, y] = point;
      if (x < 0 || x > width || y < 0 || y > height) continue;
      ctx.fillStyle = star.color;
      ctx.globalAlpha = intensity;
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
}
