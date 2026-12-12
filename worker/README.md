# 小鞭 AI 代理（Cloudflare Workers AI）

已部署：https://pet-ai.austenjuan4.workers.dev （2026-11-25）

模型會被 Cloudflare 汰換，`MODELS` 依序嘗試，全部失敗時網站自動改用預設問答。要換模型就改這個清單再重新部署。

免費：Workers AI 每天有免費額度，不用綁卡，也不用申請模型金鑰。

## 方法 A：網頁後台（不用裝任何東西）
1. 到 https://dash.cloudflare.com 註冊／登入。
2. 左側 **Workers & Pages** → **Create** → **Create Worker**，名稱填 `pet-ai` → **Deploy**。
3. 按 **Edit code**，把 `pet-ai.js` 全部內容貼上，覆蓋原本的程式 → **Deploy**。
4. 回到這個 Worker → **Settings** → **Bindings** → **Add** → **Workers AI**，變數名稱填 `AI` → 儲存。
5. 複製網址（像 `https://pet-ai.xxx.workers.dev`）給 Claude，由 Claude 接到網站上。

## 方法 B：指令列
```
cd worker
npx wrangler login
npx wrangler deploy
```

## 更新（加上限流）
限流設定寫在 `wrangler.toml`，用方法 B 部署就會一起套用：
```
cd worker
npx wrangler login
npx wrangler deploy
```
同一個 IP 每分鐘最多 10 次，超過回 429，網站會自動改用預設問答。

## 安全
- 同一個 IP 每分鐘最多 10 次（Rate Limiting binding）。
- 只接受 `https://austenjuan2222.github.io` 來的請求（`ALLOWED_ORIGINS`）。
- 沒有任何金鑰在前端；額度用完時網站自動改用預設問答。

---

# freeway-live（國道即時路況中繼）

給 `freeway.html` 用。瀏覽器直接抓高公局 XML 會被 CORS 擋，所以由這個 Worker 轉成精簡 JSON（`GET /live` → `{t, s:{路段ID:[車速, 壅塞等級]}}`），邊緣快取 60 秒（高公局規定重複擷取間隔需 > 40 秒），只接受 `https://austenjuan2222.github.io` 與 `http://localhost:8765` 的請求。免金鑰、免費方案即可。

目前已部署在 `https://freeway-live.austenjuan4.workers.dev`，`freeway.html` 已設定好這個網址。

## 部署（方法 A：網頁後台）
1. Cloudflare 後台 → **Workers & Pages** → **Create** → **Create Worker**，名稱填 `freeway-live` → **Deploy**。
2. **Edit code**，貼上 `freeway-live.js` 全部內容 → **Deploy**。
3. 複製網址（像 `https://freeway-live.xxx.workers.dev`），在 `freeway.html` 前加：
   `<script>window.FREEWAY_LIVE_ENDPOINT='https://freeway-live.xxx.workers.dev'</script>`

## 部署（方法 B：指令列）
```
cd worker
npx wrangler deploy -c wrangler-freeway.toml
```

未部署或失敗時，網頁自動改用 `data/freeway/live-snapshot.json`（2026-12-12 的快照，需要時可用 `scripts/freeway-build.mjs` 重建），並標「資料時間（快照）」。

`parseLive` 在 `freeway-live.js` 內是複製自 `lab/freeway/data-core.js`，改其中一邊要同步另一邊。

資料來源：交通部高速公路局「交通資料庫」。
