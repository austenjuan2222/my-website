# 飛越真實台灣交接

日期：2026-12-14（Asia/Taipei）。目前主控：本次 Codex 工作階段。

## 使用者授權與狀態

使用者要求先測試太魯閣 → 清水斷崖，再擴到全臺；目前無法提供真機，已明確同意依桌機、手機模擬及故障測試結果擴展。實體手機效能保留未確認。尚未授權發布、部署或付費，沒有推送或部署。

工作分支：`codex/taiwan-flight-validation`，起點 `4d670b61a08b870f0291e7609919146b4ff6b75e`。已完成補齊花嶼影像後的最終資料重建與本機驗收，交付更新檔與自含圖片的手機版報告；等待使用者確認發布。以 outputs 的最終報告、JSON 及本地提交為準。

## 工作位置與單一主控

- Checkout：`C:/Users/TESTER/.codex/worktrees/taiwan-flight/my-website`，已附加本次 Codex 聊天。
- 原 Orca 目前未執行，沒有啟動其他協調者。原 checkout 的其他未提交工作未更動。
- 原始來源快取：`C:/Users/TESTER/Documents/Codex/2026-12-14/mywesite/work/taiwan-source`。
- 本機套件：同聊天 `work/python-libs`。設定 PYTHONPATH 才會載入；全域 Python 套件未更動。
- 使用者成果與原始證據：同聊天 `outputs/taiwan-validation`。
- 本地 HTTP 驗收使用 127.0.0.1:8765；測試結束可停止此工作階段啟動的 server。

## 實作

- 九條新航線：本島環遊、北臺灣、中央山脈、南臺灣、花東、澎湖（含望安、七美、花嶼）、金門、馬祖（含莒光）、綠島與蘭嶼。
- 預設入口 `taiwan.html` 為本島環遊；保留 `route=stream` 精細示範與 `route=demo` 舊環線。
- 全臺使用 18 景 Sentinel-2 影像與 Copernicus GLO-30 DSM，建置成站內 `data/taiwan/island-v1/`；175 組細節圖磚。
- 全臺約 100 m 高程取樣、25–30 m 有效影像，定位為高空概覽；太魯閣保留原 20 m 地形與正射影像，不宣稱兩者近景同等精細。
- 共用載入器支援區域格網與 2／8 倍細分，手機四塊、桌機八塊細節上限；按視野與前方航程載入，保留父層備援。
- 正常瀏覽只讀本站靜態檔，沒有外部 API、圖資或 three.js CDN 請求。
- 發布後應保持版本目錄不可變；下一批資料改用新版本目錄並保留前一版。更換程式時同步更新 flyover 模組與 CSS 查詢版本，避免舊快取混用。

## 修正的實際問題

- 斷線耗盡重試後永不恢復：online 事件重設限次重試。
- 海面與零公尺地形遠距深度衝突：海面下片段交給海面材質。
- 公開 Terrarium 來源在北海岸海面出現逾千公尺尖塔：已捨棄該來源，改用 Copernicus。回歸點從約 1,007 m 回到約 0.4 m。
- 最低雲量的部分幅景漏掉蘭嶼與其他離島：改選完整幅景，補跨 UTM 圖幅、澎湖南側、莒光、花嶼。
- 原 service worker 會讓圖磚故障注入被快取繞過：測試明確 bypass；產品 SW 對飛行程式與資料不攔截，實際安裝後已驗證。
- 空白鍵會攔截航線選單：互動元件保留原生鍵盤行為。
- 長署名會擠動／遮擋操作列：來源面板改為可捲動浮層，依實際操作列高度定位；手機可點擊操作且位置不移動。

## 驗證與限制

- 示範：六張桌機／手機固定鏡位；DPR 2 觸控 context 的控制、旋轉、八次實際 404、父層備援與重新連線恢復通過。舊版相同測試會失敗。
- 示範冷快取首輪約 4.47 MB；限速 200,000 bytes/s、150 ms 下可先顯示父層。
- 全臺：九條航線、18 組桌機／手機畫面載入測試、實際下拉選單導航通過。最終資料補齊後重跑，最新數據見 routes.json。
- 三次各 90 秒、DPR 2／觸控、390×844、新 context 連飛：本島、北臺灣、中央山脈。渲染器為桌機 NVIDIA RTX 4070；rAF 數據不能當實體手機效能。
- 實際 SW 安裝與飛行資源不被攔截已驗證；快速轉向、凍結／恢復、來源面板不擋操作通過。
- 4 個 native tests 驗證格網頂點、三角面積、繞向、父層曲面與 SW 子路徑路由。
- 來源日期與授權、每檔雜湊、完整解碼、父子格點及相鄰邊界、18 個本島／離島控制點與陸地近黑像素檢查，見資產驗收 JSON。
- 尚未確認：實體手機三次連飛、真機 FPS／GPU 記憶體、各真機瀏覽器，以及正式部署後線上驗收。
- 俯拍影像在垂直岩壁仍有拉伸，不是真實建物／岩壁攝影測量網格。矩形資料範圍也含鄰近海岸，不作行政邊界主張。

## 重跑

```text
node --test scripts/terrain-lod.test.mjs scripts/taiwan-sw.test.mjs
python -X utf8 scripts/check-taiwan-assets.py --report <report.json>
python -X utf8 scripts/check-taiwan-island-assets.py --report <report.json>
python -m http.server 8765 --bind 127.0.0.1
```

`scripts/taiwan-*-check.js` 與 `scripts/taiwan-flight-stability.js` 是 Playwright MCP 的函式檔。MCP 若只允許聊天根目錄，先複製到該聊天 work/ 再以 filename 執行；不用安裝 Playwright。

全臺建置：設定 PYTHONPATH 指向本機 work/python-libs 後，執行 `python scripts/build-taiwan.py --cache <source-cache>`。來源快取 v4 已處理花嶼完整覆蓋；不要退回舊的 v1/v2/v3 中間影像。只發布 index.json 引用的檔案與 build-report 清單，不把來源快取或舊試作資料上傳。

套件安裝於本機 work/：Rasterio、affine、attrs、certifi、click、click-plugins、cligj、NumPy、pyparsing，均免費。

## 授權來源

- Sentinel-2 COGs：<https://registry.opendata.aws/sentinel-2-l2a-cogs/>。
- Sentinel 影像授權：<https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice>。
- Copernicus GLO-30：<https://registry.opendata.aws/copernicus-dem/>；完整署名與授權：<https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM>。
- 原 PHOTO2 服務禁止大量下載，沒有擴大抓取：<https://maps.nlsc.gov.tw/pro/use_clause.jsp>；既有太魯閣示範依原紀錄保留。
