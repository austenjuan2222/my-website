# Experiments Lab 首頁 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把首頁首屏換成 Experiments Gallery 風格的 WebGL 作品實驗室，其餘區塊保留並統一新風格。

**Architecture:** 純函式（幾何、捲動換算、亂碼）放 `lab/lab-core.js` 用 node 測；`lab/lab.js` 用 three.js 畫卡片到 render target，再用全螢幕 shader 做玻璃邊緣。hero 以 sticky 釘住，捲動進度驅動卡片位置。

**Tech Stack:** 純 HTML/CSS/JS、three@0.143.0（既有 importmap）、node:test。

**Spec:** `docs/superpowers/specs/2026-12-02-experiments-lab-homepage-design.md`

## Global Constraints

- 不改 game.html、rps.html、split/lunch/sleep/noise/weather.html、games.css、tools.css。
- 不引用 motionsites 的任何圖片／影片 URL。
- 手機寬 390px 不得有水平捲動。
- `prefers-reduced-motion` 或無 WebGL → 不釘住，顯示 DOM 卡牆。

## Review Focus

- 捲到 hero 底部後頁面要能繼續往下捲（不卡住）→ Task 3 截圖於 scroll 末端檢查 #about 可見。
- 點導覽列 #about 等錨點仍會跳到正確位置（hero 變高了）→ Task 4 手動驗證。
- 圖片載入失敗時卡片仍顯示深色底、不報錯 → Task 2 `onError` 保持 dark。
- 視窗縮放時卡片與 render target 重算 → Task 2 resize 處理。
- 手機上亂碼標題不超出寬度 → Task 3 390px 截圖。

---

### Task 1: lab-core 純函式＋作品資料

**Files:** Create `lab/lab-core.js`, `lab/works.js`, `scripts/lab-core.test.mjs`; Create `lab/img/*.jpg`

**Produces:**
- `wrap(x: number, span: number) -> number`：回傳落在 [-span/2, span/2) 的值
- `cardBounds(uX: number, H: number, mobile: boolean) -> {top, bottom}`（像素，自畫面上緣起）
- `centerIndex(xs: number[]) -> number`
- `ease(pos, target, dt) -> number`：`pos + (target-pos)*(1-(1-.12)**(dt*30))`
- `randomCode(rand: () => number) -> string`：`/^[A-Z0-9]{2,3} [A-Z0-9]{3,4}$/`
- `progressToPos(p: number, count: number) -> number`：p∈[0,1] → 0..count-1（以卡片為單位）
- `works`: 長度 10，每項 `{code, title, desc, href, img}`

- [ ] 測試：wrap(…)、cardBounds 中心卡高度 ≈ .442H、外側 ≈ .307H±.02、手機 top 基準 .26；centerIndex([.3,-.05,.2])===1；ease 收斂；randomCode 符合正則 100 次；progressToPos(0)=0、(1)=9、clamp。
- [ ] 執行 `node scripts/lab-core.test.mjs` 先失敗、實作後通過。
- [ ] 用 Playwright 截 10 張作品圖（線上版頁面 1280×800 → 800px jpg），AIoT 由程式畫。
- [ ] Commit。

### Task 2: WebGL 場景（lab.js）

**Consumes:** Task 1 全部。**Files:** Create `lab/lab.js`, `lab/lab.css`

- [ ] 30 張卡（3 份×10）PlaneGeometry(1,1,48,1)，頂點 shader 依 prompt 計算 top/bottom，片段 shader 圓角 SDF＋5×7 方塊揭露（uRev 750ms）。
- [ ] Render target＋玻璃 pass（prompt §6 公式），調色盤 lerp uBase。
- [ ] DOM 標籤沿卡片上緣傾斜；hover 放大 1.5%；點擊（非拖曳）開詳情面板（clip-path 動畫，Esc/關閉）。
- [ ] 亂碼標題：|target-pos|>.004 每 3 幀換碼，停下顯示 `code · title`。
- [ ] 匯出 `initLab(root: HTMLElement) -> boolean`（WebGL 失敗回 false）。
- [ ] Commit。

### Task 3: 首頁整合與新風格

**Files:** Modify `index.html`

- [ ] hero 改成 `#home.lab`（高 100vh+捲動距離，內層 sticky），h1、介紹句、天氣膠囊、調色盤、刻度、捲動提示；保底卡牆 `.lab-fallback`。
- [ ] 移除蟲洞 canvas 與 Tunnel 腳本；捲動進度 → target；拖曳／方向鍵改 scrollTo。
- [ ] 其他區塊換新 token 與字體、拿掉 glass／emoji 標題；分享鈕移到頁尾。
- [ ] Playwright 截圖 1440／768／390，含 hero 中段、末端、各區塊、reduced-motion。
- [ ] Commit。

### Task 4: 驗證與 PR

- [ ] `node scripts/lab-core.test.mjs`、`node scripts/pet-brain.test.mjs` 通過；console 無錯誤；錨點跳轉正確；無水平捲動。
- [ ] superpowers:verification-before-completion → finishing-a-development-branch → push → 開 PR。
