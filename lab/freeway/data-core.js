/* 國道資料管線核心（純邏輯，無 DOM／無相依套件）。
 * 資料來源：交通部高速公路局「交通資料庫」https://tisvcloud.freeway.gov.tw/history/motc20/
 * 注意：worker/freeway-live.js 內有複製的 parseLive，修改時請同步。 */

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : '';
};
const blocks = (xml, name) =>
  [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map(m => m[1]);
const r5 = n => Math.round(n * 1e5) / 1e5;

function perpDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas-Peucker（迭代版，避免長折線遞迴過深）。首尾點必保留。 */
export function simplify(pts, eps) {
  if (pts.length <= 2 || !(eps > 0)) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let max = 0, idx = -1;
    for (let k = i + 1; k < j; k++) {
      const d = perpDist(pts[k], pts[i], pts[j]);
      if (d > max) { max = d; idx = k; }
    }
    if (idx >= 0 && max > eps) { keep[idx] = 1; stack.push([i, idx], [idx, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}

function parseLineString(wkt) {
  const m = /LINESTRING\s*\(([^)]*)\)/i.exec(wkt || '');
  if (!m) return [];
  return m[1].split(',').map(s => s.trim().split(/\s+/).map(Number))
    .filter(p => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(p => [p[0], p[1]]);
}

export function parseSections(sectionXml, shapeXml, { eps = 0.0002 } = {}) {
  const shapes = new Map();
  for (const b of blocks(shapeXml || '', 'SectionShape')) {
    const id = tag(b, 'SectionID');
    const path = parseLineString(tag(b, 'Geometry'));
    if (id && path.length >= 2) shapes.set(id, path);
  }
  const sections = [];
  for (const b of blocks(sectionXml || '', 'Section')) {
    const id = tag(b, 'SectionID');
    const raw = shapes.get(id);
    if (!id || !raw) continue; // 無形狀 → 略過
    const path = simplify(raw, eps).map(([x, y]) => [r5(x), r5(y)]);
    sections.push({
      id,
      road: tag(b, 'RoadName'),
      dir: tag(b, 'RoadDirection'),
      name: tag(b, 'SectionName'),
      len: Number(tag(b, 'SectionLength')) || 0,
      limit: Number(tag(b, 'SpeedLimit')) || 100,
      path,
    });
  }
  return { updated: tag(sectionXml || '', 'UpdateTime'), sections };
}

export function parseLive(liveXml) {
  const s = {};
  for (const b of blocks(liveXml || '', 'LiveTraffic')) {
    const id = tag(b, 'SectionID');
    const speed = Number(tag(b, 'TravelSpeed'));
    if (!id || !Number.isFinite(speed) || speed <= 0 || tag(b, 'TravelSpeed') === '') continue;
    const level = Number(tag(b, 'CongestionLevel'));
    s[id] = [speed, Number.isFinite(level) ? level : 0];
  }
  // 注意：<LiveTrafficList> 的 UpdateTime 在第一個 <LiveTraffics> 之前
  const head = (liveXml || '').split('<LiveTraffics')[0];
  return { t: tag(head, 'UpdateTime'), s };
}

export function speedFor(section, live) {
  const v = live && live.s && live.s[section.id];
  return v && v[0] > 0 ? v[0] : section.limit * 0.9;
}
