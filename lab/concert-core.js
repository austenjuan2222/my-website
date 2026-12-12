// 演唱會雷達的純邏輯：解析 ibon 公開清單、分類 K-pop／J-pop、合併、通知文字。無網路、無 DOM。
export const IBON_DETAIL = 'https://ticket.ibon.com.tw/ActivityInfo/Details/';
const DAY = 86400000;

export function normalize(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

const decode = s => s.replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();

export function parseSitemapIds(xml) {
  return [...String(xml ?? '').matchAll(/ActivityInfo\/Details\/(\d+)/g)].map(m => Number(m[1]));
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function hits(haystack, name) {
  const n = normalize(name);
  if (!n) return false;
  // 拉丁字母／數字開頭結尾的名字要整字比對，避免 IVE 命中 LIVE
  if (/^[a-z0-9]/.test(n) || /[a-z0-9]$/.test(n)) {
    return new RegExp(`(^|[^a-z0-9])${escapeRe(n)}($|[^a-z0-9])`).test(haystack);
  }
  return haystack.includes(n);
}

export function classify(text, artists) {
  const hay = normalize(text);
  let best = null;
  for (const genre of ['kpop', 'jpop']) {
    for (const name of artists?.[genre] ?? []) {
      if (hits(hay, name) && (!best || normalize(name).length > normalize(best.artist).length)) best = { genre, artist: name };
    }
  }
  if (best) return best;
  for (const genre of ['kpop', 'jpop']) {
    if ((artists?.[`${genre}Hints`] ?? []).some(h => hits(hay, h))) return { genre, artist: null };
  }
  return { genre: null, artist: null };
}

export function toEvent(payload, artists, nowIso) {
  const item = payload && payload.StatusCode === 0 ? payload.Item : null;
  const name = item && typeof item.ActivityName === 'string' ? item.ActivityName.trim() : '';
  if (!item || !Number.isFinite(Number(item.ActivityID)) || !name) return null;
  const category = typeof item.ActivityCategoryCode === 'string' ? item.ActivityCategoryCode : null;
  // 只替娛樂類活動分類，避免「日本籃球友誼賽」被當成 J-pop
  const { genre, artist } = !category || category.includes('entertainment') ? classify(name, artists) : { genre: null, artist: null };
  return {
    id: Number(item.ActivityID),
    name,
    url: IBON_DETAIL + Number(item.ActivityID),
    image: typeof item.ActivityImageURL === 'string' ? item.ActivityImageURL : null,
    category,
    platform: 'ibon',
    genre,
    artist,
    firstSeen: nowIso
  };
}

export function mergeEvents(prev, fresh, liveIds) {
  const live = new Set(liveIds);
  const byId = new Map();
  for (const e of prev ?? []) byId.set(e.id, { ...e });
  for (const e of fresh ?? []) if (!byId.has(e.id)) byId.set(e.id, { ...e });
  const out = [...byId.values()].map(e => {
    const copy = { ...e };
    if (live.has(e.id)) delete copy.ended; else copy.ended = true;
    return copy;
  });
  return out.sort((a, b) => (!!a.ended - !!b.ended) || String(b.firstSeen).localeCompare(String(a.firstSeen)) || b.id - a.id);
}

export function isNew(event, nowIso, days = 7) {
  if (event?.seed) return false; // 第一次建立基準時抓到的舊活動不算「新」
  const t = Date.parse(event?.firstSeen);
  return Number.isFinite(t) && Date.parse(nowIso) - t < days * DAY;
}

export function parseNewsRss(xml) {
  return [...String(xml ?? '').matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const get = re => decode((m[1].match(re) || [, ''])[1]);
    const d = Date.parse(get(/<pubDate>([\s\S]*?)<\/pubDate>/));
    return { title: get(/<title>([\s\S]*?)<\/title>/), link: get(/<link>([\s\S]*?)<\/link>/), date: Number.isFinite(d) ? new Date(d).toISOString() : null };
  }).filter(n => n.title && n.link);
}

const GENRE_LABEL = { kpop: 'K-pop', jpop: 'J-pop' };
export function formatTelegram(events, news) {
  const lines = [];
  if (events?.length) {
    lines.push('🎤 ibon 新演出');
    for (const e of events) lines.push(`• [${GENRE_LABEL[e.genre] ?? '其他'}] ${e.name}\n${e.url}`);
  }
  if (news?.length) {
    if (lines.length) lines.push('');
    lines.push('📰 演唱會新聞');
    for (const n of news) lines.push(`• ${n.title}\n${n.link}`);
  }
  return lines.length ? lines.join('\n') : null;
}
