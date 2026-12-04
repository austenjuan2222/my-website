import test from 'node:test';
import assert from 'node:assert/strict';
import {
  categories,
  escapeHtml,
  safeImage,
  safeSource,
  validWear,
  timeMinutes,
  validClass,
  overlapping,
  scheduleWindow,
  calendarText,
} from '../lab/upgrade-core.js';

// 2026-12-04 是星期五；2026-12-05 週六；2026-12-07 週一（本地時間）
const FRIDAY = new Date(2026, 11, 4, 10, 15, 0, 0);
const SATURDAY = new Date(2026, 11, 5, 10, 0, 0, 0);
const utf8 = new TextEncoder();

/* ---------- safeImage：合法來源 vs 惡意來源 ---------- */

test('safeImage 接受三個白名單 https 圖床', () => {
  for (const ok of [
    'https://images.wear2.jp/coordinate/a/image.jpg',
    'https://cdn.wimg.jp/i/abc/def.jpg',
    'https://c.imgz.jp/42/shirt.jpg',
    'https://images.wear2.jp/x.png?size=m#frag',
  ]) assert.equal(safeImage(ok), true, ok);
});

test('safeImage 拒絕惡意/非白名單/非 https 來源', () => {
  for (const bad of [
    'http://images.wear2.jp/x.jpg',                       // 非 https
    'https://images.wear2.jp.evil.test/x.jpg',            // 假網域
    'https://evil.test/images.wear2.jp/x.jpg',            // 路徑偽裝
    'https://images.wear2.jp@evil.test/x.jpg',            // @ 欺騙，hostname 其實是 evil.test
    'https://user@images.wear2.jp/x.jpg',                 // userinfo
    'https://user:pass@cdn.wimg.jp/x.jpg',                // userinfo
    'https://evil.test/x.jpg',
    'https://cdn.wimg.jp.evil.test/x.jpg',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',                         // own=false 不接受 data URL
    '//images.wear2.jp/x.jpg',                            // 無 protocol
    'not a url',
    '',
    null,
    undefined,
  ]) assert.equal(safeImage(bad), false, String(bad));
});

test('safeImage own=true 只接受 jpeg/png/webp base64 data URL 且長度 < 2_000_000', () => {
  assert.equal(safeImage('data:image/jpeg;base64,/9j/4AAQSkZJRg==', true), true);
  assert.equal(safeImage('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==', true), true);
  assert.equal(safeImage('data:image/webp;base64,UklGRhIAAABXRUJQVlA4', true), true);
  assert.equal(safeImage('data:image/svg+xml;base64,PHN2Zy8+', true), false);   // svg 不允許
  assert.equal(safeImage('data:image/gif;base64,R0lGODdh', true), false);       // gif 不允許
  assert.equal(safeImage('data:text/html;base64,PGI+', true), false);
  assert.equal(safeImage('data:image/png;base64,', true), false);               // 空內容
  assert.equal(safeImage('data:image/png;base64,AA AA', true), false);          // 非法 base64
  assert.equal(safeImage('data:image/png;base64,AAA!', true), false);
  assert.equal(safeImage('data:image/png;base64,AAAA,extra', true), false);
  assert.equal(safeImage('https://images.wear2.jp/x.jpg', true), false);        // own=true 只吃 data URL
  assert.equal(safeImage('data:image/png;base64,' + 'A'.repeat(2_000_000), true), false); // 超長
  assert.equal(safeImage('data:image/png;base64,AAAA', false), false);
});

/* ---------- safeSource：合法來源 vs 惡意來源 ---------- */

test('safeSource 只接受 https://wear.jp 的 /item/<id>/ 或 /<帳號>/<id>/', () => {
  assert.equal(safeSource('https://wear.jp/item/42/'), true);
  assert.equal(safeSource('https://wear.jp/item/12345/'), true);
  assert.equal(safeSource('https://wear.jp/user-name/99/'), true);
  assert.equal(safeSource('https://wear.jp/some_user/77/'), true);
  assert.equal(safeSource('https://wear.jp/ITEM/42/'), true); // 合法帳號路徑，不把 ITEM 當保留字
  for (const bad of [
    'http://wear.jp/item/42/',                 // 非 https
    'https://www.wear.jp/item/42/',            // 子網域不符
    'https://wear.jp.evil.test/item/42/',      // 假網域
    'https://wear.jp@evil.test/item/42/',      // @ 欺騙
    'https://user@wear.jp/item/42/',           // userinfo
    'https://user:pass@wear.jp/item/42/',      // userinfo
    'https://evil.test/item/42/',
    'https://wear.jp/item/42',                 // 缺尾斜線
    'https://wear.jp/item/abc/',               // id 非數字
    'https://wear.jp/item/42/extra/',          // 多餘路徑
    'https://wear.jp/item//',                  // 空 id
    'https://wear.jp/item/42/x',               // 無尾斜線
    'javascript:alert(1)',
    '//wear.jp/item/42/',                      // 無 protocol
    'not a url',
    '',
    null,
    undefined,
  ]) assert.equal(safeSource(bad), false, String(bad));
});

