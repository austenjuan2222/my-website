# AIoT 專題展示區 Implementation Plan

**Goal:** 關於頁加 AIoT 展示區（影片／海報／連結），首頁卡片連過去。
**Architecture:** 純靜態 HTML＋ES module；`lab/aiot.js` 存素材，`lab/aiot-render.js` 渲染到 `#aiot`。
**Spec:** docs/superpowers/specs/2026-12-02-aiot-showcase-design.md

## Global Constraints
- 樣式只用 lab/about.css 既有 token（--card、--hair、--orange、--mono…），不新增色彩。
- 不動 pet.js、rps.html script、首頁版面。

## Review Focus
- 全部欄位空白：區塊仍完整、顯示「即將上線」，無 console error。
- YouTube 各種網址（watch?v=、youtu.be、shorts）都要能轉嵌入。
- 非 YouTube 影片（Drive）：顯示外連按鈕，不嘗試 iframe。
- 手機 390px 寬無水平捲動。
- 外部連結都 `target=_blank rel=noopener`。

### Task 1: 設定與渲染
- Create `lab/aiot.js`、`lab/aiot-render.js`（`ytId(url) -> string|null`，`render(el, data)`）
- Modify `about.html` #projects：加 `<div id="aiot">`、AIoT 卡加連結；`lab/about.css` 加 `.aiot-*` 樣式
- 驗證：node 測 ytId 三種網址；Playwright 截空白狀態與填假資料狀態（桌機、手機）
### Task 2: 首頁連結
- `lab/works.js` AIoT href → `about.html#aiot`
- 驗證：首頁點 AIoT 詳情 → 前往關於頁 #aiot
