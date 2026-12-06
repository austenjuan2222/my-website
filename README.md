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

## 三個新頁

- [穿搭試驗室](https://austenjuan2222.github.io/my-website/fitting.html)（`fitting.html`）：逛 WEAR 商品與穿搭預覽，收藏一套靈感，或上傳自己的衣服建立搭配板；主要檔案為 `lab/fitting.js`、`lab/site-upgrade.js`、`lab/upgrade-core.js`、`lab/fitting.css`。
  - **WEAR 外部圖片預覽**：目錄資料在 `lab/wear-catalogue.json`，圖片為外部來源，需要網路才能顯示，也可能因原站移除或限制而失效；只預覽不代表原站授權。安全規則見 `lab/upgrade-core.js` 的 `safeImage`／`safeSource`／`validWear`：圖片僅允許 `https` 且 hostname 為 `images.wear2.jp`、`cdn.wimg.jp`、`c.imgz.jp`，商品來源僅允許 `https://wear.jp` 的 `/item/<數字>/` 或 `/<帳號>/<數字>/`，一律拒絕 userinfo、假網域與非白名單；無效項目不顯示。
  - **每天 GitHub Actions 更新**：`.github/workflows/update-wear.yml`（每天 `cron: '20 1 * * *'`，另可 `workflow_dispatch` 手動觸發）執行 `python scripts/update-wear.py`，重新抓取並重新產生 `lab/wear-catalogue.json`，以 `github-actions[bot]` commit 後 `git pull --rebase` 再 push，最後觸發 GitHub Pages 重新建置；正規化與 allowlist 驗證見 `scripts/update-wear.py`，測試 `python scripts/test-wear.py`。
  - **上傳本地處理**：自己上傳的衣服圖片只在瀏覽器本地處理（縮圖、儲存、去背），不會上傳到伺服器；WEAR 圖片與自選圖片的來源與授權由使用者自行確認。
  - **AI 擷取與全身搭配**：點「AI 取衣服搭配」先預覽，再把衣物放到全身人台，手動拖曳、縮放、旋轉及修邊。單品照片與真人照使用不同的本地 AI 模型，衣物會裁去空白並依類別對位；取消不新增圖層。沒有照片上傳或付費推論帳號，首次需要下載模型。支援 PNG 與含透明衣物的 JSON 備份，儲存在瀏覽器的 `mj-manual-fit`，與原有搭配板分開。這是平面搭配，不能補出被遮住的衣料，也不模擬真實合身。模型授權、非商用評估限制及原始碼見 `docs/AI-MODELS.md`；操作和實測見 `docs/manual-fit.md`。
- [課表空堂助手](https://austenjuan2222.github.io/my-website/campus.html)（`campus.html`）：建立每週課表，看下一堂課倒數與目前上課，把真正的空堂帶進出發計劃；課表只留在你的瀏覽器，不會上傳；主要檔案為 `lab/campus.js`、`lab/campus.css` 與 `lab/upgrade-core.js`。
  - **帶入空堂**：把空檔時間以 `escape.html?minutes=N` 帶入[空堂逃生艙](https://austenjuan2222.github.io/my-website/escape.html)，N 為 15..720 的整數分鐘（本載入上限 720）；`escape.html` 初始化會讀取 `minutes` 並同步滑桿（max 720、step 1）與 output，無效值沿用預設。空堂逃生艙也載入 `lab/site-upgrade.js`。
  - **行事曆匯出**：下載 `.ics`，從各科下一次日期起每週重複 18 次（`RRULE:FREQ=WEEKLY;COUNT=18`），不含國定假日與停課資訊；文字轉義 CRLF／逗號／分號，每行 UTF-8 不超過 75 bytes。邏輯在 `lab/upgrade-core.js`，測試 `scripts/upgrade.test.mjs`。
- [兩分鐘探索](https://austenjuan2222.github.io/my-website/explore.html)（`explore.html`）：先玩一個小實驗，再認識作品背後的孟杰；三段互動、兩分鐘就能出發，或「給我 30 秒」隨機一件作品，站內作品以 iframe 載入；主要檔案為 `lab/explore.js`、`lab/explore.css`。

上述 `lab/*-core.js` 純邏輯的測試：`node --test scripts/*.test.mjs`；WEAR 上游解析與 allowlist 測試：`python scripts/test-wear.py`。本站新頁已列入 `sitemap.xml`。

## 讓網站被看見

- 一句話定位：網站標題、Google 搜尋結果、LINE 預覽都用同一句
- Open Graph 圖：`og.jpg`（1200×630）
- favicon：`favicon.png`
- `sitemap.xml` 已提交到 Google Search Console
