// ENU axes: x east, y north, z up. Angles are degrees unless noted.
import { getMoonPosition, getMoonIllumination, getPosition } from './vendor/suncalc.js';

const RAD = Math.PI / 180;
const DAY = 86400000;
const J2000 = Date.UTC(2000, 0, 1, 12);
const wrap = x => ((x % 360) + 360) % 360;

export function localSiderealDegrees(date, longitude) {
  const d = (date.getTime() - J2000) / DAY;
  const t = d / 36525;
  return wrap(280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - t * t * t / 38710000 + longitude);
}

// IAU 1976 precession (Meeus ch. 21), from catalog epoch J2000 to date.
// shortcut: catalog proper motion/nutation omitted; revisit for sub-arcminute astrometry.
export function precessJ2000(raDeg, decDeg, date) {
  const t = (date.getTime() - J2000) / DAY / 36525;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * RAD / 3600;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * RAD / 3600;
  const theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * RAD / 3600;
  const a = raDeg * RAD + zeta, d = decDeg * RAD;
  const A = Math.cos(d) * Math.sin(a);
  const B = Math.cos(theta) * Math.cos(d) * Math.cos(a) - Math.sin(theta) * Math.sin(d);
  const C = Math.sin(theta) * Math.cos(d) * Math.cos(a) + Math.cos(theta) * Math.sin(d);
  return { raDeg: wrap((Math.atan2(A, B) + z) / RAD), decDeg: Math.asin(Math.max(-1, Math.min(1, C))) / RAD };
}

export function horizontalDirection(altitudeDeg, azimuthDeg) {
  const a = altitudeDeg * RAD, z = azimuthDeg * RAD;
  return [Math.sin(z) * Math.cos(a), Math.cos(z) * Math.cos(a), Math.sin(a)];
}

// Input RA/Dec are equator/equinox of date. Catalog users precess J2000 first.
export function equatorialToHorizontal(raDeg, decDeg, date, latitude, longitude) {
  const h = (localSiderealDegrees(date, longitude) - raDeg) * RAD;
  const p = latitude * RAD, d = decDeg * RAD;
  const east = -Math.cos(d) * Math.sin(h);
  const north = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.cos(h) * Math.sin(p);
  const up = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(h) * Math.cos(p);
  const geometricAltitudeDeg = Math.asin(Math.max(-1, Math.min(1, up))) / RAD;
  // Bennett refraction above the horizon; hide stars below it in the renderer.
  const refraction = geometricAltitudeDeg >= 0 ? 1.02 / Math.tan((geometricAltitudeDeg + 10.3 / (geometricAltitudeDeg + 5.11)) * RAD) / 60 : 0;
  const altitudeDeg = geometricAltitudeDeg + refraction;
  const azimuthDeg = wrap(Math.atan2(east, north) / RAD);
  return { altitudeDeg, geometricAltitudeDeg, azimuthDeg, direction: horizontalDirection(altitudeDeg, azimuthDeg) };
}

export function moonState(date, latitude, longitude) {
  const position = getMoonPosition(date, latitude, longitude);
  const illumination = getMoonIllumination(date);
  const sun = getPosition(date, latitude, longitude);
  const altitudeDeg = position.altitude;
  return {
    altitudeDeg, azimuthDeg: position.azimuth, distanceKm: position.distance,
    direction: horizontalDirection(altitudeDeg, position.azimuth),
    sunDirection: horizontalDirection(sun.altitude, sun.azimuth),
    angularRadius: Math.atan(1737.4 / position.distance),
    fraction: illumination.fraction, phase: illumination.phase,
    // Approximate visual moonlight, not calibrated surface illuminance.
    moonlight: Math.max(0, Math.sin(altitudeDeg * RAD)) * illumination.fraction ** 2,
  };
}

export function starColor(bv) {
  if (bv == null || bv === '') return [1, 1, 1];
  const colorIndex = Number(bv);
  if (!Number.isFinite(colorIndex)) return [1, 1, 1];
  // Ballesteros B-V temperature, then a blackbody RGB approximation.
  const b = Math.max(-0.4, Math.min(2, colorIndex));
  const temperature = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62)) / 100;
  const r = temperature <= 66 ? 255 : 329.698727446 * (temperature - 60) ** -0.1332047592;
  const g = temperature <= 66 ? 99.4708025861 * Math.log(temperature) - 161.1195681661 : 288.1221695283 * (temperature - 60) ** -0.0755148492;
  const blue = temperature >= 66 ? 255 : temperature <= 19 ? 0 : 138.5177312231 * Math.log(temperature - 10) - 305.0447927307;
  return [r, g, blue].map(c => Math.max(0, Math.min(1, c / 255)));
}
