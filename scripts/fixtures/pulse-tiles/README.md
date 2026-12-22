# 踏拍：自製測試素材

這些 WAV 由 `scripts/make-pulse-tiles-fixtures.py` 以 Python 標準庫合成，由本專案自行產出、保存與使用。

| 檔案 | 內容 | 用途 |
| --- | --- | --- |
| `selfmade-120bpm-18s.wav` | 自製合成鼓點＋持續音，120 BPM，18 秒 | 短檔、鍵盤／觸控短長按與計分 |
| `selfmade-80bpm-272s.wav` | 自製合成鼓點＋持續音，80 BPM，272 秒 | 超過 269 秒的匯入與全曲譜面 |
| `selfmade-silent-5s.wav` | 自製靜音，5 秒 | 靜音狀態 |
| `selfmade-too-short-1s.wav` | 自製短音，1 秒 | 極短檔狀態 |
| `invalid-audio.bin` | 純文字 | 解碼失敗狀態 |

使用權與限制：全部由本專案自行合成，沒有商業歌曲、真人演唱、歌詞或第三方錄音；不代表任何歌曲已授權。僅供本專案本機驗收，可隨專案保存；請勿冒稱授權歌曲或對外散布為音樂作品。

補充歌曲：本次沒有收錄任何歌曲。只有能查核來源與授權條款的素材才會加入；未核實來源或條款者不下載、不散布。

重新產生：`python scripts/make-pulse-tiles-fixtures.py`
