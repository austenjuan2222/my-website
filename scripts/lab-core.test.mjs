import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { wrap, cardBounds, centerIndex, ease, randomCode, progressToPos, wheelDelta, gridRect, crossJump, gridEase, pickNews } from '../lab/lab-core.js';
import { works } from '../lab/works.js';

// wrap 落在 [-span/2, span/2)
assert.equal(wrap(0, 10), 0);
assert.equal(wrap(6, 10), -4);
assert.equal(wrap(-6, 10), 4);
assert.equal(wrap(25, 10), -5);

// 卡片高度：中間最高、外側最矮
const H = 1000;
const mid = cardBounds(0, H, false), out = cardBounds(0.45, H, false);
assert.ok(Math.abs((mid.bottom - mid.top) / H - 0.442) < 0.01, `中心卡 ${(mid.bottom - mid.top) / H}`);
assert.ok(Math.abs((out.bottom - out.top) / H - 0.337) < 0.02, `外側卡 ${(out.bottom - out.top) / H}`);
assert.ok(out.top <= mid.top, '外側卡上緣微微上翹');
assert.equal(cardBounds(0, H, true).top, 260);

assert.equal(centerIndex([0.3, -0.05, 0.2]), 1);
assert.equal(centerIndex([]), -1);

let p = 0;
for (let i = 0; i < 200; i++) p = ease(p, 1, 1 / 60);
assert.ok(Math.abs(p - 1) < 1e-3);
assert.equal(ease(0.5, 0.5, 1 / 60), 0.5);

for (let i = 0; i < 100; i++) assert.match(randomCode(Math.random), /^[A-Z0-9]{2,3} [A-Z0-9]{3,4}$/);

assert.equal(progressToPos(0, 10), 0);
assert.equal(progressToPos(1, 10), 9);
assert.equal(progressToPos(-1, 10), 0);
assert.equal(progressToPos(2, 10), 9);

assert.equal(works.length, 22);
assert.deepEqual(works.map(w => w.id), ['aiot','fitting','fighter','rps','weather','pet','table','leaderboard','journey','freeway','shot','palette','aurora','pulse-tiles','redred','focus','countdown','breath','kana','sound','squeeze','clock']);
assert.ok(!works.some(w => w.id === 'designs'), '設計版本不再是作品項目');
for (const [file, cardClasses] of [
  ['ribbon', ['mp-work-card']],
  ['sphere', ['mp-work-card', 'mp-work-row']],
]) {
  const html = readFileSync(new URL(`../designs/${file}.html`, import.meta.url), 'utf8');
  for (const cardClass of cardClasses) {
    const links = [...html.matchAll(new RegExp(`class="${cardClass}" href="\\.\\./([^"]+)"`, 'g'))].map(match => match[1]);
    assert.deepEqual(links, works.map(work => work.href), `${file} ${cardClass}`);
  }
}
{
  const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const list = home.match(/<div id="lab-work-list"[^>]*>(.*?)<\/div>/s)[1];
  const opens = [...list.matchAll(/data-open="(\d+)">([A-Z]+ [A-Z]+)/g)];
  assert.deepEqual(opens.map(m => Number(m[1])), works.map((_, i) => i), '首頁作品清單按鈕要涵蓋每件作品');
  assert.deepEqual(opens.map(m => m[2]), works.map(w => w.code), '首頁作品清單代號要跟 works.js 一致');
}
for (const w of works) {
  assert.match(w.code, /^[A-Z]{3,8} [A-Z]{3,8}$/, w.code);
  for (const k of ['title', 'desc', 'href', 'img']) assert.ok(w[k], `${w.code} 缺 ${k}`);
}
// 滾輪：取較大的軸，手機 ×2
assert.ok(Math.abs(wheelDelta(100, 10, false) - 0.042) < 1e-9);
assert.ok(Math.abs(wheelDelta(5, -100, false) + 0.042) < 1e-9);
assert.ok(Math.abs(wheelDelta(100, 0, true) - 0.084) < 1e-9);