/* ---------- validWear ---------- */

const GOOD_IMAGE = 'https://c.imgz.jp/42/shirt.jpg';
const GOOD_SOURCE = 'https://wear.jp/item/42/';
const goodWear = (over = {}) => ({
  id: '42', kind: 'item', title: 'ニット セーター', category: 'tops', image: GOOD_IMAGE, source: GOOD_SOURCE, ...over,
});

test('validWear 接受合法 item / look', () => {
  assert.equal(validWear(goodWear()), true);
  assert.equal(validWear(goodWear({ kind: 'look', category: 'looks', source: 'https://wear.jp/user/42/' })), true);
  assert.equal(validWear(goodWear({ title: 'x'.repeat(220) })), true);           // title 長度上限 220
  assert.equal(validWear(goodWear({ id: 'x'.repeat(79) })), true);               // id 長度上限 79
  assert.equal(validWear(goodWear({ image: 'https://images.wear2.jp/a/b.png', source: 'https://wear.jp/item/1/' })), true);
});

test('validWear 拒絕非法欄位與惡意來源', () => {
  assert.equal(validWear(null), false);
  assert.equal(validWear(undefined), false);
  const bad = [
    null, undefined, 'x', 42, {},
    goodWear({ id: 42 }),
    goodWear({ id: 'x'.repeat(80) }),
    goodWear({ kind: 'other' }),
    goodWear({ kind: 'ITEM' }),
    goodWear({ title: 123 }),
    goodWear({ title: 'x'.repeat(221) }),
    goodWear({ category: 'unknown' }),
    goodWear({ category: 'toString' }),          // 原型污染 key 不算分類
    goodWear({ category: '__proto__' }),
    goodWear({ category: 'TOPS' }),
    // 惡意圖片來源
    goodWear({ image: 'http://c.imgz.jp/x.jpg' }),
    goodWear({ image: 'https://c.imgz.jp.evil.test/x.jpg' }),
    goodWear({ image: 'https://evil.test/x.jpg' }),
    goodWear({ image: 'https://c.imgz.jp@evil.test/x.jpg' }),
    goodWear({ image: 'https://user@c.imgz.jp/x.jpg' }),
    goodWear({ image: 'javascript:alert(1)' }),
    goodWear({ image: 'data:image/png;base64,AAAA' }),
    goodWear({ image: '' }),
    // 惡意商品來源
    goodWear({ source: 'https://wear.jp.evil.test/item/42/' }),
    goodWear({ source: 'https://wear.jp@evil.test/item/42/' }),
    goodWear({ source: 'https://user@wear.jp/item/42/' }),
    goodWear({ source: 'https://evil.test/item/42/' }),
    goodWear({ source: 'http://wear.jp/item/42/' }),
    goodWear({ source: 'https://wear.jp/item/42' }),
    goodWear({ source: 'https://wear.jp/item/abc/' }),
    goodWear({ source: 'javascript:alert(1)' }),
  ];
  for (const item of bad) assert.ok(!validWear(item), JSON.stringify(item));
});

test('validWear 缺少必要欄位即失敗', () => {
  for (const key of ['id', 'kind', 'title', 'category', 'image', 'source']) {
    const item = goodWear(); delete item[key];
    assert.ok(!validWear(item), `缺少 ${key}`);
  }
});

test('categories 提供六個既有分類', () => {
  assert.deepEqual(Object.keys(categories).sort(), ['accessories', 'bottoms', 'looks', 'outerwear', 'shoes', 'tops']);
});

/* ---------- escapeHtml ---------- */

test('escapeHtml 逸出 & < > " \'', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
});

/* ---------- timeMinutes ---------- */

test('timeMinutes 合法時間換算為分鐘', () => {
  assert.equal(timeMinutes('00:00'), 0);
  assert.equal(timeMinutes('09:30'), 570);
  assert.equal(timeMinutes('07:05'), 425);
  assert.equal(timeMinutes('12:00'), 720);
  assert.equal(timeMinutes('23:59'), 1439);
});

