# 課堂檢核優化與新功能 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 補齊 V3880 各週檢核缺口，新增 4 個頁面（leaderboard、color、convert、journey）、天氣頁兩張即時卡與 PWA。

**Architecture:** 純靜態 GitHub Pages。每個新頁是獨立 HTML，共用 `tools.css`；純邏輯放 `lab/<name>-core.js`（ES module），用 `node --test scripts/*.test.mjs` 測。

**Tech Stack:** HTML／CSS／原生 JS，node:test。

**Spec:** `docs/superpowers/specs/2026-12-12-course-checklist-upgrade-design.md`

## Global Constraints
- GA ID：`G-ZSVL2PNT60`，片段照抄 `index.html` 第 24–30 行。
- 網址前綴：`https://austenjuan2222.github.io/my-website/`
- 不改 rps.html 的 `<script>` 內容與 firebaseConfig；不改 game.html 遊戲邏輯（只可在 `<head>` 加標籤）。
- 不新增第三方執行期套件、金鑰或後端。
- 新頁必備：favicon、GA、`<title>`、meta description、og:title／og:description／og:image／og:url、回首頁連結（文字「← 首頁」）、手機 390px 無水平溢位、JSON-LD。
- 文案繁體中文。

## Review Focus
- 外部 API（排行榜、空品、YouBike）失敗或逾時：卡片顯示「暫時無法取得」而非空白或拋錯。→ Task 3、4 的 core 測試 parse 空／壞資料。
- 色碼輸入大小寫、3 碼縮寫、帶不帶 `#`、非法字串。→ Task 5 測試。
- 轉檔遇到不支援 WebP 輸出的瀏覽器（Safari 舊版）：提示而非下載空檔。→ Task 6 `pickMime` 測試。
- Service Worker 快取舊版造成更新後仍看舊頁：SW 用版本化 cache 名，HTML 走 network-first。→ Task 7 人工驗證。
- 首頁作品牆新增卡片後，原 7 件順序與既有測試不變。→ Task 2 跑 `scripts/experiments.test.mjs`、`lab-core.test.mjs`。

---

### Task 1: 檢核缺口（GA、designs meta、sitemap）［haiku］
**Files:** Modify `game.html`、`rps.html`（僅 head）、`table.html`、`fitting.html`、`designs.html`、`designs/*.html`、`sitemap.xml`
- [ ] 在上述每頁 `<head>` 加 GA 片段（已有則跳過）。
- [ ] `designs.html`、`designs/*.html` 補 meta description、og 標籤（og:image 用 `og.jpg`）、favicon；director.html、shelf.html 加「← 首頁」連結（`index.html`）。
- [ ] sitemap 改為實際頁面：index、about、game、rps、weather、table、fitting、designs/ribbon、designs/sphere ＋本計畫新頁 leaderboard、color、convert、journey；lastmod 2026-12-12。
- [ ] 驗證：`grep -L gtag *.html designs/*.html` 只剩 404.html、lunch.html、split.html。
- [ ] Commit `chore: 補齊 GA、分享卡與 sitemap`

### Task 2: 首頁最新消息卡＋作品資料［sonnet］
**Files:** Modify `lab/works.js`、`index.html`（fallback 清單）、相關 lab UI 檔；Test `scripts/experiments.test.mjs`
**Interfaces:** Produces works 新增 id：`leaderboard`、`color`、`convert`、`journey`（附加在原 7 件之後，順序如列）。
- [ ] 讀 `about.html`／`lab/about.js` 如何渲染 news.json，在首頁加一個「最新消息」區塊（最多 3 則，標題＋日期＋外連），風格沿用首頁現有元件，不改版面主結構；news.json 讀取失敗時隱藏區塊。
- [ ] works.js 加 4 件作品（img 先用 `lab/img/` 內新做的簡單 SVG 海報，風格比照 `table.svg`）；index.html fallback 清單與 sr-only 清單同步。
- [ ] 確認首頁 lab 引擎支援 11 件（若寫死 7 需改成依長度）。
- [ ] `node --test scripts/*.test.mjs` 全過；Commit `feat: 首頁最新消息與新作品卡`

### Task 3: leaderboard.html［sonnet］
**Files:** Create `leaderboard.html`、`lab/leaderboard-core.js`；Test `scripts/leaderboard.test.mjs`
**Interfaces:** `parseTop10(json: unknown) -> {ok: boolean, rows: {rank:number,name:string,score:number}[]}`
- [ ] 先寫測試：`status:'success'` 正常資料排序並標 rank；缺欄位、非陣列、status≠success → `{ok:false, rows:[]}`；名字經 textContent 呈現（不 innerHTML）。先看 `game.html` 第 267 行附近的實際回傳格式再定欄位。
- [ ] 實作頁面：讀 `API_URL?action=getTop10`（同 game.html 的 URL），8 秒逾時，前三名獎牌樣式，「去挑戰」連 game.html，失敗顯示重試按鈕。
- [ ] game.html 結束畫面不動；在 game.html 的 `.gswitch` 或頂列加「排行榜」連結（僅 markup）。
- [ ] 測試全過；Commit `feat: 格鬥遊戲排行榜頁`

