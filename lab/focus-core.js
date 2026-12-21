// 專注時鐘（FOCUS TIDE）純邏輯：時間格式、階段輪替、剩餘時間、每日統計。沒有 DOM，方便測試。

export const PHASES = {
  focus: { id: 'focus', name: '專注', short: '專注', mins: 25 },
  short: { id: 'short', name: '短休息', short: '短休', mins: 5 },
  long: { id: 'long', name: '長休息', short: '長休', mins: 15 },
};

export const LIMITS = { focus: [5, 90], short: [1, 30], long: [5, 60] };

export function clampMins(phase, mins) {
  const [lo, hi] = LIMITS[phase] || [1, 90];
  const n = Math.round(Number(mins));
  if (!Number.isFinite(n)) return PHASES[phase]?.mins ?? 25;
  return Math.min(hi, Math.max(lo, n));
}

// 秒數 → "MM:SS"；一小時以上 → "H:MM:SS"；負數當 0，小數往上取（還剩 0.2 秒顯示 00:01）
export function formatTime(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = String(m).padStart(2, '0'), ss = String(r).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// 專注結束後：每完成 longEvery 次專注給一次長休；休息結束一律回到專注
export function nextPhase(phase, doneFocusCount, longEvery = 4) {
  if (phase !== 'focus') return 'focus';
  const every = Math.max(2, Math.round(longEvery) || 4);
  return doneFocusCount > 0 && doneFocusCount % every === 0 ? 'long' : 'short';
}

// 用結束時間戳計時：分頁在背景、手機鎖屏都不會走慢
export function remainingSec(state, now) {
  if (!state) return 0;
  if (state.running && Number.isFinite(state.endAt)) return Math.max(0, (state.endAt - now) / 1000);
  return Math.max(0, Number(state.leftSec) || 0);
}

export function progress(totalSec, leftSec) {
  if (!(totalSec > 0)) return 0;
  return Math.min(1, Math.max(0, 1 - leftSec / totalSec));
}

// 當地日期鍵 YYYY-MM-DD
export function dayKey(d) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

// 最近 7 天（含今天）每天專注分鐘數，最舊的在前
export function weekSummary(log, today = new Date()) {
  const base = today instanceof Date ? today : new Date(today);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    days.push({ key: dayKey(d), dow: d.getDay(), mins: 0, count: 0 });
  }
  const idx = new Map(days.map((d, i) => [d.key, i]));
  for (const e of Array.isArray(log) ? log : []) {
    if (!e || e.phase !== 'focus') continue;
    const i = idx.get(dayKey(e.at));
    if (i === undefined) continue;
    days[i].mins += Math.max(0, Number(e.mins) || 0);
    days[i].count += 1;
  }
  return days;
}

// 連續有專注紀錄的天數（今天還沒專注不算斷，從昨天往回數）
export function streak(log, today = new Date()) {
  const set = new Set((Array.isArray(log) ? log : []).filter((e) => e && e.phase === 'focus').map((e) => dayKey(e.at)));
  const base = today instanceof Date ? today : new Date(today);
  let n = 0;
  let i = set.has(dayKey(base)) ? 0 : 1;
  for (;; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    if (!set.has(dayKey(d))) break;
    n++;
  }
  return n;
}

// 紀錄只留最近 60 天、最多 600 筆，避免 localStorage 無限長
export function pruneLog(log, now = Date.now()) {
  const cutoff = now - 60 * 864e5;
  return (Array.isArray(log) ? log : []).filter((e) => e && Number.isFinite(e.at) && e.at >= cutoff).slice(-600);
}

// 任務名稱：去頭尾空白、壓掉換行、最長 40 字
export function cleanTask(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

export function minsLabel(m) {
  const n = Math.round(m);
  if (n < 60) return `${n} 分`;
  const h = Math.floor(n / 60), r = n % 60;
  return r ? `${h} 小時 ${r} 分` : `${h} 小時`;
}
