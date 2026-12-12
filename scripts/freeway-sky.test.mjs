import assert from 'node:assert/strict';
import { sunPosition, sunsetTime, glowIndex, weatherFactor, hazeFromPm25 } from '../lab/freeway/sky-core.js';

const TAIPEI = { lat: 25.05, lon: 121.53 };
// 台灣時間（UTC+8）小時數
const twHour = (d) => {
  const t = new Date(d.getTime() + 8 * 3600e3);
  return t.getUTCHours() + t.getUTCMinutes() / 60;
};

// sunPosition：正午（台北 12:00 CST = 04:00Z）太陽高度約 41°
{
  const p = sunPosition(new Date('2026-12-21T04:00:00Z'), TAIPEI.lat, TAIPEI.lon);
  assert.ok(p.altitudeDeg > 40 && p.altitudeDeg < 43, `正午高度 ${p.altitudeDeg}`);
  assert.ok(Math.abs(p.azimuthDeg - 180) < 3, `正午方位 ${p.azimuthDeg}`);
}

// sunPosition：午夜太陽在地平線下
{
  const p = sunPosition(new Date('2026-12-21T16:00:00Z'), TAIPEI.lat, TAIPEI.lon);
  assert.ok(p.altitudeDeg < 0, `午夜高度 ${p.altitudeDeg}`);
}

// sunsetTime：台北 2026-12-21 日落介於 17:00–17:20（台灣時間）
const sunset = sunsetTime(new Date('2026-12-21T04:00:00Z'), TAIPEI.lat, TAIPEI.lon);
assert.ok(sunset instanceof Date);
const sh = twHour(sunset);
assert.ok(sh >= 17 && sh < 17.333, `日落台灣時間 ${sh}`);

// 日落時方位西偏南，約 244°
const atSet = sunPosition(sunset, TAIPEI.lat, TAIPEI.lon);
assert.ok(Math.abs(atSet.altitudeDeg) < 0.2, `日落高度 ${atSet.altitudeDeg}`);
assert.ok(atSet.azimuthDeg > 240 && atSet.azimuthDeg < 250, `日落方位 ${atSet.azimuthDeg}`);

// glowIndex
const clear = { cloudLow: 0, cloudMid: 0, cloudHigh: 0, pm25: 0, precip: 0 };
{
  const g = glowIndex(clear);
  assert.equal(g.score, 30);
  assert.equal(g.label, '普通');
}
{
  const g = glowIndex({ ...clear, precip: 0.6 });
  assert.deepEqual(g, { score: 0, label: '看不到' });
}
{
  const g = glowIndex({ ...clear, cloudMid: 40, pm25: 25 });
  assert.equal(g.score, 70);
  assert.equal(g.label, '很美');
}
{
  const g = glowIndex({ ...clear, cloudMid: 40, cloudLow: 80, pm25: 25 });
  assert.equal(g.score, 30);
  assert.equal(g.label, '普通');
}
{
  const g = glowIndex({ ...clear, cloudMid: 40, pm25: 60 });
  assert.equal(g.score, 45);
  assert.equal(g.label, '不錯');
}
// 中＋高雲合計 30–70% 的邊界
assert.equal(glowIndex({ ...clear, cloudMid: 29 }).score, 30);
assert.equal(glowIndex({ ...clear, cloudMid: 30 }).score, 60);
assert.equal(glowIndex({ ...clear, cloudHigh: 35, cloudMid: 35 }).score, 60);
assert.equal(glowIndex({ ...clear, cloudMid: 70 }).score, 60);
assert.equal(glowIndex({ ...clear, cloudMid: 71 }).score, 30);
// PM2.5 15–35 的邊界
assert.equal(glowIndex({ ...clear, pm25: 14 }).score, 30);
assert.equal(glowIndex({ ...clear, pm25: 15 }).score, 40);
assert.equal(glowIndex({ ...clear, pm25: 35 }).score, 40);
assert.equal(glowIndex({ ...clear, pm25: 36 }).score, 30);
// 分數夾在 0..100
{
  const g = glowIndex({ ...clear, cloudLow: 100 });
  assert.ok(g.score >= 0 && g.score <= 100);
}

// weatherFactor
assert.deepEqual(weatherFactor({ precip: 0, visibility: 20000 }), { speedMul: 1, gapMul: 1 });
assert.deepEqual(weatherFactor({ precip: 4.9, visibility: 20000 }), { speedMul: 1, gapMul: 1 });
assert.deepEqual(weatherFactor({ precip: 5, visibility: 20000 }), { speedMul: 0.8, gapMul: 1.4 });
assert.equal(weatherFactor({ precip: 0, visibility: 999 }).speedMul, 0.7);
assert.equal(weatherFactor({ precip: 0, visibility: 1000 }).speedMul, 1);
assert.deepEqual(weatherFactor({ precip: 5, visibility: 500 }), { speedMul: 0.7, gapMul: 1.4 });

// hazeFromPm25
assert.equal(hazeFromPm25(0), 0);
assert.equal(hazeFromPm25(-5), 0);
assert.equal(hazeFromPm25(37.5), 0.5);
assert.equal(hazeFromPm25(75), 1);
assert.equal(hazeFromPm25(200), 1);
assert.ok(hazeFromPm25(20) < hazeFromPm25(40));