test('timeMinutes 無效時間回傳 NaN', () => {
  const invalid = [
    '24:00', '24:01', '25:00', '99:99',       // 小時超界
    '12:60', '12:61', '23:60',                // 分鐘超界
    '1:00', '01:0', '1:000', '12:5',          // 不是 HH:MM
    '12:00:00', '12', '12:', ':00', ':',      // 格式錯誤
    '12:00x', 'x12:00', '12:0a', 'a2:00',     // 非數字
    '12.5:00', '12:00.5', '-1:00', '12:-5',   // 小數/負數
    ' 12:00', '12:00 ', '12 :00',             // 多餘空白
    '', 'abc', 'NaN', null, undefined, 12, {}, [],
  ];
  for (const value of invalid) assert.ok(Number.isNaN(timeMinutes(value)), JSON.stringify(value));
});

/* ---------- validClass ---------- */

const goodClass = (over = {}) => ({ name: '電路學', day: 5, start: '09:00', end: '12:00', room: 'E301', ...over });

test('validClass 接受合法課程', () => {
  assert.equal(validClass(goodClass()), true);
  assert.equal(validClass(goodClass({ day: 0 })), true);
  assert.equal(validClass(goodClass({ day: 6 })), true);
  assert.equal(validClass(goodClass({ name: 'x'.repeat(60) })), true);
  assert.equal(validClass(goodClass({ name: '  課名  ' })), true);
  assert.equal(validClass(goodClass({ room: '' })), true);
  assert.equal(validClass(goodClass({ room: 'x'.repeat(60) })), true);
  assert.equal(validClass(goodClass({ start: '00:00', end: '23:59' })), true);
});

test('validClass 拒絕無效課程', () => {
  const bad = [
    null, undefined, {}, 'x', 42,
    goodClass({ name: '' }),
    goodClass({ name: '   ' }),                 // trim 後為空
    goodClass({ name: 42 }),
    goodClass({ name: 'x'.repeat(61) }),
    goodClass({ day: -1 }),
    goodClass({ day: 7 }),
    goodClass({ day: 1.5 }),
    goodClass({ day: '1' }),
    goodClass({ day: NaN }),
    goodClass({ start: '24:00' }),              // 無效時間
    goodClass({ start: '09:60' }),
    goodClass({ start: '9:00' }),
    goodClass({ start: '09:00', end: '09:00' }),// start 必須 < end
    goodClass({ start: '12:00', end: '09:00' }),
    goodClass({ end: '24:00' }),
    goodClass({ end: undefined }),
    goodClass({ room: 42 }),
    goodClass({ room: 'x'.repeat(61) }),
  ];
  for (const c of bad) assert.ok(!validClass(c), JSON.stringify(c));
});

/* ---------- overlapping：相鄰非重疊 ---------- */

test('overlapping 相鄰課程不算重疊', () => {
  const c = goodClass({ name: '本堂', day: 3, start: '09:00', end: '10:00' });
  // 相鄰：前一堂結束 == 本堂開始；本堂結束 == 後一堂開始
  assert.equal(overlapping(c, [goodClass({ name: '前', day: 3, start: '08:00', end: '09:00' })]), false);
  assert.equal(overlapping(c, [goodClass({ name: '後', day: 3, start: '10:00', end: '11:00' })]), false);
  assert.equal(overlapping(c, [
    goodClass({ name: '前', day: 3, start: '08:00', end: '09:00' }),
    goodClass({ name: '後', day: 3, start: '10:00', end: '11:00' }),
  ]), false);
  // 空課表
  assert.equal(overlapping(c, []), false);
  // 不同日不重疊
  assert.equal(overlapping(c, [goodClass({ name: '他日', day: 4, start: '09:00', end: '10:00' })]), false);
});

test('overlapping 真正重疊才算', () => {
  const c = goodClass({ name: '本堂', day: 3, start: '09:00', end: '10:00' });
  assert.equal(overlapping(c, [goodClass({ day: 3, start: '09:30', end: '10:30' })]), true);  // 尾端重疊
  assert.equal(overlapping(c, [goodClass({ day: 3, start: '08:30', end: '09:30' })]), true);  // 頭端重疊
  assert.equal(overlapping(c, [goodClass({ day: 3, start: '09:15', end: '09:45' })]), true);  // 包含
  assert.equal(overlapping(c, [goodClass({ day: 3, start: '08:00', end: '12:00' })]), true);  // 被包含
  assert.equal(overlapping(c, [goodClass({ day: 3, start: '09:00', end: '10:00' })]), true);  // 完全相同
});

/* ---------- scheduleWindow ---------- */

