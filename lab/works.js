// 首頁作品實驗室的 10 件作品（順序即卡片順序；前三件：AIoT、fitting、fighter）
export const works = [
  { id: 'aiot', code: 'AIOT LAB', title: '國道車速預報 · AIoT 畢業專題', desc: '用國道 VD 真實車速資料做車速預測：每個偵測器只在本地訓練（聯邦學習），加上差分隱私與 IoT 安全機制，原始資料不出端。', href: 'about.html#aiot', img: 'lab/img/poster-aiot.jpg' },
  { id: 'fitting', code: 'FITTING LAB', title: '穿搭試驗室', desc: '真人照片分層試衣間：內搭、外套、褲子、帽子與包包各自換，收藏喜歡的造型。', href: 'fitting.html', img: 'lab/img/poster-fitting.jpg' },
  { id: 'fighter', code: 'CYBR FGHT', title: '極限街頭對決', desc: '瀏覽器格鬥小遊戲：鍵盤或觸控出招，打完上排行榜。', href: 'game.html', img: 'lab/img/game.jpg' },
  { id: 'rps', code: 'RPS LIVE', title: '線上猜拳對決', desc: '兩支手機輸入同一個 4 位數房號就能即時猜拳，用 Firebase Realtime Database 同步出拳。', href: 'rps.html', img: 'lab/img/rps.jpg' },
  { id: 'weather', code: 'WTHR TPE', title: '台北天氣預報', desc: '台北即時天氣與未來 7 天預報，資料來自 Open-Meteo，也能改用你的位置。', href: 'weather.html', img: 'lab/img/weather.jpg' },
  { id: 'pet', code: 'STCK PET', title: '火柴人小鞭', desc: '會跟著滑鼠走、點空白處就甩鞭的網站寵物，也能問它關於這個網站的問題。它住在關於頁。', href: 'about.html', img: 'lab/img/pet.jpg' },
  { id: 'table', code: 'COMMON TABLE', title: '聚餐助手', desc: '找餐廳、協調偏好、計算分帳。把每個人的預算、腳程與不吃的料理放上桌，找出共同店家，再把估算帶進分帳。', href: 'table.html', img: 'lab/img/poster-table.jpg' },
  { id: 'leaderboard', code: 'RANK BOARD', title: '格鬥遊戲排行榜', desc: '極限街頭對決的前 10 名即時排行榜，唯讀顯示，連不上時會提示重試。', href: 'leaderboard.html', img: 'lab/img/poster-leaderboard.jpg' },
  { id: 'journey', code: 'LEARN LOG', title: '學習歷程時間軸', desc: '第 02 到 12 週的課堂作品時間軸，附發表模式，一張一張講。', href: 'journey.html', img: 'lab/img/poster-journey.jpg' },
  { id: 'freeway', code: 'FRWY TWIN', title: '國道即時數位孿生', desc: '全台國道上萬台車依高公局每分鐘真實車速在 GPU 上即時模擬，疊上即時天空、雨霧霾與晚霞指數。', href: 'freeway.html', img: 'lab/img/poster-freeway.jpg' },
];
