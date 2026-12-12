// 排行榜純邏輯：解析 Apps Script 回傳 { status:'success', data:[{name,score}] }
const MEDALS = ['🥇', '🥈', '🥉'];

export function parseTop10(json) {
  const fail = { ok: false, rows: [] };
  if (!json || typeof json !== 'object' || json.status !== 'success' || !Array.isArray(json.data)) return fail;
  const rows = [];
  for (const r of json.data) {
    if (!r || typeof r !== 'object' || r.name == null || r.score == null || r.score === '') return fail;
    const score = Number(r.score);
    if (!Number.isFinite(score)) return fail;
    rows.push({ name: String(r.name).slice(0, 20), score });
  }
  rows.sort((a, b) => b.score - a.score);
  return { ok: true, rows: rows.slice(0, 10).map((r, i) => ({ rank: i + 1, ...r })) };
}

// 暱稱來自外部 API，一律 textContent
export function buildRow(doc, { rank, name, score }) {
  const tr = doc.createElement('tr');
  if (rank <= 3) tr.className = 'top top-' + rank;
  const rk = doc.createElement('td'); rk.className = 'rank';
  if (rank <= 3) rk.textContent = MEDALS[rank - 1];
  else { const n = doc.createElement('span'); n.className = 'num'; n.textContent = rank; rk.append(n); }
  const nm = doc.createElement('td'); nm.className = 'pname'; nm.textContent = name;
  const sc = doc.createElement('td'); sc.className = 'score'; sc.textContent = score;
  tr.append(rk, nm, sc);
  return tr;
}

export function withTimeout(promise, ms) {
  let t;
  const timer = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('timeout')), ms); });
  return Promise.race([promise, timer]).finally(() => clearTimeout(t));
}
