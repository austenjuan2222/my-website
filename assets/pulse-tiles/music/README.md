# 踏拍曲庫音檔與授權

本目錄音檔僅供本專案本機／網站遊戲同步使用與散布；**不要單獨轉售，不要重新上傳到音樂串流平台，不要登記 Content ID**。未部署、未對外發布。

## 授權來源

- 授權：Creative Commons Attribution 4.0 International（CC BY 4.0）
- 條款：https://www.scottbuckley.com.au/library/using-this-music/
- 官方說明：需署名，可改作、可商用；必須與其他媒體同步使用。一般 remix 在正確署名下可做，但不得提交到 YouTube Content ID、Facebook 或 DistroKid／Amuse 等音訊指紋服務；orchestral remixes 例外不包含在此函式庫授權內。

## Horizons

- 作者：Scott Buckley
- 官方曲目頁：https://www.scottbuckley.com.au/library/horizons/
- 檔案：`horizons.mp3`，來源直鏈 https://www.scottbuckley.com.au/library/wp-content/uploads/2020/02/sb_horizons.mp3
- 建議署名：`'Horizons' by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au`
- 變更：原 MP3 原樣保存；遊戲只在本機做 mono 分析副本，播放使用原檔 blob；未剪輯、未去人聲。

## Journeys

- 作者：Scott Buckley
- 官方曲目頁：https://www.scottbuckley.com.au/library/journeys/
- 檔案：`journeys.mp3`，來源直鏈 https://www.scottbuckley.com.au/library/wp-content/uploads/2016/09/sb_journeys.mp3
- 建議署名：`'Journeys' by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au`
- 官方描述含 backing vocals；本輪未實聽，只以原檔位元組與雙聲道解碼資料確認播放來源未經去人聲處理。
- 變更：原 MP3 原樣保存；遊戲只在本機做 mono 分析副本，播放使用原檔 blob；未剪輯、未去人聲。

## 派生測試檔

- `journeys-derived-from-mp3.m4a`：由上面 `journeys.mp3` 以既有 ffmpeg 9.0.2 整段 AAC 192 kb/s 轉碼，供 M4A 匯入驗收；未加入曲庫按鈕，未發布。
- 未做聲部分離；這份 M4A 也不代表人聲已實聽。

完整的下載時間、大小、SHA256 與指令見 `docs/pulse-tiles-music-sources.json`。

## しわあわせ（預設曲）

- 檔案：`shiwaawase.m4a`（AAC 62 kb/s 單聲道，4:29），Austen 2026-12-22 提供，並確認放上公開網站當踏拍預設曲。
- 頁面打開即自動載入並在本機分析節拍（約 79 BPM，譜面以半拍 158 BPM 落格）。
