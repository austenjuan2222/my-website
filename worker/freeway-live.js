/* 國道即時路況中繼：Cloudflare Worker（免費方案，不需金鑰）。
 * GET /live → 抓高公局 LiveTraffic.xml，轉成精簡 JSON {t, s:{id:[speed, level]}}，邊緣快取 60 秒
 * （高公局規定重複擷取間隔需 > 40 秒）。只允許 github.io 與 localhost 的 Origin。
 * 部署方式見 worker/README.md。部署後在 freeway.html 前加：
 *   <script>window.FREEWAY_LIVE_ENDPOINT='https://freeway-live.<你的帳號>.workers.dev'</script>
 * 資料來源：交通部高速公路局「交通資料庫」
 */
const ALLOWED_ORIGINS = ['https://austenjuan2222.github.io', 'http://localhost:8765'];
const UPSTREAM = 'https://tisvcloud.freeway.gov.tw/history/motc20/LiveTraffic.xml';

// ---- 複製自 lab/freeway/data-core.js（parseLive）；修改時請同步 ----
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : '';
};
const blocks = (xml, name) =>
  [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map(m => m[1]);
function parseLive(liveXml) {
  const s = {};
  for (const b of blocks(liveXml || '', 'LiveTraffic')) {
    const id = tag(b, 'SectionID');
    const speed = Number(tag(b, 'TravelSpeed'));
    if (!id || !Number.isFinite(speed) || speed <= 0 || tag(b, 'TravelSpeed') === '') continue;
    const level = Number(tag(b, 'CongestionLevel'));
    s[id] = [speed, Number.isFinite(level) ? level : 0];
  }
  const head = (liveXml || '').split('<LiveTraffics')[0];
  return { t: tag(head, 'UpdateTime'), s };
}
// ---- 同步區結束 ----

let mem = null; // { at, body }：最後一份成功的資料

export default {
  async fetch(req) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.pathname !== '/live') return new Response('Not found', { status: 404, headers: cors });
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });

    // 1) 同一個 isolate 內 45 秒記憶體快取（workers.dev 上 Cache API 可能不生效，這層一定有效，
    //    也確保對高公局的擷取間隔 > 40 秒）；2) 再試 Cache API；3) 上游失敗時回最後一份成功資料（最多 15 分鐘）。
    const now = Date.now();
    let body = mem && now - mem.at < 45000 ? mem.body : null;
    const cache = caches.default;
    const key = new Request(url.origin + '/live', { method: 'GET' });
    if (!body) {
      const hit = await cache.match(key).catch(() => null);
      if (hit) body = await hit.text();
    }
    let stale = false;
    if (!body) {
      try {
        const up = await fetch(UPSTREAM, { headers: { 'User-Agent': 'freeway-live/1.1' } });
        if (!up.ok) throw new Error('HTTP ' + up.status);
        const parsed = parseLive(await up.text());
        if (!parsed.t || !Object.keys(parsed.s).length) throw new Error('empty');
        body = JSON.stringify(parsed);
        mem = { at: now, body };
        await cache.put(key, new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=45' } })).catch(() => {});
      } catch (e) {
        if (mem && now - mem.at < 15 * 60000) { body = mem.body; stale = true; }
        else return new Response(JSON.stringify({ error: 'upstream', detail: String(e.message || e) }), { status: 502, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      }
    }
    const res = new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Stale': stale ? '1' : '0' } });
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
};
