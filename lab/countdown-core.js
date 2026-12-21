// 倒數日（DAYS UNTIL）純邏輯：剩餘時間拆解、每年重複的下一次日期、分享連結編碼。沒有 DOM。

export const THEMES = [
  { id: 'aurora', name: '極光', a: '#34d399', b: '#3b82f6', c: '#a78bfa', ink: '#f8fbff', deep: '#0b1530' },
  { id: 'sunset', name: '夕陽', a: '#fb923c', b: '#f43f5e', c: '#facc15', ink: '#fffaf5', deep: '#3a0d1f' },
  { id: 'ocean', name: '海', a: '#22d3ee', b: '#2563eb', c: '#5eead4', ink: '#f4fbff', deep: '#071a33' },
  { id: 'sakura', name: '櫻', a: '#f9a8d4', b: '#c084fc', c: '#fda4af', ink: '#fff7fb', deep: '#3b1236' },
  { id: 'forest', name: '森林', a: '#a3e635', b: '#059669', c: '#facc15', ink: '#f7fff5', deep: '#0b2418' },
  { id: 'night', name: '夜', a: '#818cf8', b: '#1e1b4b', c: '#f0abfc', ink: '#f5f5ff', deep: '#07061a' },
];
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

const DAY = 864e5;

// 兩個時間點的差，拆成天／時／分／秒（過去的事件 past = true，數字是「已經過了多久」）
export function diffParts(target, now) {
  const ms = target - now;
  const past = ms < 0;
  let s = Math.floor(Math.abs(ms) / 1000);
  // 未來：秒數往上取，避免剛好 0.4 秒時先顯示 0 秒又跳回
  if (!past && Math.abs(ms) % 1000) s += 1;
  const days = Math.floor(s / 86400); s -= days * 86400;
  const hours = Math.floor(s / 3600); s -= hours * 3600;
  const minutes = Math.floor(s / 60); s -= minutes * 60;
  return { past, days, hours, minutes, seconds: s, ms: Math.abs(ms) };
}

// "2027-02-06" + "09:30" → 當地時間的 Date；不合法回 null
export function parseLocal(date, time = '00:00') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(time || '00:00'));
  if (!m || !t) return null;
  const [y, mo, d, hh, mm] = [+m[1], +m[2], +m[3], +t[1], +t[2]];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) return null;
  const out = new Date(y, mo - 1, d, hh, mm);
  if (out.getMonth() !== mo - 1 || out.getDate() !== d) return null; // 2 月 30 日之類
  return out;
}

// 每年重複（生日、紀念日）：回傳今天以後最近的一次；2/29 在平年改成 2/28
export function nextYearly(month, day, hh, mm, now) {
  const base = now instanceof Date ? now : new Date(now);
  for (let y = base.getFullYear(); y <= base.getFullYear() + 8; y++) {
    const last = new Date(y, month, 0).getDate();
    const d = new Date(y, month - 1, Math.min(day, last), hh, mm);
    if (d.getTime() >= base.getTime()) return d;
  }
  return null;
}

// 事件 → 這次要倒數到的時間點
export function resolveTarget(ev, now = Date.now()) {
  const d = parseLocal(ev?.date, ev?.time);
  if (!d) return null;
  if (!ev.yearly) return d;
  return nextYearly(d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), now);
}

// 「已經等了多少」：從建立到目標的比例 0~1
export function waited(createdAt, target, now) {
  const span = target - createdAt;
  if (!(span > 0)) return now >= target ? 1 : 0;
  return Math.min(1, Math.max(0, (now - createdAt) / span));
}

export function cleanName(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
}

export function sanitizeEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanName(raw.name);
  const time = /^\d{1,2}:\d{2}$/.test(raw.time || '') ? raw.time.padStart(5, '0') : '00:00';
  if (!name || !parseLocal(raw.date, time)) return null;
  return {
    id: typeof raw.id === 'string' && /^[a-z0-9]{4,16}$/.test(raw.id) ? raw.id : newId(),
    name, date: raw.date, time, yearly: !!raw.yearly,
    theme: themeById(raw.theme).id,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

export function newId() {
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

// 分享連結：JSON → UTF-8 → base64url
export function encodeEvent(ev) {
  const json = JSON.stringify({ n: ev.name, d: ev.date, t: ev.time, y: ev.yearly ? 1 : 0, th: ev.theme });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeEvent(str) {
  try {
    const b64 = String(str).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const o = JSON.parse(json);
    return sanitizeEvent({ name: o.n, date: o.d, time: o.t, yearly: !!o.y, theme: o.th });
  } catch {
    return null;
  }
}

// 預設三個節日（第一次打開時用）；春節是農曆，2027 年在 2/6
export function defaultEvents(now = new Date()) {
  const y = now.getFullYear();
  const pad = (n) => String(n).padStart(2, '0');
  const ny = `${y + 1}-01-01`;
  const evs = [
    { name: '新年', date: ny, time: '00:00', yearly: true, theme: 'night' },
    { name: '春節', date: '2027-02-06', time: '00:00', yearly: false, theme: 'sunset' },
    { name: '聖誕節', date: `${y}-12-25`, time: '00:00', yearly: true, theme: 'forest' },
  ];
  const t = now.getTime();
  return evs
    .filter((e) => e.yearly || parseLocal(e.date, e.time).getTime() > t)
    .map((e) => sanitizeEvent({ ...e, createdAt: t }))
    .filter(Boolean)
    .sort((a, b) => resolveTarget(a, t) - resolveTarget(b, t))
    .map((e, i) => ({ ...e, id: `def${pad(i)}x${e.theme.slice(0, 3)}` }));
}

export function formatDate(d) {
  const w = '日一二三四五六'[d.getDay()];
  const hm = d.getHours() || d.getMinutes() ? ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日（${w}）${hm}`;
}

// 小標：「D-47」「今天」「已過 3 天」
export function badge(target, now) {
  const p = diffParts(target, now);
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date(target)) - startOf(new Date(now))) / DAY);
  if (days === 0) return p.past ? '就是今天' : '今天';
  return days > 0 ? `D-${days}` : `已過 ${-days} 天`;
}
