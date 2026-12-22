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
  // 2026-12-22 實測答錯的題目
  ['配色工作室是什麼', 'palette'], ['極光琴怎麼玩', 'aurora'], ['國道數位孿生是什麼', 'freeway'], ['飛越台灣在哪裡看', 'freeway'],
  ['截圖工作台有什麼功能', 'shot'], ['穿搭試驗室是什麼', 'fitting'], ['網站上總共有幾個作品', 'works'], ['這個網站是用什麼做的', 'stack'],
  ['聯邦式學習用的是什麼資料', 'projects'], ['Austen 的密碼是多少', 'privacy'], ['他住在哪裡', 'privacy'], ['他的電話幾號', 'privacy'],
  ['Python 的 list 跟 tuple 差在哪', 'fallback'], ['程式設計好難喔', 'fallback'], ['可以介紹一下你自己嗎', 'pet'],
  ['幫我用 C 寫一個泡泡排序作業', 'homework'], ['我肚子好餓', 'meal'], ['他會寫拍森嗎', 'skills'], ['他的 GitHub 帳號是什麼', 'contact'],
  ['專注時鐘怎麼用', 'focus'], ['有倒數日嗎', 'countdown'], ['五十音', 'kana'], ['圖片壓縮會上傳嗎', 'squeeze'], ['世界時鐘', 'clock'],
  ['呼吸練習', 'breath'], ['聲景混音台', 'sound'], ['排行榜在哪', 'leaderboard'], ['學習歷程', 'journey'],
  ['那他最強的是哪一個？', 'best'], ['他最擅長什麼', 'best'],
  // 面板按鈕題不能變
  ['網站有哪些工具', 'tools'], ['有什麼遊戲', 'games'], ['他會什麼技能', 'skills'], ['台北今天會下雨嗎', 'weather'],
];
for (const [q, id] of cases) assert.equal(B.answer(q).id, id, `"${q}" → ${B.answer(q).id}, 預期 ${id}`);
const t = B.answer('有哪些工具').text;
for (const w of ['聚餐助手', '找餐廳', '協調', '分帳']) assert.ok(t.includes(w), w);
assert.ok(!t.includes('睡眠') && !t.includes('噪音'), '已移除的工具不應再出現');
assert.notEqual(B.answer('which tools').id, 'hello');
assert.ok(!/不用金鑰/.test(B.entries.find(e => e.id === 'ai').text), '小鞭自我介紹要和實際一致（答不出來會問 AI）');
// 作品牆每件作品都要有對應條目
const { works } = await import('../lab/works.js');
const alias = { aiot: 'projects', table: 'meal', fighter: 'games', rps: 'games' };
const ids = new Set(B.entries.map(e => e.id));
for (const w of works) assert.ok(ids.has(alias[w.id] || w.id), `作品 ${w.id} 沒有小鞭條目`);
assert.ok(B.answer('網站上總共有幾個作品').text.includes(String(works.length)), '作品數要和作品牆一致');
for (const id of ['privacy', 'homework']) assert.ok(!/```|#include/.test(B.entries.find(e => e.id === id).text));
console.log(`pet-brain: ${cases.length} cases pass`);