// Astronomy conventions: J2000 sidereal time, east-positive longitude and ENU axes.
const { localSiderealDegrees, precessJ2000, equatorialToHorizontal, moonState } = await import('../lab/freeway/sky-core.js');
const { STAR_CATALOG } = await import('../lab/freeway/star-catalog.js');
const close = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
const epoch = new Date('2000-01-01T12:00:00Z');
close(localSiderealDegrees(epoch, 0), 280.46061837);
close(localSiderealDegrees(epoch, 90), 10.46061837);
const lst = localSiderealDegrees(epoch, TAIPEI.lon);
const zenith = equatorialToHorizontal(lst, TAIPEI.lat, epoch, TAIPEI.lat, TAIPEI.lon);
close(zenith.geometricAltitudeDeg, 90);
const east = equatorialToHorizontal(lst + 90, 0, epoch, 0, TAIPEI.lon);
close(east.azimuthDeg, 90); close(east.geometricAltitudeDeg, 0);
const west = equatorialToHorizontal(lst - 90, 0, epoch, 0, TAIPEI.lon);
close(west.azimuthDeg, 270);
const northPole = equatorialToHorizontal(0, 90, epoch, TAIPEI.lat, TAIPEI.lon);
close(northPole.geometricAltitudeDeg, TAIPEI.lat); close(northPole.azimuthDeg, 0);
const nadir = equatorialToHorizontal(lst + 180, -TAIPEI.lat, epoch, TAIPEI.lat, TAIPEI.lon);
close(nadir.geometricAltitudeDeg, -90);
for (const p of [zenith, east, west, northPole, nadir]) close(Math.hypot(...p.direction), 1);
// A solar hour rotates the celestial sphere ~15.041 degrees, not 15 civil degrees.
const hourLater = new Date(epoch.getTime() + 3600000);
close((localSiderealDegrees(hourLater, 0) - localSiderealDegrees(epoch, 0) + 360) % 360, 15.04106864, 1e-7);
// Meeus ch.21 precession example, without catalog proper motion.
const precessed = precessJ2000(41.054063, 49.22775, new Date('2028-11-13T04:33:36Z'));
close(precessed.raDeg, 41.54721437, 1e-6); close(precessed.decDeg, 49.34848311, 1e-6);
assert.deepEqual(precessJ2000(120, -35, epoch), { raDeg: 120, decDeg: -35 });
assert.equal(STAR_CATALOG.length, 1627);
assert.equal(new Set(STAR_CATALOG.map(row => row[0])).size, STAR_CATALOG.length);
assert.ok(STAR_CATALOG.every(([, ra, dec, mag]) => Number.isFinite(ra) && Math.abs(dec) <= 90 && mag <= 5));
const sirius = STAR_CATALOG.find(([hip]) => hip === 32349);
assert.ok(sirius && sirius[3] < -1.4 && Math.abs(sirius[1] - 101.287) < 0.01);
// Published lunar phase dates (UTC); allow several hours around syzygy.
const newMoon = moonState(new Date('2026-12-09T00:52:00Z'), TAIPEI.lat, TAIPEI.lon);
const fullMoon = moonState(new Date('2026-12-24T01:28:00Z'), TAIPEI.lat, TAIPEI.lon);
assert.ok(newMoon.fraction < 0.01);
assert.ok(fullMoon.fraction > 0.99);
assert.equal(fullMoon.moonlight, 0, 'a full Moon below the horizon must not illuminate this observer');
const visibleFull = moonState(new Date('2026-12-23T16:00:00Z'), TAIPEI.lat, TAIPEI.lon);
assert.ok(visibleFull.moonlight > 0.5);
assert.ok(visibleFull.angularRadius > 0.004 && visibleFull.angularRadius < 0.0051);
assert.ok(visibleFull.distanceKm > 350000 && visibleFull.distanceKm < 410000);
close(Math.hypot(...visibleFull.direction), 1);
close(Math.hypot(...visibleFull.sunDirection), 1);

// Independent JPL Horizons refracted/topocentric coordinates, redistributed in
// SunCalc test/fixtures.json at e74c269603dc232d0b3c9d0b4cabe9d75be35c25 (BSD-2-Clause).
// The 0.25 degree allowance covers atmosphere-model differences near the horizon.
for (const [iso, lat, lon, az, alt] of [
  ['2026-12-24T18:00:00Z', 31.22222, 121.45806, 259.030017, 70.966573],
  ['2026-06-21T12:00:00Z', 31.22222, 121.45806, 234.889866, 42.893912],
  ['2026-12-24T12:00:00Z', -37.814, 144.96332, 38.179066, 13.570147],
  ['2026-12-24T00:00:00Z', 78.22334, 15.64689, 199.093199, 37.803562],
]) {
  const actual = moonState(new Date(iso), lat, lon);
  close(actual.azimuthDeg, az, 0.25); close(actual.altitudeDeg, alt, 0.25);
}
const janFull = moonState(new Date('2026-01-03T12:00:00Z'), TAIPEI.lat, TAIPEI.lon);
close(janFull.fraction, 0.9985531, 0.005);
close(janFull.distanceKm, 362526.8863034322, 100);
