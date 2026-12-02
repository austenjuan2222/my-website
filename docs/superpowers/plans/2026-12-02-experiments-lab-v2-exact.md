# 首頁 v2 逐字重做 Implementation Plan

**Goal:** 首頁改成 prompt 原樣的單一全螢幕作品實驗室，其餘區塊搬到 about.html。
**Spec:** docs/superpowers/specs/2026-12-02-experiments-lab-v2-exact-design.md

### Task 1：about.html
- 由舊 index.html 複製，刪掉 `section.lab`、`#lab-detail` 與 initLab 腳本；導覽「作品」→ index.html；加一個簡短頁首標題。
- 驗證：無 console 錯誤，錨點 #about…#contact 可到，小鞭與天氣正常。

### Task 2：lab-core 新純函式（TDD）
- `wheelDelta(dy, dx, mobile)` = (|dy|>|dx|?dy:dx)×.00042×(mobile?2:1)
- `gridRect(i, W, H)`：5×2 置中格、卡寬 .13W、比例 .68
- `crossJump(rand)` ∈ {3,4,5,6}
- 測試加到 scripts/lab-core.test.mjs，先紅後綠。

### Task 3：index.html + lab.js + lab.css 照 prompt 重寫
- 版面百分比、字級照第 3、8 節；輸入照第 5 節；LIST/GRID 照第 7 節（uGrid、uGR、lerp 1-.88^(dt×60)、重跑揭露、標題/刻度/十字淡出）。
- SFX WebAudio 660/1400/440/220 Hz。
- 驗證：1440／768／390 截圖對照 ref.jpg、滾輪會動、點卡開詳情、Esc 關閉、GRID 切換、無頁面錯誤；node 測試全過。
