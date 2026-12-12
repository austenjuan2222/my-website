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

## 穿搭試驗室

- [穿搭試驗室](https://austenjuan2222.github.io/my-website/fitting.html)：五套預製穿搭切換及本地收藏。沿用 MotionSites Virtual Fitting 官方 prompt；來源與調整見 `docs/fitting-design-source.md`。目前不提供 WEAR 圖庫、任意衣服試穿或 AI 去背。

聚餐助手整合附近餐廳抽選、偏好協商與分帳，主要檔案另包含 `lab/dining-nearby.js`、`lab/dining-bill.js`、`lab/dining.css`。`lunch.html`、`split.html` 僅保留舊網址轉址。分帳純邏輯測試：`node scripts/split.test.mjs`。

2026-12-11 移除課表、睡眠、噪音、空堂、隱私模擬五項工具，以及作品搜尋與兩分鐘探索頁；相關歷史文件保留，AIoT 畢業專題仍在。

## 讓網站被看見

- 一句話定位：網站標題、Google 搜尋結果、LINE 預覽都用同一句
- Open Graph 圖：`og.jpg`（1200×630）
- favicon：`favicon.png`
- `sitemap.xml` 已提交到 Google Search Console

## 演唱會雷達

- [演唱會雷達](https://austenjuan2222.github.io/my-website/concerts.html)：整理 ibon 公開活動清單，標出 K-pop／J-pop，能追蹤場次（存在本機）。
- `.github/workflows/update-concerts.yml` 每 6 小時執行 `scripts/update-concerts.mjs`，更新 `concerts.json`；有新的 K-pop／J-pop 演出或新聞就推 Telegram。
- Telegram 設定：找 @BotFather 建機器人取得 token，傳一則訊息給它後到 `https://api.telegram.org/bot<token>/getUpdates` 找 chat id；在 repo Settings → Secrets and variables → Actions 新增 `TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHAT_ID`。沒設定就只更新網頁不推播。
- 藝人名單：`data/concert-artists.json`，可自行增補。測試：`node --test scripts/concert.test.mjs`。
- 限制：拓元、KKTIX 會擋自動讀取，不做餘票輪詢；釋票通知可用票探 monitixx。
