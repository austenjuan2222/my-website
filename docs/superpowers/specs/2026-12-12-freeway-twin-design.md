# 國道即時數位孿生＋物理天氣（設計）

日期：2026-12-12　需求：Austen「開始，天氣也跟著做」——高難度、炫技、不造輪子，上線後不花 API token。

## 目的與讀法
在個人網站放一個 `freeway.html`：用 WebGPU 在地圖上即時模擬全台國道上萬台車，車流由高公局每分鐘的真實路段車速驅動；同一畫面疊上即時天氣（物理天空、雨、霧、霾）與晚霞指數，天氣也會影響模擬（下雨車速降、車距拉長）。「天氣也跟著做」讀作：天氣整合進同一個數位孿生，不是另一頁。

## 已查證的資料（2026-12-12 實測）
- 高公局「交通資料庫」https://tisvcloud.freeway.gov.tw/history/motc20/ ，免金鑰，授權可自由利用，須顯名「交通部高速公路局「交通資料庫」」，重複擷取間隔需 > 40 秒。
  - `LiveTraffic.xml`（~229KB，每 60 秒）：464 個路段 SectionID、TravelSpeed、TravelTime、CongestionLevel(1–5)。
  - `Section.xml`（每日）：RoadName、RoadDirection(N/S/E/W)、SectionName、SectionLength(km)、SpeedLimit。
  - `SectionShape.xml`（每日）：`LINESTRING(lon lat, …)`，443 段有形狀；Douglas-Peucker 0.0002° 簡化後全網 ~120KB JSON。
- 瀏覽器從 github.io 直接 fetch 會被 CORS 擋（實測 Failed to fetch），需要中繼。
- Open-Meteo（天氣、空品）有 `Access-Control-Allow-Origin: *`，可前端直連，免金鑰。

## 架構
1. **靜態路網**：GitHub Actions 每日抓 Section＋SectionShape → `data/freeway/sections.json`（commit 回 repo），同時存一份 `live-snapshot.json` 當後備。
2. **即時中繼**：Cloudflare Worker `freeway-live`（免費方案）`GET /live` 抓 LiveTraffic.xml → 轉精簡 JSON `{t, s:{id:[speed,level]}}`，edge cache 60 秒（符合 >40 秒規定），只允許 github.io 與 localhost Origin。Austen 需部署一次（同小鞭的方式）。未部署或失敗 → 前端改用 snapshot，畫面標「資料時間」。
3. **底圖**：MapLibre GL JS（CDN）＋ OpenFreeMap 免金鑰向量圖磚，深色樣式，可傾斜 3D。不自己寫地圖。
4. **車流模擬（核心炫技）**：WebGPU compute shader。每段道路依長度與車道數配置車輛槽位，車輛在 1D 路段座標上跑 IDM（Intelligent Driver Model）跟車；路段期望速度＝即時 TravelSpeed（下雨／低能見度再乘係數）；路段間依連接關係（端點距離 < 80 m 視為相接）流到下一段。上限 ~20k 輛，依 GPU 自動降。繪製用 instanced quad，顏色依速度（綠→黃→紅）。
5. **與地圖同步**：MapLibre custom layer（WebGL）無法直接用 WebGPU，故 WebGPU canvas 疊在地圖上，每幀用 map 的投影把路段座標轉螢幕座標（將路段折線預投影到 Web Mercator，傳 view-projection 矩陣給 shader）。
6. **天氣層**：
   - 太陽位置：依時間與經緯度的天文公式（NOAA 簡化版）。
   - 物理天空：地圖傾斜時，地平線以上用 WebGPU 片段著色器做 Rayleigh＋Mie 單次散射（Preetham/Hosek 等級的近似亦可），霾（PM2.5）提高 Mie 係數、能見度控制霧密度。
   - 雨：compute 粒子（降雨量 mm/h 決定數量），霧：螢幕空間指數霧。
   - 資料：Open-Meteo current（precipitation、visibility、cloud_cover_low/mid/high、weather_code）＋ Air Quality（pm2_5），取地圖中心點，移動地圖時節流更新。
   - 晚霞指數 0–100：中高雲 30–70% 加分、低雲多扣分、霾中度加分重度扣分、降雨扣分；顯示今日日落時間與方位。
7. **降級**：無 WebGPU → 2D：MapLibre line layer 依路段車速上色＋CSS 天空漸層，功能（資料、晚霞指數）照常。

## 目標／非目標
- 目標：全台國道即時路況可視化、萬台車模擬、天氣即時影響畫面與模擬、晚霞指數、手機可用（降級可接受）。
- 非目標：個別車輛真實位置（資料不存在，畫面標明「依路段平均車速模擬」）、事故預測、地形 3D、路線規劃。
- 反目標：上線後需要付費 API 或 AI token；前端暴露任何金鑰；違反 >40 秒擷取規定。

## 做法比較（Approaches）
- A（採用）：MapLibre 底圖 ＋ 疊加 WebGPU canvas 做模擬與天氣。不造地圖輪子，炫技集中在 GPU 模擬與大氣散射。
- B：deck.gl 全包（TripsLayer）。否決：deck.gl 已有現成效果，技術含量低，且非即時模擬。
- C：Three.js 自建 3D 地圖。否決：等於重造地圖輪子。

## 驗收
- 純邏輯（XML 解析、路段連接、IDM 一步、晚霞指數、太陽位置）node:test 覆蓋。
- Playwright（Chromium，WebGPU 可用時）1440／390：無 console error、無溢位、FPS 顯示 ≥ 30（桌機）；無 WebGPU 時降級畫面可用。
- 顯名「交通部高速公路局「交通資料庫」」、Open-Meteo 出處。

## 留給實作者
配色、UI 面板細節沿用網站深色風格；車道數若資料無，國道預設單向 3 車道。

## 變更（2026-12-12 實測後）
- GitHub Actions（美國機房）連 tisvcloud 逾時（UND_ERR_CONNECT_TIMEOUT），疑似限制境外連線，故移除每日 workflow。
- `data/freeway/sections.json` 改由台灣端瀏覽器抓取後提交（443 段），路網很少變動，需要時用 `scripts/freeway-build.mjs --from-dir` 手動更新。
- Cloudflare Worker 是否能連上需部署後實測；若被擋，Worker 改接 TDX（transportdata.tw，免費金鑰存在 Worker secret）。
