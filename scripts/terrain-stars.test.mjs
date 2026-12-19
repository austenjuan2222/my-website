import test from 'node:test';
import assert from 'node:assert/strict';
import { equatorialToHorizontal, precessJ2000 } from '../lab/freeway/astronomy.js';
import { STAR_CATALOG } from '../lab/freeway/star-catalog.js';
import { createStarProjection, createTerrainStars } from '../lab/freeway/terrain-stars.js';

const closeTo = (point, expected) => {
  assert.ok(point);
  for (let i = 0; i < 2; i++) assert.ok(Math.abs(point[i] - expected[i]) < 0.0001, `${point} vs ${expected}`);
};

test('projects horizon directions with vertical FOV, bearing, and padding', () => {
  const project = createStarProjection(900, 600, { bearing: 90, pitch: 90, fov: 90, padding: { top: 20, right: 40 } });
  closeTo(project(1, 0, 0), [430, 310]);
  closeTo(project(1, 0, 1), [430, 10]);
  assert.equal(project(-1, 0, 0), null);
});

test('camera roll rotates the projected sky and pitch changes the horizon', () => {
  const rolled = createStarProjection(900, 600, { pitch: 90, roll: 90 });
  closeTo(rolled(1 / 9, 1, 0), [450, 200]);

  const down = createStarProjection(900, 600, { pitch: 60 });
  const aboveCenter = down(0, 1, 0);
  assert.ok(aboveCenter[1] < 0);
});

test('draws catalog stars at night, skips unchanged frames, and clears overcast or daytime sky', () => {
  let clears = 0, drawn = 0;
  const ctx = { setTransform() {}, clearRect() { clears++; }, beginPath() {}, arc() {}, fill() { drawn++; } };
  const canvas = { clientWidth: 900, clientHeight: 600, width: 0, height: 0, getContext: () => ctx };
  const map = {
    getCenter: () => ({ lat: 24.215, lng: 121.688 }),
    getPitch: () => 85,
    getBearing: () => 20,
  };
  const weather = { date: new Date('2026-12-17T15:00:00Z'), sun: { altitudeDeg: -30 } };
  const draw = createTerrainStars(map, canvas, () => weather);
  draw();
  assert.ok(drawn > 0);
  assert.equal(clears, 1);
  const starCount = drawn;
  draw();
  assert.equal(clears, 1);
  weather.cloudLow = 100;
  draw();
  assert.equal(drawn, starCount);
  assert.equal(clears, 2);
  weather.cloudLow = 0;
  weather.sun.altitudeDeg = 10;
  draw();
  assert.equal(drawn, starCount);
});

test('catalog star azimuths and geometric altitudes match the USNO at Qingshui Cliff', () => {
  const date = new Date('2026-12-19T14:00:00Z');
  // USNO Celestial Navigation data at 24.210 N, 121.703 E, 14:00 UTC.
  const references = [
    [32349, 32.264817, 131.117878], // Sirius
    [11767, 24.813791, 359.850394], // Polaris
    [49669, 2.527776, 78.158215], // Regulus
  ];
  for (const [id, altitude, azimuth] of references) {
    const [, ra, dec] = STAR_CATALOG.find(star => star[0] === id);
    const epoch = precessJ2000(ra, dec, date);
    const local = equatorialToHorizontal(epoch.raDeg, epoch.decDeg, date, 24.210, 121.703);
    const difference = ((local.azimuthDeg - azimuth + 540) % 360) - 180;
    assert.ok(Math.abs(difference) < 0.02);
    assert.ok(Math.abs(local.geometricAltitudeDeg - altitude) < 0.02);
  }
});
