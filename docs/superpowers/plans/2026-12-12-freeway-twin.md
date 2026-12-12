# 國道數位孿生＋物理天氣 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `freeway.html`：WebGPU 模擬全台國道車流（真實路段車速驅動）＋即時物理天空、雨霧霾、晚霞指數；無 WebGPU 時 2D 降級。

**Architecture:** 純邏輯 ES module 在 `lab/freeway/*-core.js`（node:test）；瀏覽器層 `lab/freeway/app.js`（MapLibre＋資料）、`gpu-sim.js`、`gpu-sky.js`；資料由 GitHub Actions（路網，每日）與 Cloudflare Worker（即時，60 秒快取）提供。

**Tech Stack:** 原生 JS、WebGPU／WGSL、MapLibre GL JS 5.x（CDN：unpkg）、OpenFreeMap 向量圖磚（`https://tiles.openfreemap.org/styles/dark`，若無 dark 則用 `positron`/`liberty` 再調色）、Open-Meteo、node:test、Playwright。

**Spec:** `docs/superpowers/specs/2026-12-12-freeway-twin-design.md`

## Global Constraints
- 資料來源 `https://tisvcloud.freeway.gov.tw/history/motc20/`：`Section.xml`、`SectionShape.xml`、`LiveTraffic.xml`（XML 命名空間 `http://traffic.transportdata.tw/standard/traffic/schema/`，元素見 spec）。擷取間隔 ≥ 60 秒。
- 頁面須顯名：「資料來源：交通部高速公路局「交通資料庫」、Open-Meteo」。並標「車輛為依路段平均車速模擬，非真實車輛位置」。
- 不引入需金鑰或付費的服務；除 MapLibre（CDN）外不加第三方執行期套件。
- 新頁沿用站內規範：favicon、GA `G-ZSVL2PNT60`、title、meta description、og 標籤、JSON-LD、「← 首頁」、390px 無水平溢位。
- `prefers-reduced-motion`：降低粒子數、停雨動畫。
- 文案繁體中文。

## Review Focus
- 即時資料取不到（Worker 未部署／逾時／CORS）→ 自動用 `data/freeway/live-snapshot.json`，面板顯示「資料時間 HH:MM（快照）」。Task 4 測。
- LiveTraffic 某路段缺值或 TravelSpeed ≤ 0 → 該段沿用速限×0.9，不拋錯。Task 1 測。
- 路段沒有形狀（464 中約 21 段）→ 略過，不影響其他段。Task 1 測。
- 無 WebGPU（Safari 舊版、部分手機）或 `requestAdapter()` 回 null → 2D 降級且無 console error。Task 4 測。
- 分頁切到背景再回來：模擬時間步長夾在 ≤ 0.1 秒，不爆衝。Task 2 測 `clampDt`。

---

### Task 1: 資料管線［sonnet］
**Files:** Create `lab/freeway/data-core.js`、`scripts/freeway-build.mjs`、`scripts/fixtures/freeway/{Section,SectionShape,LiveTraffic}.xml`、`scripts/freeway-data.test.mjs`、`.github/workflows/update-freeway.yml`、`worker/freeway-live.js`、`worker/wrangler-freeway.toml`；Modify `worker/README.md`（新增 freeway-live 段落）
**Interfaces (Produces):**
- `parseSections(sectionXml:string, shapeXml:string, {eps=0.0002}) -> {updated:string, sections: {id,road,dir,name,len,limit,path:[[lon,lat],...]}[]}`（座標 5 位小數，Douglas-Peucker）
- `parseLive(liveXml:string) -> {t:string, s: Record<id,[speed:number, level:number]>}`（speed ≤ 0 或缺 → 省略該 id）
- `speedFor(section, live) -> number`（有即時值用之，否則 `limit*0.9`）
- 輸出檔：`data/freeway/sections.json`、`data/freeway/live-snapshot.json`
- Worker：`GET /live` → `parseLive` 結果 JSON，`Cache-Control: public, max-age=60`，用 `caches.default` 快取 60 秒；Origin 白名單 `https://austenjuan2222.github.io`、`http://localhost:8765`。Worker 不能 import repo 模組時，把 parseLive 複製進 worker 檔並註明同步來源。
- [ ] fixtures：手寫 3–4 段（含一段無形狀、一段 TravelSpeed=-99、一段缺 Live）。
- [ ] 先寫測試：段數、無形狀段被略過、簡化後首尾點保留、parseLive 略過負值、speedFor 後備值。
- [ ] 實作並通過；`scripts/freeway-build.mjs` 以 fetch 抓三檔輸出兩個 JSON。
- [ ] workflow：`schedule: '17 19 * * *'`（台灣 03:17）＋`workflow_dispatch`＋`push`（paths 只限該 workflow 檔），跑 build 後 commit `data/freeway/`（仿 update-news.yml 的 commit 步驟）。
- [ ] 不 commit（主 session 統一提交）。