test('scheduleWindow 週五：當前上課 + 下堂課', () => {
  assert.equal(FRIDAY.getDay(), 5);
  const classes = [
    goodClass({ name: '當前課', day: 5, start: '09:00', end: '12:00', room: 'A' }),
    goodClass({ name: '下堂課', day: 5, start: '13:00', end: '15:00', room: 'B' }),
    goodClass({ name: '週一課', day: 1, start: '09:00', end: '10:00', room: 'C' }),
  ];
  const r = scheduleWindow(classes, FRIDAY); // 週五 10:15
  assert.deepEqual(r.active.map(c => c.name), ['當前課']);
  assert.equal(r.active[0].room, 'A');
  assert.equal(r.active[0].startAt, new Date(2026, 11, 4, 9, 0).getTime());
  assert.equal(r.active[0].endAt, new Date(2026, 11, 4, 12, 0).getTime());
  assert.equal(r.next.name, '下堂課');                                   // 下堂課
  assert.equal(r.next.startAt, new Date(2026, 11, 4, 13, 0).getTime());
  assert.equal(r.minutes, 165);                                          // 10:15 → 13:00
});

test('scheduleWindow 已下課不列入；未開始的本日課列為 next', () => {
  const classes = [goodClass({ name: '早八', day: 5, start: '08:00', end: '09:00' })];
  const r = scheduleWindow(classes, FRIDAY); // 10:15，已過
  assert.deepEqual(r.active, []);
  assert.equal(r.next.startAt, new Date(2026, 11, 11, 8, 0).getTime());  // 下週五
  const classes2 = [goodClass({ name: '午課', day: 5, start: '11:00', end: '12:00' })];
  const r2 = scheduleWindow(classes2, FRIDAY);
  assert.equal(r2.next.name, '午課');
  assert.equal(r2.next.startAt, new Date(2026, 11, 4, 11, 0).getTime());
  assert.equal(r2.minutes, 45);
});

test('scheduleWindow 週末跨週：週六 → 下週一', () => {
  assert.equal(SATURDAY.getDay(), 6);
  const classes = [
    goodClass({ name: '週五課', day: 5, start: '09:00', end: '10:00' }),
    goodClass({ name: '週一課', day: 1, start: '09:00', end: '10:00' }),
  ];
  const r = scheduleWindow(classes, SATURDAY); // 週六 10:00
  assert.deepEqual(r.active, []);
  assert.equal(r.next.name, '週一課');         // 週五已過、下週五更晚，週一優先
  const d = new Date(r.next.startAt);
  assert.equal(d.getDay(), 1);                 // 星期一
  assert.equal(d.getDate(), 7);                // 2026-12-07
  assert.equal(d.getHours(), 9);
  assert.equal(r.next.startAt, new Date(2026, 11, 7, 9, 0).getTime());
  assert.equal(r.minutes, 2820);               // 週六 10:00 → 週一 09:00
  // 週日也跨週
  const sunday = new Date(2026, 11, 6, 10, 0, 0, 0);
  assert.equal(scheduleWindow(classes, sunday).next.name, '週一課');
});

test('scheduleWindow 空課表與全無效課表', () => {
  const empty = { active: [], next: null, minutes: null };
  assert.deepEqual(scheduleWindow([], FRIDAY), empty);
  assert.deepEqual(scheduleWindow([{ name: '', day: 99, start: 'x', end: 'y', room: '' }], FRIDAY), empty);
  assert.deepEqual(scheduleWindow([], FRIDAY), empty);
});

/* ---------- calendarText ---------- */

const unfold = s => s.replace(/\r\n /g, '');
const linesOf = s => s.split('\r\n');

