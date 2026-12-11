# 兩個作品集版本與 About 的設計來源

2026-12-11：依使用者要求，撤下舊五套範本，換成兩個從 MotionSites 官方取得 prompt 的作品集版本；About 使用另一份個人展示風格。

| 使用位置 | 官方設計 | 來源 | 原始 prompt |
|---|---|---|---|
| `designs/shelf.html` | Shelf Hero | https://motionsites.ai/?prompt=vasari-vhs-hero | `design-shelf-hero-prompt.txt` |
| `designs/director.html` | Digital Director | https://motionsites.ai/?prompt=digital-director | `design-digital-director-prompt.txt` |
| `about.html` | Personal Showcase | https://motionsites.ai/?prompt=personal-showcase | `design-personal-showcase-prompt.txt` |

三份皆在官方設計視窗點選 Copy Prompt，保存剪貼簿完整原文（分別 28,975、9,163、7,101 字元）。沒有購買方案，也沒有以付費預覽冒充已取得的 prompt。亦查看 GetLayers Kai Nomura，因該次頁面沒有可用複製操作，未將其列作實作來源。

## 配合本人網站的調整

- Shelf：保留紙張、VHS 書背、抽出封面、分類與方向鍵選取；電影資料和影視圖換成本站八件真實作品與本地海報。
- Director：保留黑白、巨大字體、像素細節、作品揭示；範例人物、背景影片及獎項換成原創技術身份圖、實際技能與作品，未捏造客戶或獎項。
- About：保留全屏灰階場景、大字姓名與前景覆蓋的層次；範例肖像換成本人的國道預報網站畫面，不把陌生人像當成本人。原本的專題影片、海報、研究圖、技能、消息與聯絡、小鞭都保留。
- 三頁配合現有 GitHub Pages 採 HTML/CSS/JavaScript，沒有新增 React 建置程序；手機使用正常捲動，尊重減少動態設定。
- 舊 `白色/` 下五個 HTML 範本及其獨佔圖片撤下。主畫面仍為八個作品項目，設計版本只佔其中一項。
