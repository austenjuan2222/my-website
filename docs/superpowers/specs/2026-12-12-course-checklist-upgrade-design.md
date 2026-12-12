# 對照課堂檢核的網站優化與新功能（設計）

日期：2026-12-12　需求：Austen「全部幫我完成」（對照 V3880 第 02–12 週簡報提出的三層建議）

## 目的
期末（12/23 發表、12/30 總報告）前，讓網站符合各週檢核項目，並補上延伸功能與發表用頁面。

## 目標
1. 檢核缺口：GA 補到所有公開頁；designs 系列補 description／og:image／回首頁；sitemap 更新；首頁作品牆加「最新消息」（讀 news.json）。
2. 新功能：
   - leaderboard.html：讀現有 Apps Script `?action=getTop10` 顯示格鬥遊戲排行榜（唯讀）。
   - weather.html 加空品卡（Open-Meteo Air Quality API）與 YouBike 臺北即時車位卡（臺北市開放資料 JSON）。
   - color.html：HEX↔RGB↔HSL 色碼轉換、對比度檢查、一鍵複製。
   - convert.html：PNG／JPG／WebP 圖檔轉換（瀏覽器內 canvas，不上傳）。
   - 各頁 JSON-LD；PWA（manifest.webmanifest＋sw.js，離線殼）。
3. journey.html：第 02–12 週學習時間軸，每週一張作品卡，供 3 分鐘期末發表。

## 非目標／禁區
- 不改 rps.html 的 script 與 firebaseConfig；不改 game.html 遊戲邏輯（只可加 head 的 GA／JSON-LD）。
- 不改首頁 Experiments Gallery 版面風格；新作品只加進 works.js 資料。
- GA／Search Console 數據截圖需 Austen 提供，不造假數據。
- 不新增後端、金鑰或第三方執行期套件。

## 做法（Approaches）
- A（採用）：每個新工具獨立 HTML 頁＋共用 tools.css，沿用網站現有色系；純前端。理由：符合第 12 週「每款工具獨立網址」規格。
- B：把工具塞進 about.html 分頁。否決：不符獨立網址與 SEO 規格。
- C：用框架重建。否決：違反「不新增套件」與既有架構。

## 每個新頁必備（第 12 週檢核）
favicon、GA（G-ZSVL2PNT60）、title、meta description、og 分享卡、回首頁連結、手機可用、JSON-LD。

## 留給實作者
版面細節沿用 tools.css／table.html 的既有樣式；純邏輯放 lab/*-core.js 並加 node:test。
