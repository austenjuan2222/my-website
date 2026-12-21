// 世界時鐘（WORLD CLOCK）純邏輯：時區換算、天空顏色、上班時段重疊。用 Intl，不需要時區資料庫。

export const CITIES = [
  { id: 'tpe', name: '台北', tz: 'Asia/Taipei' },
  { id: 'tyo', name: '東京', tz: 'Asia/Tokyo' },
  { id: 'sel', name: '首爾', tz: 'Asia/Seoul' },
  { id: 'sha', name: '上海', tz: 'Asia/Shanghai' },
  { id: 'sgp', name: '新加坡', tz: 'Asia/Singapore' },
  { id: 'bkk', name: '曼谷', tz: 'Asia/Bangkok' },
  { id: 'del', name: '新德里', tz: 'Asia/Kolkata' },
  { id: 'dxb', name: '杜拜', tz: 'Asia/Dubai' },
  { id: 'lon', name: '倫敦', tz: 'Europe/London' },
  { id: 'par', name: '巴黎', tz: 'Europe/Paris' },
  { id: 'ber', name: '柏林', tz: 'Europe/Berlin' },
  { id: 'nyc', name: '紐約', tz: 'America/New_York' },
  { id: 'chi', name: '芝加哥', tz: 'America/Chicago' },
  { id: 'sfo', name: '舊金山', tz: 'America/Los_Angeles' },
  { id: 'van', name: '溫哥華', tz: 'America/Vancouver' },
  { id: 'syd', name: '雪梨', tz: 'Australia/Sydney' },
  { id: 'akl', name: '奧克蘭', tz: 'Pacific/Auckland' },
  { id: 'hnl', name: '檀香山', tz: 'Pacific/Honolulu' },
];
export const cityById = (id) => CITIES.find((c) => c.id === id);

const fmtCache = new Map();
function fmt(tz) {
  if (!fmtCache.has(tz)) fmtCache.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' }));
  return fmtCache.get(tz);
}

// 某時區在某一刻的年月日時分秒與星期（0=日）
export function partsIn(ms, tz) {
  const o = {};
  for (const p of fmt(tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
  return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd };
}

// 該時區相對 UTC 的分鐘數（台北 = +480）
export function offsetMin(ms, tz) {
  const p = partsIn(ms, tz);
  const asUTC = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUTC - Math.floor(ms / 1000) * 1000) / 60000);
}

export function fmtOffset(min) {
  const sign = min < 0 ? '−' : '+';
  const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

// 跟基準城市的差：「快 1 小時」「慢 16 小時」「同時間」
export function diffLabel(min) {
  if (min === 0) return '同時間';
  const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
  const t = `${h ? `${h} 小時` : ''}${m ? `${m} 分` : ''}`;
  return `${min > 0 ? '快' : '慢'} ${t}`;
}

// 一天中的時刻（小時，含小數）→ 天空：night / dawn / day / dusk
export function skyPhase(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h >= 20) return 'night';
  if (h < 7.5) return 'dawn';
  if (h < 17) return 'day';
  return 'dusk';
}

// 太陽（或月亮）在弧線上的位置 0~1：6 點升起、18 點落下；晚上換月亮
export function arcPos(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 6 && h < 18) return { body: 'sun', t: (h - 6) / 12 };
  return { body: 'moon', t: ((h - 18 + 24) % 24) / 12 };
}

export const isWork = (hour) => hour >= 9 && hour < 18;
export const isAwake = (hour) => hour >= 8 && hour < 23;

// 從某一刻開始的 24 小時裡，所有城市都在上班時間的整點（回傳距離起點的小時數）
export function overlapHours(startMs, tzs) {
  const out = [];
  for (let k = 0; k < 24; k++) {
    const t = startMs + k * 3600e3;
    if (tzs.every((tz) => isWork(partsIn(t, tz).h))) out.push(k);
  }
  return out;
}

export const pad2 = (n) => String(n).padStart(2, '0');
