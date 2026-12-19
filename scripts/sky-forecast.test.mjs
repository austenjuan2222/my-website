import test from 'node:test';
import assert from 'node:assert/strict';
import { readSkyForecast, skyObservation } from '../lab/freeway/sky-forecast.js';

const coast = [121.703, 24.21];
const rawWeather = {
  cloud_cover_low: 18,
  cloud_cover_mid: 41,
  cloud_cover_high: 70,
  precipitation: 0.5,
  visibility: 6300,
};

test('sky observation keeps the current instant at night and uses the next Taiwan 22:00 in daylight', () => {
  const night = new Date('2026-12-19T15:34:00Z');
  const current = skyObservation(coast, night);
  assert.equal(current.date, night);
  assert.equal(current.forecast, false);
  const day = skyObservation(coast, new Date('2026-12-19T04:00:00Z'));
  assert.equal(day.date.toISOString(), '2026-12-19T14:00:00.000Z');
  assert.equal(day.forecast, true);
  assert.ok(day.sun.altitudeDeg < -6);
  const taiwanMorningPreviousUtcDate = skyObservation(coast, new Date('2026-06-19T21:08:00Z'));
  assert.equal(taiwanMorningPreviousUtcDate.date.toISOString(), '2026-06-20T14:00:00.000Z');
});

test('sky weather reads current conditions and converts interval rain to an hourly rate', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input) => {
    const query = new URL(input).searchParams;
    assert.equal(query.get('latitude'), '24.210');
    assert.equal(query.get('longitude'), '121.703');
    assert.ok(query.has('current'));
    assert.equal(query.has('hourly'), false);
    return { ok: true, json: async () => ({ current: { interval: 900, ...rawWeather } }) };
  });
  const weather = await readSkyForecast(coast, skyObservation(coast, new Date('2026-12-19T15:34:00Z')));
  assert.deepEqual(weather, { cloudLow: 18, cloudMid: 41, cloudHigh: 70, precip: 2, visibility: 6300 });
});

test('sky weather uses only the requested forecast hour rather than a neighboring hour or daylight conditions', async (t) => {
  const observation = skyObservation(coast, new Date('2026-12-19T04:00:00Z'));
  const time = observation.date.getTime() / 1000;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const query = new URL(input).searchParams;
    assert.ok(query.has('hourly'));
    assert.equal(query.has('current'), false);
    assert.equal(query.get('timezone'), 'GMT');
    assert.equal(query.get('timeformat'), 'unixtime');
    const hourly = {
      time: [time - 3600, time],
      ...Object.fromEntries(Object.entries(rawWeather).map(([field, value]) => [field, [0, value]])),
    };
    return { ok: true, json: async () => ({ hourly }) };
  });
  const weather = await readSkyForecast(coast, observation);
  assert.deepEqual(weather, { cloudLow: 18, cloudMid: 41, cloudHigh: 70, precip: 0.5, visibility: 6300 });
});

test('sky weather rejects missing time slots and missing environmental readings', async (t) => {
  const observation = skyObservation(coast, new Date('2026-12-19T04:00:00Z'));
  const time = observation.date.getTime() / 1000;
  let hourly = { time: [time + 3600] };
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ hourly }) }));
  await assert.rejects(readSkyForecast(coast, observation), /unavailable/);
  hourly = { time: [time], cloud_cover_low: [null] };
  await assert.rejects(readSkyForecast(coast, observation), /incomplete/);
});
