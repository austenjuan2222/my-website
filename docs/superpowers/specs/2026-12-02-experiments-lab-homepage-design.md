# 首頁改版：Experiments Lab 作品實驗室（設計）

日期：2026-12-02　需求者：Austen　狀態：Austen 已於 thread 回覆「OK」核准

## 為什麼

Austen 想讓首頁版面更好看，要求從 motionsites.ai／getlayers.ai 的免費風格 prompt 中挑選。他選了 motionsites 的 **Experiments Gallery**（`?prompt=experiments-gallery`）。條件：首頁現有區塊全部保留，原本風格可以換。

## 目標

- 首屏變成全螢幕 WebGL「作品實驗室」：10 張作品卡排成微笑弧線，中間最高、往兩側變矮。
- 大標題在移動時跳亂碼，停下時顯示中間那張作品的代號與中文名。
- 螢幕邊緣有玻璃折射＋紅綠藍分光，邊框流光緩慢在薄荷、青、藍、薰衣草、粉之間變化。
- 點卡片開詳情（說明＋開啟按鈕連到該頁）。
- 其他區塊全部保留，改成同一套近黑底＋等寬字風格。

## 非目標

- 不改遊戲頁、小工具頁、天氣頁、rps.html（Firebase 設定不動）。
- 不使用 motionsites 的圖片、影片或 VEKTOR LAB 品牌，全部換成 Austen 自己的截圖與名字。
- 原 prompt 的 SFX 音效、旋轉十字影片、LIST/GRID 變形：本版不做（YAGNI）。調色盤按鈕保留，因為成本低又好玩。

## 反目標（做了也算失敗）

- 首屏擋住捲動，使用者滑不到下面的區塊。
- 手機上卡片或標題超出畫面、字太小。
- 不支援 WebGL 或開了「減少動態」的人看到空白畫面。

## 做法比較

1. **首屏釘住，往下捲時卡片橫移（採用）**：hero 區高度 = 100vh + 捲動距離，內層 sticky。捲動進度換算成卡片位置，捲完自然放開。拖曳與方向鍵改成捲動頁面，所以只有一個真實來源。保留原本的長頁面與 Lenis。
2. **原版全螢幕不可捲**：最忠於 prompt，但其他區塊就得搬到別頁，違反「全部保留」。
3. **獨立 lab.html**：首頁幾乎不變，等於沒改版面。

## 設計

- **檔案**：`lab/lab-core.js`（純函式，可在 node 測）、`lab/works.js`（10 件作品資料）、`lab/lab.js`（three.js 場景＋玻璃後製＋互動）、`lab/lab.css`、`lab/img/*.jpg`（自己的截圖，約 800px 寬）。
- **three.js**：沿用首頁既有 importmap 的 `three@0.143.0`，移除蟲洞 Tunnel 程式碼。
- **作品卡圖**：2026-12-02 Austen 嫌截圖版太醜，改成程式繪製、仿原版的高彩度實驗海報；全站顏色也改成原版（#0f0e14 底、#e7e4ee 字、無薄荷綠）。
- **作品（依序）**：CYBR FGHT 格鬥遊戲、RPS LIVE 線上猜拳、LNCH PICK 午餐吃什麼、SPLT BILL 聚餐分帳、SLP CYCL 睡眠週期、NOIS METR 噪音計、WTHR TPE 天氣預報、STCK PET 小鞭、AIOT LAB 畢業專題（沒有實拍，改用程式畫的文字海報，之後可換照片）、DSGN VRSN 設計版本。
- **幾何／動效數值**：照 prompt 第 4–6 節（CARD_W .174W、PITCH .1786W、top/bottom smoothstep 曲線、5×7 方塊揭露、玻璃 rim .17·min(W,H)、RGB 色散 1.06/1.00/0.94、三色流光公式）。手機（<760px）用 prompt 的手機常數。
- **字體**：JetBrains Mono＋Noto Sans TC（中文）。顏色 `--base #0f0e14`、`--txt #e7e4ee`、`--mute rgba(231,228,238,.56)`。
- **首屏文字**：h1「阮孟杰 作品實驗室」＋一句介紹；底部有大標題（亂碼）、進度刻度、調色盤（BLACK/RED/GREEN/YELLOW/BLUE）、台北天氣小膠囊、「往下捲動」提示。
- **其他區塊**：關於、技能、研究專案、小工具、最新消息、聯絡＋頁尾。分享鈕移到頁尾。小鞭照舊。卡片改成平面深色、小圓角、無玻璃模糊，標題去掉 emoji。
- **保底**：沒有 WebGL 或 `prefers-reduced-motion` → 首屏不釘住，改顯示 DOM 作品卡牆（同樣 10 件，可點）。

## 留給實作者

- 詳情面板的排版細節、桌機各元素精確位置，照 prompt 比例微調到不和既有導覽列重疊。
