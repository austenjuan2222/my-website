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

// ---- 星圖座標轉換 ----
import { test } from 'node:test';
import { localSiderealDeg, raDecToAltAz, starColor } from '../lab/freeway/sky-core.js';

test('localSiderealDeg：J2000.0 格林威治恆星時 ≈ 280.46°', () => {
  const g = localSiderealDeg(new Date(Date.UTC(2000, 0, 1, 12)), 0);
  assert.ok(Math.abs(g - 280.46) < 0.01, String(g));
  const t = localSiderealDeg(new Date(Date.UTC(2000, 0, 1, 12)), 121.5);
  assert.ok(Math.abs(t - ((280.46 + 121.5) % 360)) < 0.01, String(t));
});

test('raDecToAltAz：赤緯 90° 的星高度 ≈ 緯度', () => {
  const d = new Date(Date.UTC(2026, 11, 12, 15));
  for (const lat of [25, -33, 60]) {
    const { altitudeDeg } = raDecToAltAz(37.95, 90, d, lat, 121.5);
    assert.ok(Math.abs(altitudeDeg - lat) < 0.01, `${lat}: ${altitudeDeg}`);
  }
});

test('raDecToAltAz：上中天的星方位 180°、高度 90−緯度+赤緯', () => {
  const d = new Date(Date.UTC(2026, 11, 12, 15));
  const lst = localSiderealDeg(d, 121.5);
  const { altitudeDeg, azimuthDeg } = raDecToAltAz(lst, -16.7, d, 25, 121.5);
  assert.ok(Math.abs(altitudeDeg - (90 - 25 - 16.7)) < 0.01, String(altitudeDeg));
  assert.ok(Math.abs(azimuthDeg - 180) < 0.01, String(azimuthDeg));
  // 時角 +90°（已西沉一段）的星在西半邊
  const w = raDecToAltAz(lst - 90, 0, d, 25, 121.5);
  assert.ok(w.azimuthDeg > 180 && w.azimuthDeg < 360, String(w.azimuthDeg));
});

test('starColor：藍白星偏藍、紅巨星偏橘', () => {
  const [r1, , b1] = starColor(-0.1);
  const [r2, , b2] = starColor(1.6);
  assert.ok(b1 >= r1, 'bv −0.1 應偏藍');
  assert.ok(r2 > b2 + 0.2, 'bv 1.6 應偏橘');
});
