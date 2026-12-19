import { sunPosition } from './sky-core.js';

const FIELDS = {
  cloudLow: 'cloud_cover_low',
  cloudMid: 'cloud_cover_mid',
  cloudHigh: 'cloud_cover_high',
  precip: 'precipitation',
  visibility: 'visibility',
};

export function skyObservation([lng, lat], now = new Date()) {
  const sun = sunPosition(now, lat, lng);
  if (sun.altitudeDeg < -6) return { date: now, sun, forecast: false };

  const date = new Date(now);
  date.setUTCHours(14, 0, 0, 0); // 22:00 in Taiwan (UTC+8).
  if (date <= now) date.setUTCDate(date.getUTCDate() + 1);
  return { date, sun: sunPosition(date, lat, lng), forecast: true };
}

export async function readSkyForecast([lng, lat], observation, signal) {
  const dataKind = observation.forecast ? 'hourly' : 'current';
  const query = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    timezone: 'GMT',
    timeformat: 'unixtime',
    forecast_days: '2',
    [dataKind]: Object.values(FIELDS).join(','),
  });
  const timeout = AbortSignal.timeout(8000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: requestSignal });
  if (!response.ok) throw new Error(`Sky weather HTTP ${response.status}`);

  const data = (await response.json())[dataKind];
  const index = observation.forecast ? data?.time?.indexOf(observation.date.getTime() / 1000) : null;
  const period = observation.forecast ? 3600 : data?.interval;
  if (!Number.isFinite(period) || period <= 0 || (observation.forecast && !(index >= 0))) {
    throw new Error('Sky weather observation is unavailable');
  }

  const weather = Object.fromEntries(Object.entries(FIELDS).map(([key, field]) => [
    key, observation.forecast ? data?.[field]?.[index] : data?.[field],
  ]));
  if (Object.values(weather).some(value => !Number.isFinite(value) || value < 0)) {
    throw new Error('Sky weather observation is incomplete');
  }

  weather.precip *= 3600 / period; // Compare hourly forecast and current interval on the same mm/h scale.
  return weather;
}
