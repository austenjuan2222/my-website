# 飛越真實台灣（太魯閣示範）Implementation Plan

> 本計畫由主 session 直接執行（Austen 不在線，採 Native）。

**Goal:** 新增 `taiwan.html`：在真實地形與正射影像上沿立霧溪自動飛行，物理天空與大氣透視。
**Architecture:** `scripts/build-taroko.py` 下載並處理資料 → `data/taroko/`（height.png 16-bit 編碼、ortho JPEG 分塊、meta.json）。`lab/flyover/` 的 three.js 模組只讀這些靜態檔。
**Tech Stack:** Python（numpy、Pillow、tifffile）、three.js（unpkg ESM）、沿用 `lab/freeway/sky-core.js` 的太陽位置。
**Spec:** docs/superpowers/specs/2026-12-13-taiwan-flyover-design.md

## Global Constraints
- 執行時不得對外呼叫資料 API；只載入站內檔案與 three.js 函式庫。
- 頁面標註 Copernicus DEM 與國土測繪中心來源。
- 總資料量 ≤ 8 MB；手機（390px）可操作。

## Review Focus
- WebGL2 不支援 → 顯示說明文字而非白屏。
- 手機貼圖上限 4096 → 影像分塊 ≤ 2048。
- 視窗旋轉／縮放 → 正確 resize。
- 頁面切到背景 → 停止渲染。
- 拖曳視角後 → 數秒回到航線視角。

### Task 1: 資料管線 — `scripts/build-taroko.py` 產出 `data/taroko/{height.png,ortho_{r}_{c}.jpg,meta.json}`；驗證：高度範圍 0–~3700 m、影像分塊可開。
### Task 2: 地形渲染 — `lab/flyover/terrain.js` `createTerrain(meta, textures) -> Mesh`，頂點 shader 讀高度、片段 shader 影像＋地形光照＋大氣透視；驗證：截圖可辨識峽谷。
### Task 3: 天空、海、谷霧與飛行 — `lab/flyover/app.js`；驗證：桌機 1440 與手機 390 截圖、主控台無錯。
### Task 4: 頁面與入口 — `taiwan.html`、來源標註；驗證：Playwright 截圖。
