# 網站審查修正 Implementation Plan

> **For agentic workers:** Native 執行（本 session 逐項實作），最後整體驗證。Steps use checkbox (`- [ ]`) syntax.

**Goal:** 實作審查報告中採納的 25 項錯誤修正與小功能，不改各頁選定 prompt 的整體風格。
**Architecture:** 純靜態站（GitHub Pages）。每項修正只動對應頁面檔；可單元測試的純函式（小鞭關鍵字、分帳分攤）用既有 `scripts/*.test.mjs`（node --test）。
**Tech Stack:** HTML/CSS/vanilla JS、three.js r143、Cloudflare Worker、node:test、Playwright（驗證）。
**Spec:** `docs/superpowers/specs/2026-12-02-site-review-fixes-design.md`

## Global Constraints
- 不改整體風格（Experiments Gallery 首頁、Maya Lind 關於頁）：只改錯誤、無障礙、隱形點擊範圍。
- 外部資料一律 `textContent`，不用 innerHTML 拼接。
- 有改到的 css/js 引用要更新 `?v=` 版本字串，避免快取。

## Review Focus
1. 減少動態開啟時，首頁仍要能捲動切卡與開詳情（只是不閃動）→ Task 2 用 Playwright `reducedMotion:'reduce'` 驗證可開詳情。
2. 詳情框關閉後 inert 必須解除，否則整頁無法操作 → Task 2 驗證關閉後 Tab 能到 nav。
3. 排行榜暱稱含 `<img onerror>` 時要顯示成文字 → Task 1 用假資料驗證。
4. 分帳 0 人、小數、超大人數 → Task 4 單元測試。
5. 小鞭「hi」「hello」仍要能打招呼，「this」不能 → Task 4 單元測試。

---

### Task 1: 格鬥遊戲與 worker（#1 #2 #8 #12 #19 #33）
**Files:** `game.html`、`worker/pet-ai.js`
- [ ] 排行榜改用 createElement＋textContent；錯誤訊息改「排行榜暫時連不上，稍後再試」。
- [ ] 暫停：P/Esc 切換暫停、`visibilitychange` 隱藏時自動暫停，畫面顯示 PAUSED 覆蓋層；暫停時計時與 AI 都停。
- [ ] 手機橫向 `@media (orientation:landscape) and (max-height:500px)` 壓縮開始畫面。
- [ ] `#playerName` 加 aria-label；worker 502 拿掉 `detail`。
- [ ] Playwright：注入假排行榜（route 攔截）顯示 `<img>` 為文字；按 P 後計時不變。Commit。

### Task 2: 首頁（#3 #4 #31 #5 #10 #11 #13）
**Files:** `lab/lab.js`、`lab/lab.css`、`index.html`
- [ ] openDetail 時對 nav/foot/cross/list/canvas 設 `inert`，closeDetail 解除。
- [ ] `.lab-list` 按鈕 focus 時 `target = 最近那份的位置`，並讓 list 在 focus-within 時可見（左下小字）；Enter/Space 在無焦點元素（body）時開中心卡。
- [ ] reduced motion：`uTime` 固定、亂碼標題直接顯示代碼、十字不自轉、卡片揭露直接完成。
- [ ] 手機：格狀模式隱藏標籤；詳情 `align-items:start`、背景不透明。
- [ ] 手機小按鈕 `::before` 擴大點擊範圍（≥24px）。
- [ ] Playwright：Tab 在詳情內不會跑到 nav；reduced motion 兩張截圖相同。Commit。

### Task 3: 關於頁（#6 #7 #17 #18 #34 #27）
**Files:** `lab/about.js`、`about.html`
- [ ] `syncPlayer()` 在 showWork／toggle 時呼叫。
- [ ] 步驟與經歷清單：hover/focus-within 暫停；tab 加 id/aria-controls、howText 設 role=tabpanel、左右鍵切換；複製清單 `aria-hidden`（用 cloneNode 後設 aria-hidden）。
- [ ] 天氣：AbortController＋setTimeout；localStorage 快取 30 分鐘（key `wx-tpe`），失敗時顯示快取與時間。
- [ ] about 專屬 description、twitter:card。Commit。

### Task 4: 小鞭、分帳、天氣頁、午餐、其他頁（#14 #15 #16 #35 #18 #19 #20 #21 #22 #27 #30）
**Files:** `pet-brain.js`、`scripts/pet-brain.test.mjs`、`split.html`、`weather.html`、`lunch.html`、`rps.html`、`noise.html`、`sleep.html`、`白色/*/index.html`、`404.html`
- [ ] 測試：`reply('this is cool')` 不回打招呼；`reply('hi')` 回打招呼。先跑看失敗，再改英文關鍵字為單字邊界。
- [ ] 小鞭自我介紹改成「簡單問題用關鍵字，答不出來再請 AI」。
- [ ] 分帳：餘數給第 1 位並顯示；人數非整數或 >100 顯示提示；localStorage 記住設定。
- [ ] weather.html 同 Task 3 快取；lunch Overpass timeout 12 秒；rps/lunch 輸入框 aria-label；五頁包 `<main>`；白色五頁加回主站連結＋noindex；新增 404.html；title 補品牌名、twitter:card。
- [ ] `node --test scripts/` 全過。Commit。

### Task 5: 驗證與 PR
- [ ] Playwright 逐頁桌機＋手機截圖、收 console error；對照審查報告重測。
- [ ] verification-before-completion → finishing-a-development-branch → PR。
