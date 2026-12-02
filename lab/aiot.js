// AIoT 畢業專題的展示素材。拿到網址就填進來，空的欄位頁面會顯示「即將上線」。
export const aiot = {
  // 影片：YouTube（watch?v= / youtu.be / shorts）會直接嵌入；其他網址（如 Google Drive）顯示外連按鈕。可放多支，全部並排，第一支捲到畫面時自動靜音播放
  videos: [
    { url: 'https://youtu.be/7xxKGjoz7F4', title: '介紹影片', note: '約 4 分鐘講解' },
    { url: 'https://youtu.be/L5Tskh7jFxw', title: '專題 MV', note: '約 2 分鐘' },
  ],
  poster: 'lab/img/aiot-poster.jpg',  // 海報預覽圖
  posterPdf: 'lab/aiot-poster.pdf',   // 點海報會開這份 PDF（A1 原檔）
  demo: 'https://univproject-forecast.vercel.app/', // 展示網站：國道 1 號北向即時車速預報（設了 frame-ancestors 'none'，不能嵌入，只能連過去）
  demoImg: 'lab/img/aiot-demo.jpg',  // 展示網站畫面（從海報截出）
  repo: 'https://github.com/austenjuan2222/UnivProject',
  // 研究成果圖（來自 UnivProject repo 的 docs/figures）
  figures: [
    { src: 'lab/img/aiot-fig-horizon.jpg', caption: '256 個 VD、28 天：各種隱私設定在 5／15／30 分鐘預測都比「沿用上一筆車速」準 7～14%。' },
    { src: 'lab/img/aiot-fig-dp.jpg', caption: '8～256 個 VD：加差分隱私（σ=1.1）與不加的誤差差距，低於 0 代表加了隱私反而更準。' },
  ],
};