### Task 2: 路網與模擬核心（CPU 參考實作）［sonnet］
**Files:** Create `lab/freeway/sim-core.js`、`scripts/freeway-sim.test.mjs`
**Interfaces (Consumes):** Task 1 的 `sections`。**(Produces):**
- `lonLatToMerc([lon,lat]) -> [x,y]`（0..1 Web Mercator，同 MapLibre `MercatorCoordinate`）
- `buildNetwork(sections, {lanes=3, joinMeters=80}) -> {segs: {id, merc:Float64Array(xy), cum:Float64Array(公尺累積), lengthM, limit, next:number[] /*下游 seg index*/}[]}`；相接判定：本段終點與他段起點距離 < joinMeters 且同 road、同 dir。
- `idmAccel(v, vLead, gap, v0, {a=1.4, b=2.0, T=1.5, s0=2, delta=4}) -> number`（m/s²）
- `allocateVehicles(net, {max=20000, densityPerKm=12}) -> {seg:Uint32Array, pos:Float32Array, lane:Uint8Array, v:Float32Array}`
- `stepCPU(state, net, targetSpeedMs:Float32Array, dt, weather={speedMul:1,gapMul:1})`（同段同車道排序找前車；跑到段尾轉 next[0]，無下游則回到該段起點）
- `clampDt(dt) -> min(dt, 0.1)`
- `positionAt(seg, posM) -> [x,y]`（沿 merc 折線內插）
- [ ] 測試：兩段相接被連起來、不同方向不連；idmAccel 自由流（gap 很大、v<v0）為正、接近前車為負；stepCPU 10 秒後無車速 > v0*1.05、無兩車重疊（gap ≥ 0）；clampDt(5)=0.1；positionAt 端點正確。
- [ ] 不 commit。

### Task 3: 天空與天氣核心［haiku］
**Files:** Create `lab/freeway/sky-core.js`、`scripts/freeway-sky.test.mjs`
**Interfaces (Produces):**
- `sunPosition(date:Date, lat, lon) -> {altitudeDeg, azimuthDeg}`（NOAA 簡化公式，方位角北=0 順時針）
- `sunsetTime(date, lat, lon) -> Date`
- `glowIndex({cloudLow, cloudMid, cloudHigh, pm25, precip}) -> {score:0..100, label:'普通'|'不錯'|'很美'|'看不到'}`：中＋高雲合計 30–70% 加分、低雲 > 60% 大扣、precip > 0.5 → 看不到、pm25 15–35 小加、> 55 扣。
- `weatherFactor({precip, visibility}) -> {speedMul, gapMul}`：precip ≥ 5mm/h → speedMul 0.8、gapMul 1.4；visibility < 1000m → speedMul ≤ 0.7。
- `hazeFromPm25(pm25) -> 0..1`
- [ ] 測試：台北（25.05,121.53）2026-12-21 日落時間介於 17:00–17:20 台灣時間；正午太陽高度 > 40°；glowIndex 各邊界；weatherFactor 晴天為 1/1。不 commit。

