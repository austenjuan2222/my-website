# 穿搭頁設計來源

2026-12-11 依使用者要求，保留原本五套穿搭示範，停止 WEAR 圖庫與去背流程。

- 原始設計：MotionSites **Virtual Fitting**。
- 官方來源：https://motionsites.ai/?prompt=virtual-fitting
- 取得方式：在官方設計頁點選 **Copy Prompt**，將剪貼簿原文完整保存於 `motionsites-virtual-fitting-prompt.txt`（14,382 字元）。不是自行改寫後冒稱原始 prompt。
- 本次沿用：明亮房間、半透明 FIT 字樣、玻璃卡片弧形輪播、五套人物圖、掃描換裝、方向鍵與拖曳。
- 配合個人網站調整：中文文案、返回作品頁、收藏取代購買，不提供商店價格或假試穿。示範為五套預製人物圖，並非任意衣服的即時合成。
- 原文保留完整；其中要求的購物操作、自訂游標、單屏限制等，實作依本站既有無障礙與手機操作調整。
- 新的 3D 人台／16 件衣櫃模組沒有接入本次頁面。

保留既有本地房間、人物與衣服素材；頁面不讀取 WEAR 圖片、不載入 AI 模型，也不修改既有衣櫃儲存資料。

## 2026-12-15 分層疊穿

- 使用者要求：換外套時不能改變底下的上衣，各部位要能獨立更換。
- 限制：舊的照片素材是整張人物圖，無法把衣服拆成獨立圖層，照片 sprite 因此做不到分層換裝。
- 做法：改為在頁面內即時繪製的參數化 SVG 衣物，內搭、中層、外套、下身、鞋子、帽子、眼鏡、頸部、包包、手腕、腰帶各自是獨立 slot；紮進褲子、外套敞開／扣上為獨立開關。
- 提供 14 套靈感預設（沿用舊穿搭名稱）、隨機穿搭，以及 localStorage 本地收藏。
- 照片素材：穿搭頁不再載入 `lab/img/fitting` 的人物與衣物 sprite（只用 `room.webp` 當房間背景），原檔保留；`lab/manual-fit.js` 仍使用 `mannequin.svg`，`lab/manual-fit-core.js` 註解提到 `model.webp` 的裁切，不可刪除。
- 視覺語言沿用 MotionSites：明亮房間、半透明 FIT 字樣、玻璃卡片。
- 測試：`node --test scripts/fitting.test.mjs`。

## 2026-12-16 真人照片分層

- 使用者要求：SVG 人台與衣服不好看，要還原原本那位人物的臉，衣服用真實衣服，且各層仍要獨立疊穿。
- 做法：用 `scripts/build-fitting-layers.py` 把 `lab/img/fitting` 的 14 張模特兒照片（model、model-extra、model-wardrobe、model-lookbook）依臉部位置縮放對齊到同一張 480x1076 畫布，切成透明 WebP 圖層：頭頸（共用，取自第一位模特兒）、9 款內層、4 款外套（附輪廓遮罩）、6 款下身、帽子、包包，共 22 張、約 0.4 MB，並產生 `manifest.json` 與 `lab/fitting-layers.js`。
- 疊層順序：下身、頭頸、內層、外套、包包、帽子。有外套時，內層用外套輪廓遮罩裁切，擋掉露在外面的袖子與手。
- 換色：白／灰色系款式（基本 Tee、大學 Tee、亞麻襯衫、連帽上衣、西裝褲）在瀏覽器用 canvas 保留明暗上色（`lab/fitting-tint.js`），其餘款式是照片原色。
- 移除：SVG 衣物與人台、紮進／敞開開關、鞋子、中層、頸部、眼鏡、手腕、腰帶；內層與下身改為必穿。
- 分享連結與收藏沿用 `#look=slot-item-color`、`mj-fitting-looks-v2`；舊款式 id 找不到時丟棄並補基本款，v1 的 demo-N 仍可遷移。
- 已知限制：原始照片的手臂、手與衣襬位置各不相同，切圖後手邊與袖口仍有些許殘邊；下身只到大腿；西裝褲換色時壓縮明暗對比以避免雜訊，因此皺褶較平。
- 測試：`node --test scripts/fitting.test.mjs scripts/manual-fit.test.mjs`。
