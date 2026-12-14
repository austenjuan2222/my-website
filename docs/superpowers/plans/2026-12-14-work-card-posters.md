# 作品小卡海報統一 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 把首頁作品牆 6 張簡陋示意 SVG 海報，重畫成與 game/rps/weather/pet 同系列的插畫海報。

**Architecture:** 每張海報用一個 HTML 原稿（`scripts/posters/<id>.html`，544×800），由 `scripts/render-posters.mjs` 用 Playwright 截成 `lab/img/<id>.jpg`；`lab/works.js`、`index.html`、`about.html`、`designs/*.html` 改指向新 jpg。版面、卡片框、動效不動（Experiments Gallery prompt 照舊）。

**Tech Stack:** 純 HTML/CSS/SVG、Playwright（環境已裝）。

**Spec:** 本 thread 的決定：選項 A「統一成插畫海報系列」。

## Global Constraints
- 尺寸 544×800 JPG，quality 88。
- 系列規則（照現有 4 張）：滿版單一大主圖、無外框、無大標題；左上兩行 mono 小字、右下兩行 mono 小字，13px、letter-spacing .06em。
- 每張只用一組強烈配色，彼此不重複。

## Review Focus
- 卡片在 WebGL 牆（縮小）與手機格狀（約 110px 寬）都要看得出主圖。
- 舊 SVG 仍被其他頁引用 → 全部改到新 jpg，grep 不得殘留。
- sw.js 快取清單若列舊檔要更新。

### Task 1: 6 張海報原稿＋輸出腳本
- [ ] aiot / fitting / table / leaderboard / journey / freeway 各一個 HTML
- [ ] `node scripts/render-posters.mjs` 產出 6 張 jpg，逐張目視
- [ ] Commit

### Task 2: 換引用＋驗證
- [ ] 改 works.js、index.html、about.html、designs/ribbon.html、designs/sphere.html、sw.js 的引用與 cache 版本
- [ ] `node --test scripts/*.test.mjs` 通過
- [ ] 桌機 1440、手機 390 截圖（首頁、作品總覽、卡牆保底）
- [ ] Commit、開 PR
