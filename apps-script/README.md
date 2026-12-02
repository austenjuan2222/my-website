# 格鬥遊戲排行榜（Google Apps Script）

## 已重建部署

- Apps Script：https://script.google.com/home/projects/179frGscN1VazsuFUIOrSLffKcjB5ljKPP8hC_izEq5Od9WFo18XOkBRX/edit
- 試算表：https://docs.google.com/spreadsheets/d/1XPw_jZOgcehnKBj24B-KRk-APlwx3BVJc8ed1O75lqI/edit
- 網頁應用程式：https://script.google.com/macros/s/AKfycbz5rbtHlcT1WqmbPrcSTMWsWMcmOqTo-Vx5ZJKAQOgtuo5c8UryiaE6GbpexjwKZWbiBw/exec

新排行榜從空白開始，舊榜資料未遷移。Google 試算表本身不必公開。

## 更新部署

1. 開啟以上 Apps Script，將程式替換為 leaderboard.gs，儲存。
2. 初次重建才執行 setupLeaderboard 並授權；既有 SPREADSHEET_ID 存在時不會重建資料表。不要清除此指令碼屬性。
3. 部署 → 管理部署作業 → 編輯原網頁應用程式 → 新版本。執行身分為部署者、誰可以存取為「所有人」（含未登入者）。更新同一部署可保留網址。
4. 如果另建部署，更新 game.html 的 API_URL。
5. 無痕測試 /exec?action=getTop10，應得到 JSON status=success；再測試合法上傳及非法分數拒收。只儲存程式不會更新公開版本。

暱稱去除標記及控制字元、限 10 個 UTF-16 code units，拒絕等號開頭。分數僅接受 number 型別的 1–200 整數；同名保留最高分。快取限流在 ScriptLock 內檢查及更新，但 CacheService 為盡力快取，不保證防濫用。前端分數可被修改，上限檢查不代表驗證遊戲成績。
