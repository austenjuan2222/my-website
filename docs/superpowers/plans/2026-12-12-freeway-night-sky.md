# 國道數位孿生：真實星圖、月亮、天氣自動更新 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 夜空改用真實星表與月亮（位置、月相），天氣每 10 分鐘自動更新。

**Architecture:** 星表離線轉成 `data/freeway/stars.json`；`sky-core.js` 新增赤道→地平座標純函式（node 可測）；`gpu-sky.js` 每 10 秒算一次星星方向寫入 storage buffer，以 instanced 點精靈加法混合畫在天空 pass 之後；月亮位置與亮面比例由 SunCalc 計算，在天空 fragment shader 以球面法線畫月相。

**Tech Stack:** WebGPU/WGSL、SunCalc 1.9.0（BSD-2，放 `lab/vendor/`）、d3-celestial stars.6.json（BSD-3，Hipparcos 衍生）。

**Spec:** Austen 2026-12-12 在 thread 的要求：「改成真實星圖和月亮」＋天氣自動更新。只有一種合理做法（不造輪子：星表與月亮演算法都用現成來源），未另寫設計文件。

## Global Constraints
- 不需 API token；新資料檔要附來源與授權。
- 星星只在太陽高度 < −4° 時出現，受雲量、霾、地平線大氣消光減弱。
- 月亮角半徑放大為真實值 2 倍（約 0.009 rad）以便看見，於頁面註明。

## Review Focus
- 南半球／不同經度：座標轉換用經緯度通式（測北極星高度 ≈ 緯度、子午線上方位 180°）。
- 月亮在地平線下：不畫月面也不加月光。
- 新月（亮面 ≈ 0）：只剩很暗的地球反照。
- 白天：星星完全不畫。
- 天氣 API 失敗：保留上一次的值，不覆蓋成預設。

### Task 1: 星表資料
- Create: `scripts/freeway-stars.mjs`（讀 stars.6.json → `[[ra,dec,mag,bv],…]`，mag ≤ 5.0，ra 轉 0–360）、`data/freeway/stars.json`、`lab/vendor/suncalc.js`
- [ ] 產生後檢查：約 1600 顆、天狼星 mag −1.44。

### Task 2: 座標轉換（TDD）
- Modify: `lab/freeway/sky-core.js`：`localSiderealDeg(date, lonDeg) -> number`、`raDecToAltAz(raDeg, decDeg, date, latDeg, lonDeg) -> {altitudeDeg, azimuthDeg}`（方位自北順時針）、`starColor(bv) -> [r,g,b]`
- Test: `scripts/freeway-sky.test.mjs` 新增：dec=90 → alt≈lat；RA=LST → az≈180、alt=90−lat+dec；bv 0.0 偏白藍、1.5 偏橘。

### Task 3: GPU 夜空
- Modify: `lab/freeway/gpu-sky.js`：移除雜湊假星；新增 star pipeline（加法混合）；uniform 加 `f: moonDir.xyz, illum`、`g: moonPhaseAngle` ；fsSky 畫月面（法線 · 太陽方向決定亮面、低頻雜訊做月海、地球反照）、月暈與月光提亮夜空。
- [ ] Playwright（shim）截圖：`?sunalt=-30` 晴夜有星座形狀（獵戶座）、月亮有正確月相。

### Task 4: 天氣自動更新
- Modify: `lab/freeway/app.js`：`setInterval(() => loadWeather(true), 600000)`；失敗時保留舊值。

### Task 5: 驗證與上線
- [ ] 全部測試、Playwright 1440/390 無錯誤；PR、合併（需 Austen 同意）。
