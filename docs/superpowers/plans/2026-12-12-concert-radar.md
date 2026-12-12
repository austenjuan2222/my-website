# 演唱會雷達 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** ibon 新演出＋K/J-pop 分類＋Telegram 通知＋網站頁面。
**Architecture:** 純邏輯 `lab/concert-core.js`（無網路、可測）；`scripts/update-concerts.mjs` 由 Actions 執行抓資料寫 `concerts.json`；`concerts.html` 讀 JSON 呈現。
**Tech Stack:** Node 20 內建 fetch、node:test、原生 HTML/JS。
**Spec:** docs/superpowers/specs/2026-12-12-concert-radar-design.md

## Global Constraints
- 每次執行 ibon 詳情請求 ≤40、間隔 ≥1000ms；只抓 `concerts.json` 沒有的 ID。
- 不讀 tixcraft.com、kktix.com；新聞只進 Telegram。
- 「新」＝ firstSeen 在 7 天內。

## Review Focus
- ibon 回傳非 JSON / StatusCode≠0 → 跳過該 ID，不中斷。
- 藝人名比對大小寫、全形空白不一致 → 仍要命中（normalize）。
- 短名誤判（如 "IVE" 命中 "LIVE"）→ 拉丁字母名要整字比對。
- 活動從 sitemap 消失 → 標 `ended:true` 保留，不刪。
- 沒設 Telegram secrets → 正常結束不報錯。

### Task 1: concert-core 純邏輯
**Files:** Create `lab/concert-core.js`, `data/concert-artists.json`; Test `scripts/concert.test.mjs`
**Produces:** `parseSitemapIds(xml)->number[]`、`classify(text, artists)->{genre:'kpop'|'jpop'|null, artist:string|null}`、`toEvent(item, artists, nowIso)->Event|null`、`mergeEvents(prev, fresh, liveIds, nowIso)->Event[]`、`isNew(event, nowIso, days=7)->boolean`、`parseNewsRss(xml)->{title,link,date}[]`、`formatTelegram(events, news)->string|null`
- [ ] 測試：IVE 不命中 "LIVE"、TWICE 命中 "twice"、YOASOBI → jpop、全形空白 normalize、StatusCode≠0 → null、消失 → ended、isNew 7 天邊界、無內容 → formatTelegram null
- [ ] 實作、`node --test scripts/concert.test.mjs` 全過、commit

### Task 2: 更新腳本＋workflow
**Files:** Create `scripts/update-concerts.mjs`, `.github/workflows/update-concerts.yml`
- [ ] 腳本：讀現有 concerts.json → sitemap → 新 ID 詳情（限額、間隔）→ merge → 寫檔 → 新 K/J-pop 活動與新聞（以已通知 link 去重，存 `notified` 於 JSON 不公開？→ 新聞去重存 `data/concert-news-seen.json`，只存 link 雜湊）→ Telegram
- [ ] workflow：cron `15 */6 * * *`、workflow_dispatch、secrets `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`，有變更才 commit
- [ ] 本機實跑一次產生 concerts.json、commit

### Task 3: concerts.html
**Files:** Create `concerts.html`, `lab/concerts.js`; Modify `sitemap.xml`、`lab/works.js`?（不動首頁作品牆，只加 sitemap）
- [ ] 篩選、搜尋、新標記、追蹤（localStorage key `concert-watch`）、官方頁／monitixx 連結、合規說明
- [ ] Playwright 截圖桌機/手機、commit
