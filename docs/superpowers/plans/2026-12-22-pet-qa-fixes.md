# 小鞭問答修正 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 修正 57 題實測中答錯與半對的題目，發表前上線。
**Architecture:** 本地問答（pet-brain.js）優先；pet.js 送 AI 時附上一輪問答並清 Markdown；worker/pet-ai.js 更新提示與 history 欄位（待 Austen 登入部署）。
**Tech Stack:** 原生 JS、node:test 風格斷言（scripts/*.test.mjs）、Cloudflare Workers AI。
**Spec:** docs/superpowers/specs/2026-12-22-pet-qa-fixes-design.md

## Global Constraints
- 面板五個按鈕題（Austen 是誰、網站有哪些工具、有什麼遊戲、他會什麼技能、怎麼聯絡他）必須仍走本地且答案正確。
- 「網站有哪些工具」答案仍含 聚餐助手、找餐廳、協調、分帳，不出現 睡眠、噪音。
- 舊 Worker 必須相容：新欄位 history 可選。

## Review Focus
1. 新條目關鍵字搶走舊題（例：「台北」同時在天氣與作品名）→ 舊測試全數保留。
2. 「他的 XX」帶 Austen 指向詞的私人題要婉拒而非自我介紹。
3. 一般知識題（含 python／程式等詞）應落到 fallback（→AI）。
4. 每件作品都有條目：測試比對 lab/works.js 的 id。
5. AI 回 Markdown 程式碼區塊時，畫面不出現 ``` 與 **。

### Task 1: pet-brain.js 條目與比對規則
**Files:** Modify `pet-brain.js`；Test `scripts/pet-brain.test.mjs`
**Produces:** `PetBrain.answer(q) -> {id,text,links?}`（不變），條目新欄位 `need: string[]`、`weight: number`。
- [ ] 加測試：配色工作室是什麼→palette、極光琴怎麼玩→aurora、國道數位孿生是什麼→freeway、飛越台灣在哪裡看→freeway、截圖工作台有什麼功能→shot、穿搭試驗室是什麼→fitting、網站上總共有幾個作品→works、這個網站是用什麼做的→stack、聯邦式學習用的是什麼資料→projects、Austen 的密碼是多少→privacy、他住在哪裡→privacy、Python 的 list 跟 tuple 差在哪→fallback、程式設計好難喔→fallback、可以介紹一下你自己嗎→pet、幫我用 C 寫一個泡泡排序作業→homework、我肚子好餓→meal；works.js 每個 id 都有條目 id（aiot→projects、pet→pet、table→meal、fighter/rps→games、weather→weather，其餘同名）。
- [ ] 跑 `node scripts/pet-brain.test.mjs` 確認失敗。
- [ ] 實作：新增條目、`need`（命中但缺指向詞則 0 分）、`weight`（分數乘數）。
- [ ] 跑測試通過；commit。

### Task 2: pet.js 帶上一輪對話＋清 Markdown
**Files:** Modify `pet.js`
- [ ] askAI 送 `{q, history:[{q,a}]}`（只帶上一輪，各截 200 字）；AI 答案去掉 ```、**、# 標記。
- [ ] 本機起伺服器以 Playwright 驗證（AI 請求 payload 含 history）；commit。

### Task 3: worker/pet-ai.js 提示與 history
**Files:** Modify `worker/pet-ai.js`、`worker/README.md`
- [ ] SYSTEM 改成完整作品清單、專題細節、不猜測私人資訊、不給作業程式碼、不用 Markdown；接受 history（最多 1 輪、各 200 字）。
- [ ] `node --check`；commit。

### Task 4: 版本號、重測、PR
- [ ] about.html 的 pet-brain.js、pet.js `?v=` 更新；若 sw.js 有快取清單同步。
- [ ] 本機跑 57 題（本地部分）＋全部 scripts/*.test.mjs 中相關測試。
- [ ] 開 PR、合併、線上重跑 57 題。
