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

    // 快取鍵不含 Origin，所有訪客共用同一份 60 秒快取；CORS 標頭在回傳時再補
    const cache = caches.default;
    const key = new Request(url.origin + '/live', { method: 'GET' });
    let res = await cache.match(key);
    if (!res) {
      let up;
      try { up = await fetch(UPSTREAM, { headers: { 'User-Agent': 'freeway-live/1.0' }, cf: { cacheTtl: 60 } }); }
      catch { return new Response('Upstream error', { status: 502, headers: cors }); }
      if (!up.ok) return new Response('Upstream error', { status: 502, headers: cors });
      const body = JSON.stringify(parseLive(await up.text()));
      res = new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
      await cache.put(key, res.clone());
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
};
