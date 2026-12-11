import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const B = createRequire(import.meta.url)('../pet-brain.js');
const cases = [
  ['有哪些工具', 'tools'], ['網站有什麼功能？', 'tools'], ['Austen 是誰', 'austen'],
  ['你是誰', 'pet'], ['推薦午餐吃什麼', 'meal'], ['怎麼分帳AA', 'meal'], ['怎麼聯絡他', 'contact'],
  ['他會什麼程式語言', 'skills'], ['想玩猜拳', 'games'], ['asdf', 'fallback'], ['', 'fallback'],
  ['<img src=x onerror=alert(1)>', 'fallback'],
  ['有什麼小遊戲', 'games'], ['網站有哪些遊戲？', 'games'], ['有什麼遊戲可以玩', 'games'], ['有哪些小工具', 'tools'], ['他讀哪間大學', 'school'], ['你是 AI 嗎', 'ai'],
  // 英文關鍵字要整個單字：this／which 不能被當成 hi，said 不能被當成 ai
  ['hi', 'hello'], ['Hello there', 'hello'], ['this is cool', 'fallback'], ['she said yes', 'fallback'], ['你是AI嗎', 'ai'],
  ['台北哪裡好吃', 'meal'],
];
for (const [q, id] of cases) assert.equal(B.answer(q).id, id, `"${q}" → ${B.answer(q).id}, 預期 ${id}`);
const t = B.answer('有哪些工具').text;
for (const w of ['聚餐助手', '找餐廳', '協調', '分帳']) assert.ok(t.includes(w), w);
assert.ok(!t.includes('睡眠') && !t.includes('噪音'), '已移除的工具不應再出現');
assert.notEqual(B.answer('which tools').id, 'hello');
assert.ok(!/不用金鑰/.test(B.entries.find(e => e.id === 'ai').text), '小鞭自我介紹要和實際一致（答不出來會問 AI）');
console.log(`pet-brain: ${cases.length} cases pass`);
