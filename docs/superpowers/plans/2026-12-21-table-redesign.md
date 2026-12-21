# 聚餐助手視覺重做 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 把 table.html 重做成三步驟雙欄的精緻介面，功能不變。
**Architecture:** 重寫 table.html 結構＋新 lab/table.css；所有既有 id 保留，三支 JS 只做必要的樣式 hook 修改。
**Tech Stack:** 純 HTML/CSS/ES modules；Playwright 驗證。
**Spec:** docs/superpowers/specs/2026-12-21-table-redesign-design.md

## Global Constraints
- 既有 id 全保留：locate、radius、kind、lunch-status、lunch-result、pick-name、pick-tags、draw、nav、skip、use-for-group、nearby-panel、count、list、custom、custom-list、use-custom、members-form、members、add-member、status、table-orbit、match-count、candidate-form、candidate-*、pick、results、chosen、share-plan、split、reset-table、share-output、even-form、items-form、total、people、people-list、add-person、dish-list、add-dish、service、roundup、payer、result-body、copy、share、copy-status、bill。
- 手機 390px 無橫向捲動；按鈕 ≥ 40px。
- sw.js CACHE 版本號要更新（衝突時取最新再加）。

## Review Focus
- 分享連結 #plan= 載入後畫面正常。
- 「帶入人數與估算」跳到分帳並填入數字。
- 「各點各的」模式加人、加共用菜、勾選誰分，收據即時更新。
- 夜晚模式（data-scene=night）文字對比足夠。
- 定位失敗時狀態文字可見。

### Task 1: 新結構與樣式
- [ ] 重寫 table.html（保留 id），新增 lab/table.css
- [ ] dining-bill.js 的 `.seg button` 選擇器限縮到分帳區（避免綁到找店的 seg）— 確認現況
- [ ] site-upgrade.js 移除 table 的舊主題與摘要圖
- [ ] Playwright：Review Focus 五項＋桌機/手機截圖
- [ ] 跑 node scripts/split.test.mjs、experiments.test.mjs、lab-core.test.mjs
- [ ] sw.js 版本號＋commit
