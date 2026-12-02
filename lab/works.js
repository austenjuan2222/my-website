// 首頁作品實驗室的 10 件作品（順序即卡片順序）
export const works = [
  { code: 'CYBR FGHT', title: '極限街頭對決', desc: '瀏覽器格鬥小遊戲：鍵盤或觸控出招，打完上排行榜。', href: 'game.html', img: 'lab/img/game.jpg' },
  { code: 'RPS LIVE', title: '線上猜拳對決', desc: '兩支手機輸入同一個 4 位數房號就能即時猜拳，用 Firebase Realtime Database 同步出拳。', href: 'rps.html', img: 'lab/img/rps.jpg' },
  { code: 'LNCH PICK', title: '午餐吃什麼', desc: '用定位找附近 300 公尺到 1 公里的餐廳，隨機抽一家，附步行時間和 Google 地圖導航。', href: 'lunch.html', img: 'lab/img/lunch.jpg' },
  { code: 'SPLT BILL', title: '聚餐分帳計算機', desc: '輸入金額和人數，自動加服務費、進位到整數；各點各的也能算，一鍵複製結果。', href: 'split.html', img: 'lab/img/split.jpg' },
  { code: 'SLP CYCL', title: '睡眠週期計算機', desc: '依 90 分鐘睡眠週期算出幾點睡、幾點起床最不累，還能一鍵加到行事曆。', href: 'sleep.html', img: 'lab/img/sleep.jpg' },
  { code: 'NOIS METR', title: '噪音計', desc: '用手機麥克風即時測環境音量，顯示約略分貝與圖書館、教室、捷運等級。不錄音、不上傳。', href: 'noise.html', img: 'lab/img/noise.jpg' },
  { code: 'WTHR TPE', title: '台北天氣預報', desc: '台北即時天氣與未來 7 天預報，資料來自 Open-Meteo，也能改用你的位置。', href: 'weather.html', img: 'lab/img/weather.jpg' },
  { code: 'STCK PET', title: '火柴人小鞭', desc: '會跟著滑鼠走、點空白處就甩鞭的網站寵物，也能問它關於這個網站的問題。它住在關於頁。', href: 'about.html', img: 'lab/img/pet.jpg' },
  { code: 'AIOT LAB', title: 'AIoT 畢業專題', desc: '用國道 VD 真實車速資料做車速預測：每個偵測器只在本地訓練（聯邦學習），加上差分隱私與 IoT 安全機制，原始資料不出端。', href: 'about.html#aiot', img: 'lab/img/aiot.jpg',
    video: '7xxKGjoz7F4', extra: [{ label: '專題 MV', href: 'https://youtu.be/L5Tskh7jFxw' }, { label: '即時車速預報網站', href: 'https://univproject-forecast.vercel.app/' }] },
  { code: 'DSGN VRSN', title: '五種設計版本', desc: '同一份個人網站做成 Glassmorphism、Minimalism、Bento Grid、Dark Mode、Flat Swiss 五種風格。', href: '白色/白/index.html', img: 'lab/img/designs.jpg' },
];
