# 極光琴 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 新增 aurora.html：觸控演奏的生成音樂畫布，並上架為作品牆第 12 件。
**Architecture:** 純函式放 lab/aurora-core.js（音階、頻率、顏色、循環排程、流場），可用 node 測；畫面與聲音放 lab/aurora.js（Canvas 2D＋Web Audio）；樣式 lab/aurora.css。
**Tech Stack:** 原生 ES modules、Canvas 2D、Web Audio、node:assert 測試、Playwright 截圖。
**Spec:** docs/superpowers/specs/2026-12-21-aurora-loom-design.md

## Global Constraints
- 不加任何外部程式庫或音檔；觸控目標 ≥44px；prefers-reduced-motion 減量。
- 海報強色 #3d5cff；code 'AURORA LOOM'；id 'aurora'。

## Review Focus
- 第一次點擊前 AudioContext 被瀏覽器暫停 → 第一次手勢時 resume，畫面照常出粒子。
- 手機多指同時按 → 每根手指各自發聲、各自拖曳不串音。
- 分頁切到背景再回來 → 循環重播不會一次補放一堆音（以 loop 相位計算，跳過過期事件）。
- 視窗縮放／手機轉向 → 畫布重設尺寸、devicePixelRatio 上限 2。
- 粒子爆量 → 上限截斷，丟最舊的。

### Task 1: aurora-core.js 純函式
- Produces: `SCALES`（4 個情緒：{id,name,steps,root,palette,wave}）、`pitchAt(y01, mood, octaves=3) -> {midi, index}`、`midiToHz(m)`、`hueFor(index, mood)`、`loopDue(events, prevPhase, phase, len) -> events[]`（處理跨圈）、`quantize(t, len, grid)`、`curl(x,y,t) -> [dx,dy]`、`capParticles(n, max)`。
- 測試 scripts/aurora.test.mjs：y=0 最高音、y=1 最低音；音階內音都屬於 steps；midiToHz(69)=440；loopDue 在 prev=0.9, phase=0.1 時回傳 0.95 與 0.05 的事件；curl 回傳有限數。
### Task 2: aurora.html＋aurora.js＋aurora.css
- 全螢幕畫布、浮動玻璃控制列（情緒、錄音、清除、自動、聲音、存圖），首次提示「點或拖動畫面開始演奏」。
- 驗證：Playwright 桌機 1440、手機 390 截圖，模擬點擊與拖曳，console 無錯誤。
### Task 3: 上架
- 海報 scripts/posters/aurora.html → poster-aurora.jpg；og-aurora.jpg；works.js、index.html 保底牆與 JSON-LD、about.html、designs/ribbon.html、designs/sphere.html、sitemap.xml、sw.js CACHE、lab-core.test 清單。
- 驗證：node scripts/*.test.mjs 全過。