test('calendarText 輸出 VCALENDAR 與每週 18 次的 VEVENT', () => {
  const out = calendarText([goodClass()], FRIDAY);
  assert.ok(out.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(out.endsWith('END:VCALENDAR\r\n'));
  assert.ok(out.includes('BEGIN:VEVENT') && out.includes('END:VEVENT'));
  assert.ok(out.includes('RRULE:FREQ=WEEKLY;COUNT=18'));
  // 無效課被過濾，不產生額外 VEVENT
  const withInvalid = calendarText([goodClass(), goodClass({ name: '', day: 99, start: 'x', end: 'y' })], FRIDAY);
  assert.equal((withInvalid.match(/BEGIN:VEVENT/g) || []).length, 1);
});

test('calendarText 轉義 CRLF / 逗號 / 分號（含 backslash）', () => {
  const cls = goodClass({
    name: '電,機;基礎\r\n第二行',
    room: 'E301,主;館\r\nB',
  });
  const out = unfold(calendarText([cls], FRIDAY));
  assert.ok(out.includes('SUMMARY:電\\,機\\;基礎\\n第二行'), 'SUMMARY 逸出 CRLF/逗號/分號');
  assert.ok(out.includes('LOCATION:E301\\,主\\;館\\nB'), 'LOCATION 逸出 CRLF/逗號/分號');
  const summary = linesOf(out).find(line => line.startsWith('SUMMARY:'));
  assert.equal(summary, 'SUMMARY:電\\,機\\;基礎\\n第二行');
  const injection = calendarText([goodClass({name:'課程\r\nBEGIN:VEVENT',room:'E301'})], FRIDAY);
  assert.equal(linesOf(unfold(injection)).filter(line => line === 'BEGIN:VEVENT').length, 1);
  // CRLF、CR、LF 都轉成 literal \n
  const variants = unfold(calendarText([
    goodClass({ name: 'a\r\nb', room: 'x' }),
    goodClass({ name: 'a\rb', room: 'x', start: '13:00', end: '14:00' }),
    goodClass({ name: 'a\nb', room: 'x', start: '15:00', end: '16:00' }),
  ], FRIDAY));
  assert.ok(variants.includes('SUMMARY:a\\nb'));
  assert.equal(variants.split('SUMMARY:a\\nb').length - 1, 3);
  // backslash 先逸出，避免與 ICS 逸出混淆
  const bs = unfold(calendarText([goodClass({ name: 'a\\b,c', room: 'd\\;e' })], FRIDAY));
  assert.ok(bs.includes('SUMMARY:a\\\\b\\,c'));
  assert.ok(bs.includes('LOCATION:d\\\\\\;e'));
  // 逗號與分號在 SUMMARY 不可裸出
  assert.ok(!/SUMMARY:[^\r\n]*(?<!\\)[,;]/.test(out));
});

test('calendarText 日期取下一次開始；今天已過 +7 天', () => {
  assert.equal(FRIDAY.getDay(), 5);
  // 週五 10:15 現在；本堂 09:00 今天已過 → 下週五
  const passed = linesOf(unfold(calendarText([goodClass({ name: 'x', day: 5, start: '09:00', end: '10:00' })], FRIDAY)));
  assert.ok(passed.includes('DTSTART:20261211T090000'), '今天已過會加7天');
  assert.ok(passed.includes('DTEND:20261211T100000'));
  // 本堂 11:00 今天尚未開始 → 今天
  const upcoming = linesOf(unfold(calendarText([goodClass({ name: 'x', day: 5, start: '11:00', end: '12:00' })], FRIDAY)));
  assert.ok(upcoming.includes('DTSTART:20261204T110000'), '今天尚未開始用今天');
  assert.ok(upcoming.includes('DTEND:20261204T120000'));
  // 其他日子取下一次出現
  const monday = linesOf(unfold(calendarText([goodClass({ name: 'x', day: 1, start: '09:00', end: '10:00' })], FRIDAY)));
  assert.ok(monday.includes('DTSTART:20261207T090000'));
  // DTSTAMP 存在
  assert.ok(passed.some(l => /^DTSTAMP:\d{8}T\d{6}Z$/.test(l)));
  assert.ok(passed.some(l => /^UID:.+@mengjie$/.test(l)));
});

test('calendarText 每行 UTF-8 不超過 75 bytes（ICS folding）', () => {
  const classes = [
    goodClass({ name: '週'.repeat(58) + ',;', day: 1, start: '09:00', end: '10:00', room: '教室'.repeat(30) }),
    goodClass({ name: 'a'.repeat(60), day: 2, start: '09:00', end: '10:00', room: 'é'.repeat(30) }),
    goodClass({ name: '🙂'.repeat(20), day: 3, start: '09:00', end: '10:00', room: '' }),
  ];
  const out = calendarText(classes, FRIDAY);
  for (const line of linesOf(out)) {
    assert.ok(utf8.encode(line).length <= 75, `line too long (${utf8.encode(line).length}): ${line}`);
  }
  // 輸入本身不含 CR/LF，因此所有 CRLF 皆為記錄分隔或折行；折行續行以空白開頭
  assert.ok(out.includes('\r\n '), '長行有折行');
  // 解折行後內容完整
  const flat = unfold(out);
  assert.ok(flat.includes('週'.repeat(58) + '\\,\\;'));
  assert.ok(flat.includes('教室'.repeat(30)));
  assert.ok(flat.includes('a'.repeat(60)));
  assert.ok(flat.includes('🙂'.repeat(20)));
  // 用 CRLF 分隔
  assert.ok(!/\r(?!\n)/.test(out) && !/(?<!\r)\n/.test(out));
});
