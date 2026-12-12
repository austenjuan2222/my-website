import assert from 'node:assert/strict';
import { parseTop10, buildRow, withTimeout } from '../lab/leaderboard-core.js';

const bad = { ok: false, rows: [] };
// 正常：依分數由高到低排序並標 rank
const r = parseTop10({ status: 'success', data: [{ name: 'B', score: 50 }, { name: 'A', score: 90 }, { name: 'C', score: '70' }] });
assert.equal(r.ok, true);
assert.deepEqual(r.rows, [{ rank: 1, name: 'A', score: 90 }, { rank: 2, name: 'C', score: 70 }, { rank: 3, name: 'B', score: 50 }]);
// 空榜是成功，不是失敗
assert.deepEqual(parseTop10({ status: 'success', data: [] }), { ok: true, rows: [] });
// 壞資料一律 ok:false
for (const x of [null, undefined, 'x', 5, [], {}, { status: 'error', data: [] }, { status: 'success' },
  { status: 'success', data: 'nope' }, { status: 'success', data: {} },
  { status: 'success', data: [{ name: 'A' }] }, { status: 'success', data: [{ score: 3 }] },
  { status: 'success', data: [{ name: 'A', score: 'abc' }] }, { status: 'success', data: [null] }])
  assert.deepEqual(parseTop10(x), bad, JSON.stringify(x));
// 只取前 10 名、名字截 20 字
const many = Array.from({ length: 15 }, (_, i) => ({ name: 'n' + i, score: i }));
assert.equal(parseTop10({ status: 'success', data: many }).rows.length, 10);
assert.equal(parseTop10({ status: 'success', data: [{ name: 'x'.repeat(40), score: 1 }] }).rows[0].name.length, 20);

// 名字只走 textContent，不經 innerHTML
function fakeDoc() {
  return { createElement(tag) {
    const el = { tag, children: [], className: '', _text: '', set innerHTML(v) { throw new Error('innerHTML used'); },
      set textContent(v) { this._text = String(v); }, get textContent() { return this._text; },
      append(...c) { this.children.push(...c); } };
    return el;
  } };
}
const evil = '<img src=x onerror=alert(1)>';
const tr = buildRow(fakeDoc(), { rank: 1, name: evil, score: 9 });
assert.equal(tr.children[1].textContent, evil);
assert.match(tr.className, /top/);
assert.equal(tr.children[0].textContent, '🥇');
assert.equal(buildRow(fakeDoc(), { rank: 5, name: 'z', score: 1 }).children[0].children[0].textContent, '5');

// 逾時
await assert.rejects(withTimeout(new Promise(() => {}), 20), /timeout/);
assert.equal(await withTimeout(Promise.resolve(7), 20), 7);
console.log('leaderboard: all pass');
