// 天氣頁即時資料（空品、YouBike）的純邏輯，無 DOM、無網路。
const finite = value => typeof value === 'number' && Number.isFinite(value);

export function aqiLevel(usAqi) {
  if (!finite(usAqi) || usAqi < 0) return null;
  if (usAqi <= 50) return { label: '良好', tone: 'good' };
  if (usAqi <= 100) return { label: '普通', tone: 'moderate' };
  if (usAqi <= 150) return { label: '對敏感族群不健康', tone: 'bad' };
  return { label: '不健康', tone: 'very-bad' };
}

export function parseAir(data) {
  const current = data && typeof data === 'object' ? data.current : null;
  if (!current || !finite(current.us_aqi)) return null;
  const level = aqiLevel(current.us_aqi);
  if (!level) return null;
  return {
    aqi: Math.round(current.us_aqi),
    level,
    pm25: finite(current.pm2_5) ? current.pm2_5 : null,
    pm10: finite(current.pm10) ? current.pm10 : null
  };
}

const toNumber = value => (value === null || value === '' || value === undefined ? NaN : Number(value));

export function parseStations(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(s => s && typeof s === 'object' && typeof s.sna === 'string'
    && Number.isFinite(toNumber(s.latitude)) && Number.isFinite(toNumber(s.longitude)));
}

function haversineM(lat1, lng1, lat2, lng2) {
  const rad = deg => deg * Math.PI / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function nearestStations(list, lat, lng, n = 3) {
  return parseStations(list)
    .filter(s => s.act === undefined || String(s.act) === '1')
    .map(s => ({ ...s, distanceM: Math.round(haversineM(Number(lat), Number(lng), toNumber(s.latitude), toNumber(s.longitude))) }))
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, n);
}
