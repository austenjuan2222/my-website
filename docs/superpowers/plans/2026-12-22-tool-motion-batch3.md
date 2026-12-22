# 工具頁動態改版第三批（聚餐助手／配色／極光琴）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 依 Austen 2026-12-21 在決定卡選定的款式，替三個工具頁加上動態外觀：聚餐助手＝MotionSites Seoul、配色工作室＝Kicklab、極光琴＝Serene。

**Architecture:** 沿用前幾批做法：每頁新增 `lab/<tool>-<style>.css` 與 `lab/<tool>-<style>.js`（module，排在原本 JS 之後），HTML 只加外層標記與 body class；原本工具 JS 不改。只參考公開預覽圖與預覽影片（prompt 原文取不到），CSS 第一行只留出處。

**Tech Stack:** 原生 HTML/CSS/JS、Canvas 2D；無新相依。

**Spec:** 決定卡選擇（本 thread）＋各款公開預覽影片。

## Global Constraints
- 站名 MENG-CHIEH、logo MC；prompt 原文與來源程式碼不進 repo／PR／commit。
- 更新該頁 `?v=` 版本號；`sw.js` CACHE 若列該檔一併更新。
- `prefers-reduced-motion: reduce`：無進場動畫、無粒子／火焰、直接顯示終態。
- 配色用 `lab/palette.css` 淺色版面不動，新樣式只加在 `lab/palette-kicklab.css`；極光琴核心 `lab/aurora-core.js` 不動。
- 一頁一個分支與 PR，合併前同步 main，合併後線上實測 1440 與 500 寬。

## Review Focus
- 手機 500 寬：新首屏不可造成水平捲動（每頁 `scrollWidth <= innerWidth` 檢查）。
- 外部預覽圖載入失敗：首屏仍可讀（有漸層底色，文字不靠圖片對比）。
- 減少動態：截圖確認終態完整。
- 原本功能：聚餐三步驟按鈕、配色「換一組」、極光琴點擊發聲仍可用（console 無錯誤）。
- 鍵盤與螢幕報讀：新增裝飾 `aria-hidden`，標題保留可讀文字。

---

### Task 1: 聚餐助手 Seoul（lab/table-seoul.css、lab/table-seoul.js、table.html）
- 首屏改深色菜單：字距寬的襯線品牌列、找店／共識／分帳分頁（底線滑動）、左側大襯線標題＋說明＋價格位（每人預算）＋數量鈕與「開始」按鈕、右側石鍋（公開預覽圖裁切）＋蒸氣、切分頁時火焰爆開再收。
- 驗證：Playwright 1440／500 截圖、點三個分頁、console 無錯。

### Task 2: 配色工作室 Kicklab（lab/palette-kicklab.css、lab/palette-kicklab.js、palette.html）
- 首屏：整頁底色＝目前選中色的漸層、超大白字色名被中間的色卡疊（像鞋子壓字）、下方圓形色票列（點選切換、選中有白圈與 Select）、右上六角徽章列出 HEX、底部資訊列（對比度進度條、跳到工具）。切換時大字上下分裂淡出再進場。色票來源讀原本調色盤 DOM（MutationObserver），按「換一組」後同步。
- 驗證：同上＋按空白鍵換色後首屏同步。

### Task 3: 極光琴 Serene（lab/aurora-serene.css、lab/aurora-serene.js、aurora.html）
- 首屏：置中發光細襯線大標、白色膠囊按鈕、底部發光地球弧（公開預覽圖裁切＋大氣光暈）、左下「開聲音體驗」圓鈕；往下捲出現彩虹弧＋襯線引言＋雲朵段落，再接「怎麼玩」。
- 驗證：同上＋點畫面仍發聲（AudioContext 狀態 running）。
