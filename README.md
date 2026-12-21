# 阮孟杰｜AIoT 與互動網頁作品集

大同大學資工系，展示智慧物聯網與互動網頁作品。

網站：https://austenjuan2222.github.io/my-website/

## 作品

- [聚餐助手](https://austenjuan2222.github.io/my-website/table.html)：找餐廳、協調偏好、計算分帳；成員條件取交集、分享方案快照、帶入分帳估算，沒有即時多人同步。作品資料沿用 `lab/works.js`（共 7 件作品）。

聚餐邏輯測試：`node scripts/experiments.test.mjs`。主要檔案為 `lab/table.js`、`lab/experiments-core.js` 與共用 `lab/experiments.css`。

聚餐偏好僅做文字標籤比對；AIoT 畢業專題的原始研究展示仍在關於頁（`about.html#aiot`）。

- [首頁作品集](https://austenjuan2222.github.io/my-website/)
- [極限街頭對決：Cyber Fighter](https://austenjuan2222.github.io/my-website/game.html)：瀏覽器格鬥小遊戲
- [猜拳對決](https://austenjuan2222.github.io/my-website/rps.html)：Firebase 即時連線的線上猜拳
- [天氣預報](https://austenjuan2222.github.io/my-website/weather.html)：即時天氣與一週預報

作品集另有兩種版型（右下角「原版／影像帶／球形」切換，同一批七件作品）：

- [影像帶版](https://austenjuan2222.github.io/my-website/designs/ribbon.html)：捲動讓影像帶沿 3D 軌道前進、收成作品牆（`lab/video-ribbon.js`）。
- [球形版](https://austenjuan2222.github.io/my-website/designs/sphere.html)：21 面作品卡的自轉球，拖曳/點選查看（`lab/sphere-gallery.js`）。兩版共用海報動態預覽（`lab/img/motion-previews/`，非功能錄影）與 WebGL 失敗時的真實列表保底。

## 配色工作室

- [配色工作室](https://austenjuan2222.github.io/my-website/palette.html)：空白鍵產生和諧配色（隨機、類似、互補、三角、分割互補、單色，在 OKLCH 空間計算），可鎖色、調整 2–7 色、指定主色、左右換位、復原重做；即時套用成網頁預覽（亮／暗）、10 階色階與 WCAG 對比矩陣；匯出 CSS／Tailwind／JSON、下載 PNG 色卡、分享連結（網址 hash），收藏存在本機。邏輯在 `lab/palette-core.js`，畫面在 `lab/palette.js`，測試：`node --test scripts/palette.test.mjs`。

## 專注時鐘

- [專注時鐘](https://austenjuan2222.github.io/my-website/focus.html)：番茄鐘做成一杯慢慢漲潮的水（canvas 波浪），專注／短休／長休自動輪替、每 N 次專注一次長休；雨聲、海浪、低噪背景音即時合成，只在專注時播放；結束鈴聲、可選通知、螢幕常亮、全螢幕專心模式；今天與 7 天專注統計存在本機。以結束時間戳計時，切分頁或重新整理不會跑掉。邏輯在 `lab/focus-core.js`，畫面在 `lab/focus.js`，測試：`node scripts/focus.test.mjs`。海報與分享圖由 PIL 繪製（`lab/img/poster-focus.jpg`、`og-focus.jpg`）。

## 倒數日

- [倒數日](https://austenjuan2222.github.io/my-website/countdown.html)：期待的日子做成流動漸層倒數卡（六種主題），天／時／分／秒翻動；多個倒數、每年重複（2/29 平年改 2/28）、過了顯示已過多久；分享連結把事件編碼在網址 hash，可存成 1080×1920 手機桌布。清單只存在本機。邏輯在 `lab/countdown-core.js`，畫面在 `lab/countdown.js`，測試：`node scripts/countdown.test.mjs`。

## 呼吸練習

- [呼吸練習](https://austenjuan2222.github.io/my-website/breath.html)：六瓣光花隨呼吸開合，平穩呼吸（5.5/5.5）、方塊呼吸（4-4-4-4）、4-7-8 三種節奏與 1／3／5 分鐘；柔和音調隨吸吐升降、換階段手機輕震、記錄今天練習分鐘。邏輯在 `lab/breath-core.js`，畫面在 `lab/breath.js`，測試：`node scripts/breath.test.mjs`。

## 五十音練習

- [五十音練習](https://austenjuan2222.github.io/my-website/kana.html)：平假名／片假名／混合，自選行（清音 46＋濁音半濁音 25），看字四選一，Leitner 五格加權讓不熟的字常出現，答錯立刻顯示讀音，傳統直排熟練表，有日文語音時可聽發音。邏輯在 `lab/kana-core.js`，畫面在 `lab/kana.js`，測試：`node scripts/kana.test.mjs`。

## 聲景混音台

- [聲景混音台](https://austenjuan2222.github.io/my-website/sound.html)：雨、遠雷、海浪、風、營火、溪流、鳥鳴、咖啡廳八種聲音以 Web Audio 即時合成（噪音＋濾波＋隨機排程事件），各自調音量；四組預設、15／30／60 分鐘定時淡出、`#m=` 分享混音。邏輯在 `lab/sound-core.js`，音訊與畫面在 `lab/sound.js`，測試：`node scripts/sound.test.mjs`。

## 圖片壓縮

- [圖片壓縮](https://austenjuan2222.github.io/my-website/squeeze.html)：拖曳／貼上／選檔放入多張照片，輸出 WebP／JPEG／PNG，可調畫質與長邊上限，每張可左右拖曳比較前後、顯示省下比例，單張或全部下載；依 EXIF 轉正並移除中繼資料，照片不上傳。邏輯在 `lab/squeeze-core.js`，畫面在 `lab/squeeze.js`，測試：`node scripts/squeeze.test.mjs`。
- [世界時鐘](https://austenjuan2222.github.io/my-website/clock.html)：同時看多個城市的時間，卡片天空依當地時間變成夜、晨、日、昏，太陽或月亮沿弧線移動；可設基準城市看快慢幾小時，拖動時間軸試算任一時刻，並標出所有城市都在上班的共同時段；城市清單存在本機，可複製分享連結。時區用瀏覽器內建 Intl，會自動算日光節約。邏輯在 `lab/clock-core.js`，畫面在 `lab/clock.js`，測試：`node scripts/clock.test.mjs`。

## 截圖工作台

- [截圖工作台](https://austenjuan2222.github.io/my-website/shot.html)：貼上／拖放／選檔放入截圖，加背景、內距、圓角、陰影、瀏覽器外框與輸出比例（含 1200×630 分享縮圖）；標註有箭頭、方框、螢光筆、文字、編號步驟、馬賽克與裁切，可復原重做；輸出 PNG 下載、複製、分享，多張可用同一套樣式批次下載。額外功能：一張橫式＋一張直式會自動切成「桌機＋手機」雙機身同框。全部在瀏覽器處理、不上傳。邏輯在 `lab/shot-core.js`，畫面在 `lab/shot.js`，測試：`node --test scripts/shot.test.mjs`。

## 穿搭試驗室

- [穿搭試驗室](https://austenjuan2222.github.io/my-website/fitting.html)：用同一位模特兒的真人照片分層疊穿，內層、外套、下身、帽子、包包各自更換，換外套不會改變底下的上衣；內層與下身必穿，部分白／灰款可換色；提供 14 套靈感預設、隨機穿搭、分享連結與本地收藏。圖層由 `scripts/build-fitting-layers.py` 從 `lab/img/fitting/*.webp` 切出（輸出在 `lab/img/fitting/layers/`），資料與邏輯在 `lab/fitting-wardrobe.js`，測試：`node --test scripts/fitting.test.mjs`。沿用 MotionSites Virtual Fitting 官方 prompt；來源與調整見 `docs/fitting-design-source.md`。照片切圖仍有邊緣與衣襬瑕疵，並非任意衣服的即時合成。

聚餐助手整合附近餐廳抽選、偏好協商與分帳，主要檔案另包含 `lab/dining-nearby.js`、`lab/dining-bill.js`、`lab/dining.css`。`lunch.html`、`split.html` 僅保留舊網址轉址。分帳純邏輯測試：`node scripts/split.test.mjs`。

2026-12-11 移除課表、睡眠、噪音、空堂、隱私模擬五項工具，以及作品搜尋與兩分鐘探索頁；相關歷史文件保留，AIoT 畢業專題仍在。

## 讓網站被看見

- 一句話定位：網站標題、Google 搜尋結果、LINE 預覽都用同一句
- Open Graph 圖：`og.jpg`（1200×630）
- favicon：`favicon.png`
- `sitemap.xml` 已提交到 Google Search Console
