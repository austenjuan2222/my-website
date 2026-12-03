# 阮孟杰｜AIoT 與互動網頁作品集

大同大學資工系，展示智慧物聯網與互動網頁作品。

網站：https://austenjuan2222.github.io/my-website/

## 作品

- [空堂逃生艙](https://austenjuan2222.github.io/my-website/escape.html)：往返、停留、緩衝與預算篩選，雷達與結果連動；附近餐飲用 Overpass／Photon 備援，降雨來自 Open-Meteo。
- [聚餐協商桌](https://austenjuan2222.github.io/my-website/table.html)：成員條件取交集、分享方案快照、帶入分帳估算；沒有即時多人同步。
- [AIoT 隱私實驗台](https://austenjuan2222.github.io/my-website/privacy-lab.html)：合成資料的聯邦平均教學模擬、節點播放、對照曲線、CSV 下載與設定分享。

三項工具的邏輯測試：`node scripts/experiments.test.mjs`。主要檔案為 `lab/escape.js`、`lab/table.js`、`lab/privacy-lab.js`、`lab/experiments-core.js` 與共用 `lab/experiments.css`。

空堂工具不提供實際路線、排隊、營業狀態或餐價；缺少價格時必須補入估算才能核對預算。聚餐偏好僅做文字標籤比對。隱私實驗的雜訊強度不是 ε，也不代表正式差分隱私保證；原始研究展示仍在關於頁。

- [作品搜尋與收藏](https://austenjuan2222.github.io/my-website/projects.html)：關鍵字與分類篩選、收藏、最近從此頁開啟的 4 件作品。收藏及紀錄只保存在訪客的瀏覽器；作品資料沿用 `lab/works.js`。

- [首頁作品集](https://austenjuan2222.github.io/my-website/)
- [極限街頭對決：Cyber Fighter](https://austenjuan2222.github.io/my-website/game.html)：瀏覽器格鬥小遊戲
- [猜拳對決](https://austenjuan2222.github.io/my-website/rps.html)：Firebase 即時連線的線上猜拳
- [天氣預報](https://austenjuan2222.github.io/my-website/weather.html)：即時天氣與一週預報

## 讓網站被看見

- 一句話定位：網站標題、Google 搜尋結果、LINE 預覽都用同一句
- Open Graph 圖：`og.jpg`（1200×630）
- favicon：`favicon.png`
- `sitemap.xml` 已提交到 Google Search Console
