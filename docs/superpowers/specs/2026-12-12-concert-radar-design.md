# 演唱會雷達（票探＋新演出通知）設計

## 意圖
Austen 想要類似 monitixx 票探的工具，並加上「發現 K-pop、J-pop 藝人新演唱會」。上線後不花 AI token，只用免費額度（GitHub Actions、GitHub Pages）。

## 調查結果（2026-12-12）
- monitixx：監看 10 個售票站的票區狀態，Web Push 通知釋票；不登入、不代購。
- 拓元、KKTIX 對雲端機房 IP 直接回 403（Cloudflare/封鎖），GitHub Actions 與 Workers 都讀不到；拓元 2026-05 曾因頻繁刷新封鎖約 2.5 萬帳號。
- ibon 公開 `api/Sitemap/Activities`（約 195 檔活動）與活動詳情 JSON `api/ActivityInfo/GetDetailData?id=`；robots.txt 只擋排隊頁。票區餘量走需 token 的非公開介面，不碰。
- Google 新聞 RSS 可抓「演唱會 開賣」新聞，但條款限個人閱讀器使用 → 只推給 Austen 自己的 Telegram，不公開顯示在網站。

## 做法（Approaches）
1. **（採用）雷達＋官方連結**：GitHub Actions 每 6 小時讀 ibon 公開清單與 Google 新聞 RSS，依藝人名單分類 K-pop／J-pop，新活動推 Telegram；網站頁面列出 ibon 活動與追蹤清單，按鈕連官方頁與 monitixx。
2. 本機監看腳本讀拓元/KKTIX：違反售票站條款、可能被封 IP/帳號，不做（Austen 若選再議）。
3. 只做雷達不連 monitixx：差異小，併入 1。

## 目標
- `concerts.html`：活動列表（全部／K-pop／J-pop 篩選、關鍵字搜尋、「新」標記＝7 天內首次出現）、追蹤清單（localStorage）。
- `concerts.json`：Actions 產生的公開資料（只含 ibon）。
- Telegram 通知：有新 K/J-pop 活動或新聞時推一則；沒設定 secrets 就略過。

## 非目標／反目標
- 不做餘票輪詢、不登入、不代購、不讀拓元/KKTIX。
- 每次執行對 ibon 最多 40 個詳情請求、每次間隔 ≥1 秒，只抓沒看過的 ID。
- 不把 Google 新聞內容放上公開網站。

## 留給實作者
版面沿用 weather.html 的深色樣式；藝人名單放 `data/concert-artists.json`，可手動增補。
