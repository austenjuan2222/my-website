# 首頁 v2：照 Experiments Gallery prompt 逐字重做（設計）

日期：2026-12-02　需求者：Austen　狀態：Austen 指示「直接複製 Experiments Gallery 的 prompt 再去改」

## 為什麼
v1（PR #16）為了保留所有區塊，把首屏做成長頁面裡的釘住區塊，加了中文導覽、天氣、小鞭、副標，Austen 覺得「完全不一樣，也不會動」。

## 目標
- index.html 就是 prompt 描述的單一 100vh 畫面：`overflow:hidden`、滾輪／拖曳／方向鍵帶動、無限循環 30 張卡、無吸附。
- 位置、字級、動效、玻璃後製數值全部照 prompt 第 1–8 節。
- 補齊 v1 沒做的：LIST/GRID 變形成 5×2 格、SFX 方塊波音效、LAB.EXP 提示泡泡、十字點擊跳 3–6 張、原版導覽與頁尾位置（英文標籤）。

## 「改」的部分（只換內容，不換版面）
- VEKTOR LAB → 阮孟杰；VZX → MJ；VEKTOR → MENG-JIE；HELLO@VEKTOR.LAB → 改成 LET'S TALK 連到 about.html#contact。
- 10 張卡＝ Austen 自己的 10 件作品（沿用 lab/works.js 與 lab/img 海報）；詳情多一顆「開啟作品 →」。
- ABOUT 連到 about.html。
- 旋轉十字影片不能盜連，改用現有 CSS 3D 金屬十字（mix-blend 一樣）。

## 其他區塊
原首頁的關於、技能、研究專案、小工具、最新消息、聯絡、頁尾、小鞭、天氣全部搬到 about.html（內容不變），導覽列「作品」連回首頁。

## 非目標
不改遊戲頁、工具頁、rps.html。不盜連 motionsites 圖片與影片。

## 反目標
- 手機卡片超出畫面或字太小（手機卡寬沿用 v1 依高度計算）。
- 沒 WebGL 的人看到空白（顯示 DOM 作品卡牆＋ABOUT 連結）。
