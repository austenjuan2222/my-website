# 截圖工作台 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 新增 shot.html：付費級截圖美化＋標註工具，含桌機＋手機雙機身同框與批次輸出。
**Architecture:** 純函式放 `lab/shot-core.js`（node 測試），Canvas 2D 繪製與 UI 在 `lab/shot.js`。標註存在輸出畫布座標。
**Tech Stack:** 原生 ES modules、Canvas 2D、node:test。
**Spec:** docs/superpowers/specs/2026-12-18-shot-studio-design.md

## Global Constraints
- 不上傳任何圖片；無外部依賴。
- 繁中介面；手機 390px 寬可完整操作。
- 原創名稱「截圖工作台 / SHOT STUDIO」，不出現任何商業軟體名稱。

## Review Focus
- 超大圖（例如 6000px 長截圖）：輸出邊長上限 8192，不當機。
- 只放手機圖卻選雙機身：手機框單獨置中，不留空桌機框。
- 透明背景＋JPEG 不適用：一律輸出 PNG。
- 剪貼簿 API 不支援（Firefox/iOS 舊版）：退回下載並提示。
- 裁切後標註座標失效：裁切時清空標註並提示。

---

### Task 1: shot-core 純邏輯
**Files:** Create `lab/shot-core.js`, Test `scripts/shot.test.mjs`
**Produces:**
- `classifyDevice(w,h) -> 'phone'|'desktop'`（h/w ≥ 1.3 為 phone）
- `RATIOS`（auto、16:9、1:1、4:5、9:16、og=1200×630）
- `computeLayout({images:[{w,h,kind}], mode:'single'|'duo', ratio, padding, frame, caption}) -> {width,height,slots:[{x,y,w,h,kind,index}]}`，邊長上限 8192
- `fitRect(srcW,srcH,boxW,boxH) -> {x,y,w,h}`（contain）
- `cropToSource(rect, slot, src) -> {sx,sy,sw,sh}`
- `createHistory()`：push/undo/redo/canUndo/canRedo
- [ ] 寫測試 → 失敗 → 實作 → 通過 → commit

### Task 2: 頁面與繪製
**Files:** Create `shot.html`, `lab/shot.js`, `lab/shot.css`
- 輸入：貼上、拖放、選檔（multiple）、桌機「擷取畫面」（getDisplayMedia，不支援時隱藏）。
- 樣式面板：背景預設 8 組＋自訂色＋透明、內距、圓角、陰影、外框（無／瀏覽器／雙機身自動）、比例、說明文字、1x/2x。
- 標註工具列：選取/箭頭/方框/文字/螢光筆/馬賽克/編號/裁切、復原、重做、清空。
- 輸出：下載 PNG、複製、分享（navigator.share files）、批次全部下載。
- 樣式存 localStorage `shot-style-v1`。
- [ ] 實作 → Playwright 截圖桌機 1440 與手機 390 → commit

### Task 3: 上架整合
**Files:** Modify `lab/works.js`、`index.html`、`about.html`、`designs/ribbon.html`、`designs/sphere.html`、`sitemap.xml`、`sw.js`、`README.md`；Create `scripts/posters/shot.html`、`lab/img/poster-shot.jpg`、`og-shot.jpg`
- [ ] 依 work-posters 規則加作品卡（洋紅強色）→ 跑全部測試 → commit

### Task 4: 拼圖版型
**Files:** Modify `lab/shot-core.js`、`scripts/shot.test.mjs`、`shot.html`、`lab/shot.js`、`lab/shot.css`
**Produces:** `computeLayout({mode:'grid', cols:'auto'|1..4, ...})`，回傳 `mode` 欄位；`gridCols(n, cols)`。
- [ ] 測試：3 張同列等高；4 張自動 2×2；最後一列不比上一列高且置中；全部格子在畫布內不重疊；超大限制 MAX_EDGE。
- [ ] 實作 → 通過 → 頁面加「拼圖」按鈕、欄數選單、模式說明 → Playwright 桌機／手機 → commit

### Task 5: 第二波優化
**Files:** Modify `lab/shot-core.js`、`scripts/shot.test.mjs`、`shot.html`、`lab/shot.js`、`lab/shot.css`；Create `lab/shot-store.js`（IndexedDB 存取）
**Produces:** `autoPalette(data: Uint8ClampedArray) -> [hex, hex]`；標註型別 `spot`、`mag`；`saveSession(state)`、`loadSession()`、`clearSession()`。
- [ ] 測試 autoPalette：鮮紅為主的圖回傳紅色系；全灰圖回傳中性色；空資料不丟錯。
- [ ] 實作聚光燈、放大鏡、自動配色、記住上次、雙指縮放 → Playwright 桌機／手機（含重新整理後接回）→ commit