### Task 4: 頁面、地圖、2D 降級［sonnet］（Task 1–3 完成後）
**Files:** Create `freeway.html`、`lab/freeway/app.js`、`lab/freeway/freeway.css`、`favicon-freeway.svg`、`lab/img/freeway.svg`；Test `scripts/freeway-app.test.mjs`（純函式部分）
**Interfaces (Produces，給 Task 5/6)：**
- `app.js` 匯出 `createApp({mapEl, overlayCanvas})`；地圖 load 後呼叫 `window.dispatchEvent(new CustomEvent('freeway:ready', {detail:{map, net, getTargetSpeeds:()=>Float32Array /*m/s per seg*/, getWeather:()=>({precip,visibility,cloudLow,cloudMid,cloudHigh,pm25,sun:{altitudeDeg,azimuthDeg}})}}))`。
- 2D：MapLibre GeoJSON line layer 依 `speedFor` 上色（≥80 綠、40–80 黃、<40 紅）。
- 面板：資料時間（即時／快照）、全網平均車速、壅塞段數前 5 名（可點擊飛過去）、天氣卡（降雨、能見度、PM2.5）、晚霞指數＋今日日落時間方位、「依路段平均車速模擬」說明、顯名。
- 資料：`window.FREEWAY_LIVE_ENDPOINT`（預設空）→ 有則 fetch `/live`，8 秒逾時，失敗改 snapshot；每 60 秒更新。天氣：Open-Meteo forecast current＋air-quality current，地圖中心移動 > 20km 才更新。
- 偵測 WebGPU：`navigator.gpu && await navigator.gpu.requestAdapter()`；有則動態 import `gpu-sim.js`、`gpu-sky.js`（檔案不存在時 catch 並維持 2D）。
- [ ] Playwright：用 fixtures 產生的 sections 跑 1440／390，無 console error（GPU 模組缺席時）、無溢位。不 commit。

### Task 5: WebGPU 車流模擬［sonnet］（Task 4 後）
**Files:** Create `lab/freeway/gpu-sim.js`
**Interfaces:** Consumes `freeway:ready` detail、Task 2 的 `buildNetwork`/`allocateVehicles`（初始化）。Produces `export async function startGpuSim({device, canvas, map, net, getTargetSpeeds, getWeather})`。
- [ ] 每段折線上傳 storage buffer（merc xy、cum）；車輛 state buffer（seg,pos,lane,v）。compute：每車找同段同車道前車（以每段每車道排序後的 index 陣列，排序在 compute 每 N 幀做一次 bitonic sort 或以「每段固定槽位環形陣列」避免排序——擇一並註明），IDM 更新，跨段轉移。
- [ ] render：instanced quad（長 4.5m 寬 1.8m 按縮放換算，最小 2px），顏色依 v/v0；view-projection 由 `map.transform` 取得（MapLibre 5 可用 `map.transform.getProjectionData` 或自算 mercator→clip 矩陣），每幀同步。
- [ ] 效能：自動調整車輛數使 FPS ≥ 30（量測後降 max）；面板顯示「車輛數／FPS」。
- [ ] Playwright（chromium 帶 `--enable-unsafe-webgpu`；若 headless 無 adapter，記錄並以 CPU stepCPU 驗證行為）。不 commit。

### Task 6: WebGPU 物理天空、雨、霧［sonnet］（Task 4 後，可與 5 並行）
**Files:** Create `lab/freeway/gpu-sky.js`
**Interfaces:** Produces `export async function startGpuSky({device, canvas, map, getWeather})`，畫在 sim 之前（同 canvas，或獨立 canvas 置於地圖上方、sim 下方——擇一並與 Task 5 協調：預設獨立 canvas `#sky-canvas`）。
- [ ] 天空：地圖 pitch > 30° 時，地平線以上全螢幕三角形片段著色器做 Rayleigh＋Mie 單次散射（16 個 view 樣本、8 個 light 樣本即可），太陽方向用 `sun.altitudeDeg/azimuthDeg` 與 map bearing；`hazeFromPm25` 提高 Mie 係數與偏黃灰；雲量調暗。
- [ ] 雨：compute 粒子，數量 = clamp(precip*800, 0, 6000)，reduced-motion 時 0。霧：依 visibility 的螢幕空間指數霧覆蓋。
- [ ] 不 commit。

### Task 7: 站內整合［haiku］
**Files:** Modify `lab/works.js`（加 `freeway`，接在 journey 後）、`index.html`（fallback 與 sr-only 清單）、`sitemap.xml`、`journey.html`（第 11 或 12 週卡片加一個連結即可）、`lab/motion-shared.js` 的 HAS_PREVIEW 不加（無影片）、`scripts/lab-core.test.mjs`（作品數 12）。
- [ ] `node --test scripts/*.test.mjs` 全過。不 commit。

### Task 8: 驗證與交付［主 session］
- [ ] 全測試；Playwright 1440／390；截圖到 `/mnt/project-files/freeway-twin/`。
- [ ] Worker 部署說明交給 Austen（他部署後把網址設到 `window.FREEWAY_LIVE_ENDPOINT`）。
