// 天空與天氣純邏輯（無 DOM、無相依套件）。
// 太陽位置採 NOAA Solar Calculator 簡化式：平均經度／近點角 → 方程式中心 → 視黃經
// → 黃赤交角 → 赤緯；方程式時差；時角 → 天頂角／方位角；再加大氣折射修正（連續式）。

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const MS_DAY = 86400000;
const J2000_MS = Date.UTC(2000, 0, 1, 12); // JD 2451545.0

const norm360 = (x) => ((x % 360) + 360) % 360;

// 大氣折射修正（度），Meeus／Saemundsson 式：連續且在地平線附近約 0.5°；輸入為幾何高度（度）
function refractionDeg(elev) {
  if (elev < -5) return 0;
  const arcmin = 1.02 / Math.tan((elev + 10.3 / (elev + 5.11)) * RAD);
  return arcmin / 60;
}

// 指定時刻的太陽高度（含折射）與方位（北=0 順時針）
function solar(date, lat, lon) {
  const jd = date.getTime() / MS_DAY + 2440587.5;
  const T = (jd - 2451545) / 36525;

  const L0 = norm360(280.46646 + T * (36000.76983 + T * 0.0003032));
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * RAD;
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T)
    + Math.sin(3 * Mr) * 0.000289;
  const trueLong = L0 + C;
  const omega = 125.04 - 1934.136 * T;
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);

  const seconds = 21.448 - T * (46.815 + T * (0.00059 - T * 0.001813));
  const obliq0 = 23 + (26 + seconds / 60) / 60;
  const obliq = (obliq0 + 0.00256 * Math.cos(omega * RAD)) * RAD;
  const decl = Math.asin(Math.sin(obliq) * Math.sin(appLong * RAD)); // 弧度

  // 方程式時差（分鐘）
  const y = Math.tan(obliq / 2) ** 2;
  const L0r = L0 * RAD;
  const eqTime = 4 * DEG * (
    y * Math.sin(2 * L0r)
    - 2 * e * Math.sin(Mr)
    + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r)
    - 0.5 * y * y * Math.sin(4 * L0r)
    - 1.25 * e * e * Math.sin(2 * Mr)
  );

  // 真太陽時（分鐘）→ 時角
  const utcMin = date.getTime() / 60000 - Math.floor(date.getTime() / MS_DAY) * 1440; // 當日 UTC 分鐘
  const tst = ((utcMin + eqTime + 4 * lon) % 1440 + 1440) % 1440;
  let ha = tst / 4 - 180;
  const haR = ha * RAD;
  const latR = lat * RAD;

  const cosZen = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(haR);
  const elev = 90 - Math.acos(Math.min(1, Math.max(-1, cosZen))) * DEG;
  const altitudeDeg = elev + refractionDeg(elev);

  const azimuthDeg = norm360(Math.atan2(Math.sin(haR), Math.cos(haR) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) * DEG + 180);
  return { altitudeDeg, azimuthDeg };
}

/** 太陽位置。date 為絕對時刻；lat/lon 為十進位度（東經為正）。 */
export function sunPosition(date, lat, lon) {
  return solar(date, lat, lon);
}

/**
 * 當地日落時刻。以 date 經度換算的太陽日為準，回傳該日第一個由正轉負的時刻。
 * 極夜／極晝無日落時回傳 null。
 */
export function sunsetTime(date, lat, lon) {
  // 太陽時日界：本地太陽時的 UTC 午夜
  const localMs = date.getTime() + lon * 4 * 60000;
  const dayStart = Math.floor(localMs / MS_DAY) * MS_DAY;
  const noon = dayStart + (720 - lon * 4) * 60000; // 太陽正午（近似）
  const alt = (t) => solar(new Date(t), lat, lon).altitudeDeg;

  let lo = noon;
  let hi = noon + 12 * 3600000;
  if (alt(lo) <= 0 || alt(hi) > 0) return null;
  for (let i = 0; i < 60 && hi - lo > 1000; i++) {
    const mid = (lo + hi) / 2;
    if (alt(mid) > 0) lo = mid;
    else hi = mid;
  }
  return new Date((lo + hi) / 2);
}

/**
 * 晚霞指數。雲量為 0–100（%），pm25 單位 µg/m³，precip 單位 mm/h。
 * 中＋高雲合計 30–70% 加分；低雲 > 60% 大扣；降雨 > 0.5 直接為看不到；
 * PM2.5 15–35 小加、> 55 扣。
 */
export function glowIndex({ cloudLow = 0, cloudMid = 0, cloudHigh = 0, pm25 = 0, precip = 0 }) {
  if (precip > 0.5) return { score: 0, label: '看不到' };
  let score = 30;
  const upper = cloudMid + cloudHigh;
  if (upper >= 30 && upper <= 70) score += 30;
  if (cloudLow > 60) score -= 40;
  if (pm25 >= 15 && pm25 <= 35) score += 10;
  if (pm25 > 55) score -= 15;
  score = Math.max(0, Math.min(100, score));
  const label = score >= 65 ? '很美' : score >= 40 ? '不錯' : '普通';
  return { score, label };
}

/** 路況修正：降雨 ≥ 5 mm/h 降速並加大車距；能見度 < 1000 m 再限速至 0.7。 */
export function weatherFactor({ precip = 0, visibility = Infinity }) {
  let speedMul = 1;
  let gapMul = 1;
  if (precip >= 5) {
    speedMul = 0.8;
    gapMul = 1.4;
  }
  if (visibility < 1000) speedMul = Math.min(speedMul, 0.7);
  return { speedMul, gapMul };
}

/** PM2.5 → 霾的強度 0..1（75 µg/m³ 以上視為全霾）。 */
export function hazeFromPm25(pm25) {
  return Math.max(0, Math.min(1, pm25 / 75));
}

/** 地方恆星時（度，0–360）。IAU 1982 GMST 簡式，對畫星空足夠（誤差 < 0.1 秒）。 */
export function localSiderealDeg(date, lonDeg) {
  const d = (date.getTime() - J2000_MS) / MS_DAY;
  const T = d / 36525;
  const gmst = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - (T * T * T) / 38710000;
  return norm360(gmst + lonDeg);
}

/** 赤道座標 → 地平座標（不含折射）。方位自北順時針。 */
export function raDecToAltAz(raDeg, decDeg, date, latDeg, lonDeg) {
  const H = (localSiderealDeg(date, lonDeg) - raDeg) * RAD; // 時角
  const dec = decDeg * RAD, lat = latDeg * RAD;
  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const alt = Math.asin(Math.min(1, Math.max(-1, sinAlt)));
  const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat));
  return { altitudeDeg: alt * DEG, azimuthDeg: norm360(az * DEG) };
}

/** B−V 色指數 → 近似 RGB（0–1），以 Ballesteros 式求色溫，再以黑體近似換算。 */
export function starColor(bv) {
  const b = Math.max(-0.4, Math.min(2.0, bv));
  const T = 4600 * (1 / (0.92 * b + 1.7) + 1 / (0.92 * b + 0.62));
  const t = T / 100;
  const r = t <= 66 ? 1 : Math.min(1, 1.2929 * Math.pow(t - 60, -0.1332));
  const g = t <= 66 ? Math.min(1, Math.max(0, 0.3901 * Math.log(t) - 0.6318)) : Math.min(1, 1.1299 * Math.pow(t - 60, -0.0755));
  const bl = t >= 66 ? 1 : t <= 19 ? 0 : Math.min(1, Math.max(0, 0.5432 * Math.log(t - 10) - 1.1963));
  return [r, g, bl];
}
