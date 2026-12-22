# 布丁龍 3D 桌寵 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 首頁作品牆右下角加一隻原創 3D 布丁龍桌寵，可問答、可跳舞。
**Architecture:** 純函式（跳舞判斷、舞步姿勢）放 `lab/pudding-core.js` 並以 node 測；three.js 場景與對話 UI 放 `lab/pudding-pet.js`，首頁 load 後 idle 才動態 import，重用首頁已有的本地 three。問答重用 `pet-brain.js` 本地答案＋ `PET_AI_ENDPOINT`。
**Tech Stack:** three.js（lab/lib/three，importmap 已設定）、Web Audio、原生 CSS。
**Spec:** Austen 原話：「作品集頁面新增奶龍桌寵 3d、可以問他問題、可以叫他跳舞」。角色改為原創布丁龍（版權）。

## Global Constraints
- 不可用奶龍的名字、外型、配色；原創布丁龍：奶油色身體 #fff1cc、焦糖頭頂 #c27a2c、小角、小尾巴、腮紅。
- 不可拖慢首屏：three 與桌寵程式只在 load＋requestIdleCallback 後載入。
- 減少動態：不自動晃動，跳舞改為小幅擺動。
- 音效預設關閉。
- 改 index.html 引用要更新 sw.js CACHE。

## Review Focus
- 手機寬 390：桌寵不擋作品牆卡片與底部「其他網站風格」連結 → 尺寸縮小、對話框全寬。
- WebGL 不可用：不顯示 3D，只留文字按鈕仍可問答。
- AI 逾時或失敗：回本地答案。
- 「跳舞」「跳支舞」「dance」都觸發跳舞，「舞蹈作品」這類不誤觸？→ 以動作詞判斷。
- 連點跳舞：重新開始，不疊加。

### Task 1: pudding-core.js（純函式）
- Produces: `isDanceRequest(q: string) => boolean`、`dancePose(t: number, reduce: boolean) => {y, spin, tilt, armL, armR, squash}`、`DANCE_SECONDS = 6`。
- Test: scripts/pudding.test.mjs：'跳舞'/'跳支舞給我看'/'dance'/'可以跳個舞嗎' → true；'Austen 是誰'→false；dancePose(0) 平靜（|y|<0.01）；reduce 時 |spin|==0 且 |y|<0.05。

### Task 2: pudding-pet.js＋css＋接到首頁
- three 場景：低多邊形球體組合（身體、頭頂焦糖、角、手、腳、尾巴、眼睛、腮紅），閒置呼吸動畫，點擊開對話。
- 對話：chips「跳舞！」「Austen 是誰」「有哪些作品」，送出 → isDanceRequest 先處理，再 PetBrain.answer，fallback 時問 AI。
- 驗證：Playwright 1440 與 390 截圖，console 無錯誤，跳舞時截圖。
