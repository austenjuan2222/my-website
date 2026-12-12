import test from 'node:test';
import assert from 'node:assert/strict';
import { aqiLevel, nearestStations, parseAir, parseStations } from '../lab/live-data-core.js';

test('aqiLevel boundaries', () => {
  assert.equal(aqiLevel(0).tone, 'good');
  assert.equal(aqiLevel(50).tone, 'good');
  assert.equal(aqiLevel(50).label, '良好');
  assert.equal(aqiLevel(51).tone, 'moderate');
  assert.equal(aqiLevel(51).label, '普通');
  assert.equal(aqiLevel(100).tone, 'moderate');
  assert.equal(aqiLevel(101).tone, 'bad');
  assert.equal(aqiLevel(101).label, '對敏感族群不健康');
  assert.equal(aqiLevel(150).tone, 'bad');
  assert.equal(aqiLevel(151).tone, 'very-bad');
  assert.equal(aqiLevel(151).label, '不健康');
  assert.equal(aqiLevel(400).tone, 'very-bad');
});

test('aqiLevel rejects bad input', () => {
  assert.equal(aqiLevel(NaN), null);
  assert.equal(aqiLevel(undefined), null);
  assert.equal(aqiLevel(-1), null);
});

const st = (sna, lat, lng, extra = {}) => ({ sna, latitude: lat, longitude: lng, available_rent_bikes: 1, available_return_bikes: 2, ...extra });

test('nearestStations sorts by distance and attaches distanceM', () => {
  const list = [st('far', 25.1, 121.6), st('near', 25.0331, 121.5655), st('mid', 25.04, 121.57), st('farther', 25.2, 121.7)];
  const out = nearestStations(list, 25.033, 121.5654);
  assert.deepEqual(out.map(s => s.sna), ['near', 'mid', 'far']);
  assert.ok(out[0].distanceM < 30);
  assert.ok(out[0].distanceM < out[1].distanceM && out[1].distanceM < out[2].distanceM);
  assert.equal(nearestStations(list, 25.033, 121.5654, 1).length, 1);
});

test('nearestStations handles empty, bad data and does not mutate', () => {
  assert.deepEqual(nearestStations([], 25, 121), []);
  assert.deepEqual(nearestStations(null, 25, 121), []);
  assert.deepEqual(nearestStations([st('x', 'a', null), null, st('ok', 25, 121)], 25, 121).map(s => s.sna), ['ok']);
  const list = [st('b', 26, 121), st('a', 25, 121)];
  nearestStations(list, 25, 121);
  assert.equal(list[0].sna, 'b');
});

test('nearestStations skips inactive stations', () => {
  const list = [st('off', 25, 121, { act: '0' }), st('on', 25.01, 121, { act: '1' })];
  assert.deepEqual(nearestStations(list, 25, 121).map(s => s.sna), ['on']);
});

test('parseAir accepts valid and rejects empty or broken payloads', () => {
  const ok = parseAir({ current: { us_aqi: 42, pm2_5: 10.4, pm10: 20 } });
  assert.equal(ok.aqi, 42);
  assert.equal(ok.level.tone, 'good');
  assert.equal(ok.pm25, 10.4);
  assert.equal(parseAir({}), null);
  assert.equal(parseAir(null), null);
  assert.equal(parseAir('x'), null);
  assert.equal(parseAir({ current: { us_aqi: null } }), null);
});

test('parseStations rejects non-arrays', () => {
  assert.deepEqual(parseStations(null), []);
  assert.deepEqual(parseStations({}), []);
  assert.equal(parseStations([st('a', 25, 121), { sna: 'bad' }]).length, 1);
});