### Task 4: 天氣頁空品＋YouBike 卡［sonnet］
**Files:** Modify `weather.html`；Create `lab/live-data-core.js`；Test `scripts/live-data.test.mjs`
**Interfaces:** `aqiLevel(usAqi:number) -> {label:string, tone:'good'|'moderate'|'bad'|'very-bad'}`（0–50 良好、51–100 普通、101–150 對敏感族群不健康、151+ 不健康）；`nearestStations(list, lat, lng, n=3) -> station[]`（haversine 距離，附 `distanceM`）。
- [ ] 空品：`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=..&longitude=..&current=us_aqi,pm2_5,pm10`，座標沿用天氣頁目前位置。
- [ ] YouBike：`https://tcgbusfs.blob.core.windows.net/dotapp/youbike/v2/youbike_immediate.json`，顯示最近 3 站可借／可還；先用 curl 確認 CORS 與欄位名（sna、available_rent_bikes、available_return_bikes、latitude、longitude），若 CORS 不通則改顯示說明並連到官方地圖，不硬接。
- [ ] 測試：aqiLevel 邊界 50/51/100/101/150/151；nearestStations 排序與空陣列。
- [ ] 失敗時卡片顯示「暫時無法取得」；標示資料出處。Commit `feat: 天氣頁加入空品與 YouBike`

### Task 5: color.html 色碼工具［haiku］
**Files:** Create `color.html`、`lab/color-core.js`、`favicon-color.svg`；Test `scripts/color.test.mjs`
**Interfaces:** `parseHex(s) -> {r,g,b}|null`（接受 `#abc`、`abc`、`#AABBCC`）；`rgbToHex({r,g,b}) -> '#rrggbb'`；`rgbToHsl({r,g,b}) -> {h,s,l}`（整數）；`contrastRatio(a,b) -> number`（WCAG，兩位小數）。
- [ ] 測試：`parseHex('#fff')`→255,255,255；`parseHex('zzz')`→null；`rgbToHex({r:255,g:102,b:0})`→`#ff6600`；`contrastRatio(白,黑)`→21。
- [ ] 頁面：HEX／RGB／HSL 三欄互轉、色票預覽、原生 color picker、對白／黑底對比度與 AA 是否通過、一鍵複製。Commit `feat: 色碼轉換工具`

### Task 6: convert.html 圖檔轉換［haiku］
**Files:** Create `convert.html`、`lab/convert-core.js`、`favicon-convert.svg`；Test `scripts/convert.test.mjs`
**Interfaces:** `outputName(original:string, mime:string) -> string`（`a.png`+`image/webp`→`a.webp`，無副檔名直接補）；`pickMime(requested, dataUrl) -> {mime, fallback:boolean}`（canvas 回傳的 dataURL 開頭不是 requested 時 fallback=true）。
- [ ] 頁面：拖放或選檔（可多檔）、選 PNG／JPG／WebP、JPG/WebP 品質滑桿、顯示前後大小、逐檔下載；全程瀏覽器處理並寫明「不會上傳」。fallback 時提示瀏覽器不支援該格式。Commit `feat: 圖檔格式轉換工具`

### Task 7: JSON-LD＋PWA［sonnet］
**Files:** Create `manifest.webmanifest`、`sw.js`；Modify 所有公開 HTML head
- [ ] index／about 加 `Person`＋`WebSite` JSON-LD；工具頁加 `WebApplication`；game/rps 加 `VideoGame`。
- [ ] manifest：name「阮孟杰作品集」、start_url `./`、display standalone、icons 用 favicon.png（若尺寸不足，產生 192/512 PNG 放 `icons/`）。
- [ ] sw.js：cache 名 `mj-v20261212`，預快取首頁殼與 css；HTML network-first，其餘 stale-while-revalidate；不快取跨網域 API。只在 index.html 註冊。
- [ ] Commit `feat: 結構化資料與 PWA`

### Task 8: journey.html 學習時間軸［sonnet］
**Files:** Create `journey.html`（樣式可放 `lab/journey.css`）
- [ ] 第 02–12 週各一張卡：週次、主題、我做了什麼、連到本站對應頁：02 GitHub／GA／Alerts（index）、03 首頁生成（index）、04 個人照與小遊戲（game）、05 排行榜（leaderboard）、06 互評回饋（about）、07 Firebase 猜拳（rps）、08 網站整理、09 RSS 最新消息（index#news）、10 SEO／OG／Search Console、11 API 天氣（weather）、12 小工具（table、fitting、color、convert）；末段「期末：12/23 發表」。
- [ ] 支援鍵盤 ←→ 與「發表模式」全螢幕逐張切換（3 分鐘報告用）。about.html 加連結。Commit `feat: 學習歷程時間軸`

### Task 9: 全站驗證［主 session］
- [ ] `node --test scripts/*.test.mjs` 全過。
- [ ] Playwright 以 1440 與 390 寬度開每個新／改頁：無 console error、無水平溢位，截圖存 `/mnt/project-files/course-upgrade/`。
