# 網站門面細節優化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 修掉手機首頁「MJ / 探索」貼近作品卡的問題，讓分享縮圖與 favicon 跟現在的首頁一致，並清掉無障礙與載入的明顯問題。
**Architecture:** 純靜態網站，只改 CSS 與 meta，圖檔用 Playwright 從 HTML 原稿輸出；不改整體視覺風格。
**Tech Stack:** HTML/CSS、Playwright（截圖與輸出）、axe-core（無障礙掃描）。
**Spec（brainstorming 結論，Austen 不在線，依最可能解讀）:**
- 「MJ / 探索」在手機首頁改成跟導覽列同款的小字連結，放在提示文字那一列右邊，永遠不會碰到卡片；桌機與其他頁不動。
- 404、favicon、OG 其實已存在；缺口是 OG 圖與 favicon 還是舊版深藍＋綠三角，跟現在的 MJ 標誌與海報牆不一致 → 重畫成現行風格。各頁補齊缺的 og:type／twitter:card／og:url。
- 用 axe-core 掃首頁、about、404，修 serious/critical；量首頁傳輸量，修明顯浪費。

## Global Constraints
- 不改整體視覺風格；作品卡海報不動（work-posters 規則）。
- 改到快取資源要更新 ?v= 與 sw.js CACHE。

## Review Focus
- 375×667 小手機：探索連結不可與卡片標籤重疊。
- 夜晚場景（data-scene=night）文字顏色仍可讀。
- 探索連結點擊範圍 ≥ 44px。
- 桌機首頁位置不變。

### Task 1: 手機探索連結
**Files:** Modify `lab/site-upgrade.css`、`index.html`（?v=）、`sw.js`
- [ ] 改 `@media(max-width:759px){body.lab-page>.hub-launcher{...}}` 為文字樣式、top:12%
- [ ] Playwright 量 4 種手機尺寸 launcher 底邊 < 卡片標籤頂邊

### Task 2: favicon 與 OG 圖
**Files:** Create `scripts/brand/og.html`、`scripts/brand/icon.html`、`scripts/render-brand.mjs`；Modify `favicon.png`、`favicon.svg`、`icons/icon-*.png`、`og.jpg`、各頁 meta
- [ ] 輸出並目視檢查；`file` 確認尺寸 1200×630、1024/512/192

### Task 3: 無障礙與載入
- [ ] axe 掃描 → 修 serious/critical → 重掃為 0
- [ ] 跑既有測試 `node --test scripts/*.test.mjs` 全過
