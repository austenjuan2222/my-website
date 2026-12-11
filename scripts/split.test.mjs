import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// 從合併後的 dining-bill.js 取出純函式 calcSplit 來測
const html = readFileSync(new URL('../lab/dining-bill.js', import.meta.url), 'utf8');
const src = html.slice(html.indexOf('function validPeople'), html.indexOf('window.calcSplit'));
const calcSplit = new Function(src + '; return calcSplit;')();

// 不進位：100 元 3 人，加總要剛好 100，餘數給第 1 位
const r = calcSplit({ mode: 'even', total: 100, people: 3, roundUp: false });
assert.deepEqual(r.rows.map(x => x.amount), [33.34, 33.33, 33.33]);
assert.equal(r.collected, 100);
assert.equal(r.extra, 0);
// 進位照舊
assert.deepEqual(calcSplit({ mode: 'even', total: 100, people: 3, roundUp: true }).rows.map(x => x.amount), [34, 34, 34]);
// 人數要是 1–100 的整數
assert.equal(calcSplit({ mode: 'even', total: 100, people: 2.7, roundUp: true }), null);
assert.equal(calcSplit({ mode: 'even', total: 100, people: 0, roundUp: true }), null);
assert.equal(calcSplit({ mode: 'even', total: 100, people: 2000000, roundUp: true }), null);
assert.equal(calcSplit({ mode: 'even', total: 100, people: 100, roundUp: true }).rows.length, 100);
console.log('split: all pass');
