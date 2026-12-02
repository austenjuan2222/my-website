# AIoT 專題展示區（設計）

## 意圖
Austen：「專題物聯網那個看可不可以連到我專案的影片或海報或展示網站，不要只有介紹。」首頁 AIoT 卡片目前只連到關於頁一張文字卡。

## 現況
repo、專案檔案都沒有 AIoT 的影片、海報或網址（lab/img/aiot.jpg 是程式畫的文字海報）。已請 Austen 提供素材。

## 目標 / 非目標
- 目標：AIoT 卡片點進去能看到影片、海報（大圖或 PDF）、展示網站／GitHub 連結。
- 目標：素材集中在一個設定檔 `lab/aiot.js`，之後填網址即可上線，不用改版面。
- 非目標：不改首頁、關於頁的整體風格（Maya Lind／Experiments Gallery prompt 照舊）。
- 反目標：不放假影片或假連結；沒有素材的格子要誠實顯示「即將上線」。

## 做法（考慮過的）
1. **關於頁 #projects 內加展示區（選這個）**：沿用 about.css 的 bcard／chip，同一頁看介紹＋素材，改動最小。
2. 獨立 aiot.html：較完整，但要新做一頁版型，容易偏離選定風格。
3. 只在首頁卡片詳情面板加按鈕：空間太小放不下影片。
Austen 不在線上，依最可能解讀選 1，已在 thread 說明，可改。

## 設計
- `lab/aiot.js`：`export const aiot = { video, poster, posterPdf, demo, repo }`，空字串＝未提供。
- 關於頁 `#aiot` 區塊：影片格（YouTube 網址轉 youtube-nocookie 嵌入，點封面才載入 iframe；其他網址顯示「觀看影片 ↗」）、海報格（有 poster 顯示圖，點開 posterPdf 或原圖）、連結列（展示網站、GitHub）。空的格子顯示「即將上線」。
- 首頁 works.js 的 AIoT href 改 `about.html#aiot`；詳情按鈕文字 about 頁通用不動。
- 原 #projects 的 AIoT 文字卡加「看影片與海報 →」連到 #aiot。
