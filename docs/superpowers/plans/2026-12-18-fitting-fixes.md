# 穿搭試驗室修正 Implementation Plan

**Goal:** 修正實測找到的版面與互動問題，不改 MotionSites 原版風格。
**Architecture:** 只動 fitting.html、lab/fitting.css、lab/fitting.js；資料層 fitting-wardrobe.js 不變。
**Spec:** Austen 2026-12-18「穿搭網頁自行判斷哪裡需要修正」；問題清單來自 1440／1280／820／390 實測截圖。

## Global Constraints
- 不改配色、字型、玻璃面板等原版風格。
- 換版本號 ?v=20261218a 讓快取更新。

## Tasks
1. 衣櫃款式格不再撐滿剩餘高度（.style-grid flex:0 1 auto），色票緊跟在款式下方。
2. 只有一種顏色的款式，色票區改顯示「這款只有原色」。
3. 「上一步」停用時有明顯停用樣式。
4. 頁面加 h1（視覺隱藏），手機版頁首顯示「穿搭試驗室」。
5. 平板（768–1023）「目前穿著」清單兩欄、面板加高，能看到全部已穿衣物。
6. 換衣服時舊圖層留到新圖層載好才移除；完成時清掉該部位所有舊圖層（避免快速連點殘留）。

## Verification
- node --test scripts/fitting.test.mjs 全過。
- Playwright：四種尺寸截圖、模擬慢網路連點，確認每部位圖層數 ≤ 1、無 console 錯誤。
