# 配色工作室 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** 新增 palette.html 配色工作室並上架作品牆。
**Architecture:** 純邏輯 `lab/palette-core.js`（無 DOM），畫面 `lab/palette.js`，樣式 `lab/palette.css`，獨立於 experiments.css。
**Tech Stack:** 原生 HTML/CSS/ES module，node:test，Playwright 截圖。
**Spec:** docs/superpowers/specs/2026-12-21-hue-studio-design.md

## Global Constraints
- 不接 API、不需金鑰；字型沿用 system/ui-monospace，不新增 Google Fonts。
- 作品碼 `HUE STUDIO`，海報強色 #2f5bff，544×800。
- works.js 第 12 件；lab-core.test.mjs、index.html 保底卡、about.html、designs/ribbon.html、designs/sphere.html、sitemap、render-og-works、README、sw.js CACHE 都要改。

## Review Focus
- 非法 hex 輸入（`#zzz`、3 碼）→ 忽略或展開，不崩潰。
- 網址 hash 被改壞 → 退回隨機配色。
- OKLCH 超出 sRGB → 降彩度到可顯示。
- localStorage 不可用（無痕）→ 收藏功能靜默失效。
- 手機 390px 寬 7 色 → 色帶不擠爆、文字可讀。

### Task 1: palette-core.js
- Produces: `hexToRgb(hex)`, `rgbToHex(rgb)`, `normalizeHex(str)->string|null`, `rgbToOklch(rgb)`, `oklchToRgb({l,c,h})`（gamut clamp）, `contrast(hexA,hexB)->number`, `textOn(hex)->'#fff'|'#111'`, `generate({mode,count,base,locked,rng})->string[]`, `encode(hexes)->string`, `decode(str)->string[]|null`, `toCss/ toTailwind/ toJson(hexes)`, `scale(hex)->string[]`（50–900）。
- Test: scripts/palette.test.mjs — 往返轉換誤差 ≤1、contrast('#000','#fff')=21、鎖定色保留、decode 壞字串回 null、normalizeHex('abc')='#aabbcc'、generate 全部為合法 hex。
### Task 2: palette.html + palette.css + palette.js
- 舞台、工具列、預覽、對比矩陣、匯出、收藏；空白鍵產生、Ctrl+Z 復原。
### Task 3: 上架
- 海報、og、作品清單各處、sw.js；跑全部 node 測試；Playwright 桌機/手機截圖驗證。