// 格線：卡寬 .13W、比例 .68、整體置中
const g0 = gridRect(0, 1000, 800), g4 = gridRect(4, 1000, 800), g5 = gridRect(5, 1000, 800), g9 = gridRect(7, 1000, 800);
assert.ok(Math.abs(g0.w - 130) < 1e-9 && Math.abs(g0.h - 130 / 0.68) < 1e-9);
assert.ok(Math.abs((g0.x + g4.x + g4.w) / 2 - 500) < 1e-6, '橫向置中');
assert.ok(Math.abs((g0.y + g9.y + g9.h) / 2 - 400) < 1e-6, '縱向置中');
assert.equal(g5.x, g0.x); assert.ok(g5.y > g0.y + g0.h);
// 作品多（19 件）時：桌機多開欄，卡片不小於 110px，全部在畫面內、不重疊
{
  const n = 19, W = 1440, H = 860;
  const rs = Array.from({ length: n }, (_, i) => gridRect(i, W, H, n));
  assert.ok(rs[0].w >= 110, `卡寬 ${rs[0].w}`);
  for (const r of rs) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, JSON.stringify(r));
  assert.equal(new Set(rs.map(r => `${Math.round(r.x)},${Math.round(r.y)}`)).size, n);
  const phone = Array.from({ length: n }, (_, i) => gridRect(i, 390, 844, n));
  for (const r of phone) assert.ok(r.x >= 0 && r.x + r.w <= 390, '手機不超出寬度');
}

for (let i = 0; i < 50; i++) { const j = crossJump(Math.random); assert.ok(j >= 3 && j <= 6 && Number.isInteger(j)); }
assert.equal(crossJump(() => 0), 3); assert.equal(crossJump(() => 0.999), 6);

assert.ok(Math.abs(gridEase(0, 1, 1 / 60) - 0.12) < 1e-9);
const news = pickNews([{ title: ' A ', link: 'https://x.test/a', date: '2026-12-12T10:00:00Z' }, { title: 'bad', link: 'javascript:alert(1)', date: 'x' }, { title: 'nolink' }, null, { title: 'B', link: 'http://x.test/b', date: 'oops' }, { title: 'C', link: 'https://x.test/c' }, { title: 'D', link: 'https://x.test/d' }], 3);
assert.deepEqual(news.map(n => n.title), ['A', 'B', 'C']);
assert.equal(news[0].date, '2026-12-12'); assert.equal(news[1].date, '');
assert.deepEqual(pickNews({}), []); assert.deepEqual(pickNews(null), []);
console.log('lab-core: all pass');
// 現在共 10 件作品，每張卡的位置都不同，且在桌面及手機的可用區域內。
for (const [W,H] of [[1280,720],[390,844]]) {
  const rects=Array.from({length:works.length},(_,i)=>gridRect(i,W,H,works.length));
  assert.equal(new Set(rects.map(r=>`${r.x},${r.y}`)).size,works.length);
  for (const r of rects) { assert.ok(r.w>0 && r.h>0); assert.ok(r.x>=0 && r.y>=0 && r.x+r.w<=W && r.y+r.h<=H); }
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
    const a=rects[i],b=rects[j];assert.ok(a.x+a.w<=b.x+.001||b.x+b.w<=a.x+.001||a.y+a.h<=b.y+.001||b.y+b.h<=a.y+.001);
  }
}

// 學習歷程頁：作品數跟首頁一致，每件作品都有入口；遊戲／天氣頁不再出現舊的「x/08」編號
{
  const journey = readFileSync(new URL('../journey.html', import.meta.url), 'utf8');
  assert.equal(Number(journey.match(/data-works="(\d+)"/)?.[1]), works.length);
  for (const w of works.filter(w => w.id !== 'journey')) assert.ok(journey.includes(`href="${w.href}"`), `journey 缺少 ${w.href}`);
  for (const page of ['game.html', 'rps.html', 'weather.html']) {
    assert.ok(!/\d{2}\/08/.test(readFileSync(new URL('../' + page, import.meta.url), 'utf8')), `${page} 還有 x/08 舊編號`);
  }
}

// 首頁有踏拍／REDRED 入口，且各用自己的海報（12-22 早上曾因共用極光琴海報看起來重複而拿掉）
{
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!index.includes('fb-quick'), '首頁不放臨時膠囊按鈕');
  for (const [id, href] of [['pulse-tiles', 'pulse-tiles.html'], ['redred', 'aurora.html?mode=redred']]) {
    assert.ok(index.includes(`id="work-${id}" href="${href}"><img src="lab/img/poster-${id}.jpg"`), `首頁缺 ${id} 入口`);
    assert.ok(existsSync(new URL(`../lab/img/poster-${id}.jpg`, import.meta.url)), `缺 poster-${id}.jpg`);
  }
  assert.equal(new Set(works.map(w => w.img)).size, works.length, '每件作品海報不重複');
}
