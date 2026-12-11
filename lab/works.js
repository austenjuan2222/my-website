// 首頁作品實驗室的 8 件作品（順序即卡片順序；前三件：AIoT、fitting、fighter）
export const works = [
  { id: 'aiot', code: 'AIOT LAB', title: '國道車速預報 · AIoT 畢業專題', desc: '用國道 VD 真實車速資料做車速預測：每個偵測器只在本地訓練（聯邦學習），加上差分隱私與 IoT 安全機制，原始資料不出端。', href: 'about.html#aiot', img: 'lab/img/series-aiot.svg' },
  { id: 'fitting', code: 'FITTING LAB', title: '穿搭試驗室', desc: '在玻璃卡片試衣間切換五套示範穿搭，收藏喜歡的造型。', href: 'fitting.html', img: 'lab/img/series-fitting.svg' },
  { id: 'fighter', code: 'CYBR FGHT', title: '極限街頭對決', desc: '瀏覽器格鬥小遊戲：鍵盤或觸控出招，打完上排行榜。', href: 'game.html', img: 'lab/img/game.jpg' },
  { id: 'rps', code: 'RPS LIVE', title: '線上猜拳對決', desc: '兩支手機輸入同一個 4 位數房號就能即時猜拳，用 Firebase Realtime Database 同步出拳。', href: 'rps.html', img: 'lab/img/rps.jpg' },
  { id: 'weather', code: 'WTHR TPE', title: '台北天氣預報', desc: '台北即時天氣與未來 7 天預報，資料來自 Open-Meteo，也能改用你的位置。', href: 'weather.html', img: 'lab/img/weather.jpg' },
  { id: 'pet', code: 'STCK PET', title: '火柴人小鞭', desc: '會跟著滑鼠走、點空白處就甩鞭的網站寵物，也能問它關於這個網站的問題。它住在關於頁。', href: 'about.html', img: 'lab/img/pet.jpg' },
  { id: 'designs', code: 'DSGN VRSN', title: '五種設計版本', desc: '同一份個人網站做成 Glassmorphism、Minimalism、Bento Grid、Dark Mode、Flat Swiss 五種風格。', href: '白色/白/index.html', img: 'lab/img/designs.jpg' },
  { id: 'table', code: 'COMMON TABLE', title: '聚餐助手', desc: '找餐廳、協調偏好、計算分帳。把每個人的預算、腳程與不吃的料理放上桌，找出共同店家，再把估算帶進分帳。', href: 'table.html', img: 'lab/img/table.svg' },
];
