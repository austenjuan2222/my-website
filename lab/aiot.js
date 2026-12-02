// AIoT 畢業專題的展示素材。拿到網址就填進來，空字串＝還沒有（頁面會顯示「即將上線」）。
export const aiot = {
  video: '',      // 影片：YouTube（watch?v= / youtu.be / shorts）會直接嵌入；其他網址（如 Google Drive）顯示外連按鈕
  poster: '',     // 海報圖片路徑，例如 'lab/img/aiot-poster.jpg'
  posterPdf: '',  // 海報 PDF 路徑或網址（有填的話點海報會開 PDF）
  demo: '',       // 展示網站網址
  repo: 'https://github.com/austenjuan2222/UnivProject', // GitHub 網址
  // 研究成果圖（來自 UnivProject repo 的 docs/figures）
  figures: [
    { src: 'lab/img/aiot-fig-horizon.jpg', caption: '256 個 VD、28 天：各種隱私設定在 5／15／30 分鐘預測都比「沿用上一筆車速」準 7～14%。' },
    { src: 'lab/img/aiot-fig-dp.jpg', caption: '8～256 個 VD：加差分隱私（σ=1.1）與不加的誤差差距，低於 0 代表加了隱私反而更準。' },
  ],
};
