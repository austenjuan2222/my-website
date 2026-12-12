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
