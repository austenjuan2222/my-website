// 首頁作品實驗室的 15 件作品（順序即卡片順序；前三件：AIoT、campus、fitting）
export const works = [
  { id: 'aiot', code: 'AIOT LAB', title: '國道車速預報 · AIoT 畢業專題', desc: '用國道 VD 真實車速資料做車速預測：每個偵測器只在本地訓練（聯邦學習），加上差分隱私與 IoT 安全機制，原始資料不出端。', href: 'about.html#aiot', img: 'lab/img/series-aiot.svg' },
  { id: 'campus', code: 'CAMPUS TIME', title: '課表空堂助手', desc: '建立每週課表，看下一堂課倒數與當下課堂，把真正的空堂帶進出發計畫；課表只留在你的瀏覽器，可匯出行事曆。', href: 'campus.html', img: 'lab/img/series-campus.svg' },
  { id: 'fitting', code: 'FITTING LAB', title: '穿搭試驗室', desc: '逛 WEAR 商品與穿搭預覽，收藏一套靈感，或上傳自己的衣服建立搭配板；五套預製示範換裝，非任意 AI 試穿。', href: 'fitting.html', img: 'lab/img/series-fitting.svg' },
  { id: 'fighter', code: 'CYBR FGHT', title: '極限街頭對決', desc: '瀏覽器格鬥小遊戲：鍵盤或觸控出招，打完上排行榜。', href: 'game.html', img: 'lab/img/game.jpg' },
  { id: 'rps', code: 'RPS LIVE', title: '線上猜拳對決', desc: '兩支手機輸入同一個 4 位數房號就能即時猜拳，用 Firebase Realtime Database 同步出拳。', href: 'rps.html', img: 'lab/img/rps.jpg' },
  { id: 'lunch', code: 'LNCH PICK', title: '午餐吃什麼', desc: '用定位找附近 300 公尺到 1 公里的餐廳，隨機抽一家，附步行時間和 Google 地圖導航。', href: 'lunch.html', img: 'lab/img/lunch.jpg' },
  { id: 'split', code: 'SPLT BILL', title: '聚餐分帳計算機', desc: '輸入金額和人數，自動加服務費、進位到整數；各點各的也能算，一鍵複製結果。', href: 'split.html', img: 'lab/img/split.jpg' },
  { id: 'sleep', code: 'SLP CYCL', title: '睡眠週期計算機', desc: '依 90 分鐘睡眠週期算出幾點睡、幾點起床最不累，還能一鍵加到行事曆。', href: 'sleep.html', img: 'lab/img/sleep.jpg' },
  { id: 'noise', code: 'NOIS METR', title: '噪音計', desc: '用手機麥克風即時測環境音量，顯示約略分貝與圖書館、教室、捷運等級。不錄音、不上傳。', href: 'noise.html', img: 'lab/img/noise.jpg' },
  { id: 'weather', code: 'WTHR TPE', title: '台北天氣預報', desc: '台北即時天氣與未來 7 天預報，資料來自 Open-Meteo，也能改用你的位置。', href: 'weather.html', img: 'lab/img/weather.jpg' },
  { id: 'pet', code: 'STCK PET', title: '火柴人小鞭', desc: '會跟著滑鼠走、點空白處就甩鞭的網站寵物，也能問它關於這個網站的問題。它住在關於頁。', href: 'about.html', img: 'lab/img/pet.jpg' },
  { id: 'designs', code: 'DSGN VRSN', title: '五種設計版本', desc: '同一份個人網站做成 Glassmorphism、Minimalism、Bento Grid、Dark Mode、Flat Swiss 五種風格。', href: '白色/白/index.html', img: 'lab/img/designs.jpg' },
  { id: 'escape', code: 'BREAK ORBIT', title: '空堂逃生艙', desc: '把往返、停留、預算與雨天緩衝放上雷達，看看空堂時間夠去哪裡。可定位找餐飲，或加入自己的地點。', href: 'escape.html', img: 'lab/img/escape.svg' },
  { id: 'table', code: 'COMMON TABLE', title: '聚餐協商桌', desc: '把每個人的預算、腳程與不吃的料理放上桌，找出共同選項、分享討論快照，再帶進分帳。', href: 'table.html', img: 'lab/img/table.svg' },
  { id: 'privacy', code: 'PRIVACY LAB', title: 'AIoT 隱私實驗台', desc: '調整節點數、雜訊與中斷機率，觀看聯邦平均的合成車速曲線。可分享設定及下載實驗數值。教學模擬，非真實交通預報。', href: 'privacy-lab.html', img: 'lab/img/privacy.svg' },
];
