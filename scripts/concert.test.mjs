import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSitemapIds, classify, toEvent, mergeEvents, isNew, parseNewsRss, formatTelegram, normalize } from '../lab/concert-core.js';

const artists = {
  kpop: ['IVE', 'TWICE', 'SEVENTEEN', 'BLACKPINK', '아이브'],
  jpop: ['YOASOBI', 'Vaundy', '米津玄師'],
  kpopHints: ['K-POP', '韓國'],
  jpopHints: ['J-POP', '日本']
};

test('parseSitemapIds pulls numeric ids', () => {
  const xml = '<urlset><url><loc>https://ticket.ibon.com.tw/ActivityInfo/Details/40158</loc></url><url><loc>https://ticket.ibon.com.tw/ActivityInfo/Details/7</loc></url><url><loc>https://x/other</loc></url></urlset>';
  assert.deepEqual(parseSitemapIds(xml), [40158, 7]);
  assert.deepEqual(parseSitemapIds(''), []);
});

test('normalize folds case and full-width spaces', () => {
  assert.equal(normalize('ＴＷＩＣＥ　Tour'), 'twice tour');
});

test('classify matches Latin names as whole words only', () => {
  assert.deepEqual(classify('2026 IVE WORLD TOUR in TAIPEI', artists), { genre: 'kpop', artist: 'IVE' });
  assert.equal(classify('LIVE in Taipei', artists).genre, null);
  assert.deepEqual(classify('twice 台北場', artists), { genre: 'kpop', artist: 'TWICE' });
  assert.deepEqual(classify('YOASOBI ASIA TOUR', artists), { genre: 'jpop', artist: 'YOASOBI' });
  assert.deepEqual(classify('米津玄師 2027 巡演', artists), { genre: 'jpop', artist: '米津玄師' });
});

test('classify falls back to hints without an artist', () => {
  assert.deepEqual(classify('日本迷幻搖滾樂團 Gateballers 台北公演', artists), { genre: 'jpop', artist: null });
  assert.deepEqual(classify('話劇 雷雨', artists), { genre: null, artist: null });
});

test('toEvent builds an event or rejects bad payloads', () => {
  const ev = toEvent({ StatusCode: 0, Item: { ActivityID: 40158, ActivityName: 'YOASOBI 台北', ActivityImageURL: 'https://img/x.png', ActivityCategoryCode: 'entertainment' } }, artists, '2026-12-12T00:00:00Z');
  assert.equal(ev.id, 40158);
  assert.equal(ev.url, 'https://ticket.ibon.com.tw/ActivityInfo/Details/40158');
  assert.equal(ev.genre, 'jpop');
  assert.equal(ev.platform, 'ibon');
  assert.equal(ev.firstSeen, '2026-12-12T00:00:00Z');
  assert.equal(toEvent({ StatusCode: 1, Item: null }, artists, 'x'), null);
  assert.equal(toEvent(null, artists, 'x'), null);
  assert.equal(toEvent({ StatusCode: 0, Item: { ActivityID: 9, ActivityName: '日本籃球友誼賽', ActivityCategoryCode: 'sport' } }, artists, 'x').genre, null);
  assert.equal(toEvent({ StatusCode: 0, Item: { ActivityID: 1, ActivityName: '' } }, artists, 'x'), null);
});

test('mergeEvents keeps old, adds new, marks gone as ended', () => {
  const prev = [{ id: 1, name: 'a', firstSeen: 't0' }, { id: 2, name: 'b', firstSeen: 't0', ended: true }];
  const fresh = [{ id: 3, name: 'c', firstSeen: 't1' }];
  const out = mergeEvents(prev, fresh, [2, 3]);
  assert.deepEqual(out.map(e => [e.id, !!e.ended]), [[3, false], [2, false], [1, true]]);
});

test('isNew uses a 7-day window', () => {
  const now = '2026-12-12T00:00:00Z';
  assert.equal(isNew({ firstSeen: '2026-12-05T00:00:01Z' }, now), true);
  assert.equal(isNew({ firstSeen: '2026-12-04T23:59:59Z' }, now), false);
  assert.equal(isNew({}, now), false);
  assert.equal(isNew({ firstSeen: now, seed: true }, now), false);
});

test('parseNewsRss reads items', () => {
  const xml = '<rss><channel><item><title>TXT 高雄演唱會 &amp; 開賣</title><link>https://n/1</link><pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
  assert.deepEqual(parseNewsRss(xml), [{ title: 'TXT 高雄演唱會 & 開賣', link: 'https://n/1', date: '2026-12-12T10:00:00.000Z' }]);
  assert.deepEqual(parseNewsRss('garbage'), []);
});

test('formatTelegram returns null when nothing to say', () => {
  assert.equal(formatTelegram([], []), null);
  const msg = formatTelegram([{ name: 'IVE 台北', genre: 'kpop', url: 'https://u' }], [{ title: 'n', link: 'https://l' }]);
  assert.match(msg, /IVE 台北/);
  assert.match(msg, /K-pop/);
  assert.match(msg, /https:\/\/l/);
});
