// 由 GitHub Actions 執行：讀 ibon 公開活動清單與 Google 新聞 RSS，更新 concerts.json，
// 有新的 K-pop／J-pop 演出就推 Telegram（沒設 TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID 就略過）。
// 合規：不讀拓元／KKTIX、不碰餘票介面；ibon 每次最多 MAX_DETAILS 筆、每筆間隔 ≥1 秒，只抓沒看過的活動。
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parseSitemapIds, toEvent, mergeEvents, parseNewsRss, classify, formatTelegram } from '../lab/concert-core.js';

const root = new URL('../', import.meta.url);
const OUT = new URL('concerts.json', root);
const SEEN = new URL('data/concert-news-seen.json', root);
const ARTISTS = new URL('data/concert-artists.json', root);
const SITEMAP = 'https://ticket.ibon.com.tw/api/Sitemap/Activities';
const DETAIL = 'https://ticket.ibon.com.tw/api/ActivityInfo/GetDetailData?id=';
const NEWS = 'https://news.google.com/rss/search?q=' + encodeURIComponent('演唱會 開賣 when:7d') + '&hl=zh-TW&gl=TW&ceid=TW:zh-Hant';
const MAX_DETAILS = Number(process.env.MAX_DETAILS || 40);
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; concert-radar; personal site, low frequency)' };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJson = async (url, fallback) => { try { return JSON.parse(await readFile(url, 'utf8')); } catch { return fallback; } };
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 12);

async function getText(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function sendTelegram(text) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!token || !chat) { console.log('沒設定 Telegram，略過通知'); return; }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text: text.slice(0, 3900), disable_web_page_preview: true })
  });
  console.log('Telegram', res.status);
}

const now = new Date().toISOString();
const artists = await readJson(ARTISTS, {});
const prevFile = await readJson(OUT, null);
const firstRun = !prevFile;
const prev = prevFile?.events ?? [];
const known = new Set(prev.map(e => e.id));

// 1. ibon 活動
let liveIds = prev.filter(e => !e.ended).map(e => e.id);
const fresh = [];
try {
  liveIds = parseSitemapIds(await getText(SITEMAP));
  const todo = liveIds.filter(id => !known.has(id)).slice(0, MAX_DETAILS);
  for (const id of todo) {
    try {
      const ev = toEvent(JSON.parse(await getText(DETAIL + id)), artists, now);
      if (ev) fresh.push(firstRun ? { ...ev, seed: true } : ev);
    } catch (err) { console.warn('跳過', id, err.message); }
    await sleep(1100);
  }
  console.log(`ibon：清單 ${liveIds.length} 檔，新抓 ${fresh.length}／${todo.length}`);
} catch (err) { console.warn('ibon 清單讀取失敗，沿用舊資料：', err.message); }

const events = mergeEvents(prev, fresh, liveIds);
// 先前抓不到詳情的新 ID 會在下次執行補抓；避免把「沒抓到」誤當成下架
// 只有活動有變動才改檔，避免每 6 小時都產生一個 commit
if (firstRun || JSON.stringify(events) !== JSON.stringify(prev)) {
  await writeFile(OUT, JSON.stringify({ updated: now, source: 'ibon 公開活動清單', events }, null, 2) + '\n');
}

// 2. 新聞（只進 Telegram，不公開放在網站）
const seenList = await readJson(SEEN, null);
const seen = new Set(seenList ?? []);
let news = [];
try {
  news = parseNewsRss(await getText(NEWS)).filter(n => classify(n.title, artists).genre && !seen.has(hash(n.link)));
} catch (err) { console.warn('新聞讀取失敗：', err.message); }
for (const n of news) seen.add(hash(n.link));
if (news.length || !seenList) await writeFile(SEEN, JSON.stringify([...seen].slice(-400)) + '\n');

// 3. 通知：第一次執行只建立基準，不推播
const notifyEvents = fresh.filter(e => e.genre);
const msg = formatTelegram(firstRun ? [] : notifyEvents, seenList ? news.slice(0, 8) : []);
if (msg) await sendTelegram(msg); else console.log('沒有新的 K-pop／J-pop 消息');
