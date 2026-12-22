/* 小鞭的問答大腦：先用本地關鍵字比對；比對不到時，pet.js 才改問 Cloudflare Workers AI。 */
(function (root) {
  'use strict';
  var KB = [
    { id: 'pet', keys: ['你是誰', '你叫什麼', '你是什麼', '小鞭', '寵物', '鞭子', '火柴人', '你自己'],
      text: '我是小鞭，住在 Austen 網站角落的火柴人。點我會甩鞭子，也可以問我關於 Austen 和這個網站的事。拖著鞭子尾巴甩甩看！' },
    { id: 'ai', keys: ['ai', '人工智慧', 'gpt', 'chatgpt', '機器人', '真的', '怎麼做的', '原理'],
      text: '常見問題我用 Austen 寫好的問答資料，靠關鍵字馬上回答；資料裡找不到的，我會再去問 AI（Cloudflare Workers AI），所以偶爾會慢一點，也可能答錯。' },
    { id: 'austen', keys: ['阮孟杰', '孟杰', '奧斯汀', 'austen', 'meng-jie', 'meng-chieh', '站長', '作者', '介紹', '他是誰', '主人', '本人', '關於'],
      text: 'Austen（阮孟杰）是大同大學資訊工程學系四年級學生（2022 年入學），專注智慧物聯網 AIoT，也在玩 Vibe Coding 和現代網頁開發。課餘喜歡健身和出國自助旅行。',
      links: [{ label: '看「關於我」', href: '#about' }] },
    { id: 'school', keys: ['學校', '大學', '大同', '科系', '資工', '幾年級', '年級', '學生'],
      text: 'Austen 讀大同大學資訊工程學系，現在四年級。' },
    { id: 'skills', need: ['他', 'austen', '孟杰', '站長', '技能', '專長', '擅長', '會什麼', '會寫', '會不會', '語言'], keys: ['技能', '會什麼', '專長', '程式', '語言', 'python', '拍森', 'c++', 'javascript', 'arduino', 'esp32', '會寫'],
      text: '程式：C / C++、Python、HTML5 / CSS3 / JavaScript，也常用 AI 輔助開發。物聯網：感測器整合、Arduino / ESP32 微控制器、基本網路通訊協定。',
      links: [{ label: '看技能區', href: '#skills' }] },
    { id: 'best', keys: ['最強', '最擅長', '最厲害', '最拿手', '強項', '最會'],
      text: '沒有特別說哪一個最強喔！他會的有：C / C++、Python、HTML5 / CSS3 / JavaScript，也常用 AI 輔助開發；物聯網方面會感測器整合和 Arduino / ESP32 微控制器。',
      links: [{ label: '看技能區', href: '#skills' }] },
    { id: 'projects', keys: ['專案', '專題', '作品', '研究', 'aiot', '物聯網', '經歷', '畢業', '聯邦', '聯邦式學習', '聯邦學習', '車速', 'vd', '差分隱私'],
      text: '畢業專題是「智慧交通可信任聯邦式學習」：用國道 VD 真實車速資料做車速預測，每個偵測器只在本地訓練，加上差分隱私和 IoT 安全機制。影片、海報和原始碼放在關於頁的 AIoT 專題展示區。另外還有這個「作品實驗室」個人網站、格鬥小遊戲，和 Firebase 即時連線的猜拳對決。',
      links: [{ label: '看專案區', href: '#projects' }] },
    { id: 'tools', keys: ['工具', '小工具', '功能'], weak: ['有什麼', '有哪些', '能做什麼', '網站有'],
      text: '網站有聚餐助手：找餐廳、協調大家的偏好、計算分帳，一頁搞定。另外還有配色工作室、截圖工作台、圖片壓縮、專注時鐘、倒數日、世界時鐘等小工具，以及兩款小遊戲。首頁作品牆可以看全部作品。',
      links: [{ label: '聚餐助手', href: 'table.html' }, { label: '作品牆', href: 'index.html' }] },
    { id: 'works', keys: ['幾個作品', '多少作品', '幾件作品', '作品有哪些', '有哪些作品', '所有作品', '全部作品', '作品牆', '作品集'],
      text: '首頁作品牆目前有 22 件：AIoT 畢業專題、穿搭試驗室、極限街頭對決、線上猜拳對決、台北天氣、火柴人小鞭（就是我）、聚餐助手、格鬥排行榜、學習歷程時間軸、飛越真實台灣・國道數位孿生、截圖工作台、配色工作室、極光琴、踏拍、極光琴 REDRED 節奏、專注時鐘、倒數日、呼吸練習、五十音練習、聲景混音台、圖片壓縮、世界時鐘。',
      links: [{ label: '看作品牆', href: 'index.html' }] },
    { id: 'stack', keys: ['用什麼做', '用什麼寫', '什麼技術', '技術棧', '框架', '架站', '怎麼架'],
      text: '這個網站是純 HTML、CSS、JavaScript 寫的靜態網站，放在 GitHub Pages。動畫和小遊戲用 Canvas，3D 地圖用 three.js，猜拳和排行榜用 Firebase 即時資料庫，我的 AI 回答走 Cloudflare Workers AI。Austen 開發時也大量用 AI 協作（Vibe Coding）。' },
    { id: 'meal', keys: ['午餐', '吃什麼', '餐廳', '肚子餓', '晚餐', '吃飯', '好吃', '美食', '餓', '分帳', 'aa', '聚餐', '付錢', '服務費'],
      text: '聚餐助手會用定位找附近的餐廳、把每個人的預算與不吃的料理放上桌協調，還能計算每個人怎麼分帳。選餐廳或算帳都能在那一頁完成。',
      links: [{ label: '開啟聚餐助手', href: 'table.html#nearby' }] },
    { id: 'weather', keys: ['天氣', '下雨', '氣溫', '溫度', '台北'],
      text: '關於頁的台北地圖卡片有今日天氣，點進去可以看 7 天預報。',
      links: [{ label: '看天氣', href: 'weather.html' }] },
    { id: 'games', keys: ['遊戲', '小遊戲', '玩', '格鬥', '猜拳', '對戰', '無聊'],
      text: '有兩款小遊戲：極限街頭對決（格鬥，有排行榜），和猜拳對決（兩支手機輸入同一個 4 位數房號就能即時連線）。',
      links: [{ label: '格鬥遊戲', href: 'game.html' }, { label: '猜拳對決', href: 'rps.html' }] },
    { id: 'contact', keys: ['聯絡', '聯繫', 'email', 'mail', '信箱', '合作', '找他', '寫信', 'github', '原始碼'],
      text: '想交流專題或合作，可以寄信給 Austen，網站最下方也有聯絡方式。他的 GitHub 是 austenjuan2222，這個網站的原始碼也放在上面。',
      links: [{ label: '寄信', href: 'mailto:austenjuan2@gmail.com' }, { label: '到聯絡區', href: '#contact' }] },
    { id: 'hobby', keys: ['興趣', '嗜好', '健身', '運動', '旅遊', '旅行', '重訓', '平常'],
      text: 'Austen 課餘熱衷重量訓練和健康管理，也喜歡自助旅行、體驗不同文化。' },
    { id: 'news', keys: ['新聞', '消息', '法說會', '快訊'],
      text: '關於頁的「最新消息：法說會」每天早上 8 點自動更新，來源是 Google 快訊。',
      links: [{ label: '看最新消息', href: '#news' }] },
    { id: 'palette', keys: ['配色工作室', '配色', '色票', '調色', 'palette'],
      text: '配色工作室：按空白鍵產生和諧配色，鎖住喜歡的顏色再換，即時套成網頁預覽、檢查文字對比，還能匯出 CSS 或 Tailwind。',
      links: [{ label: '開啟配色工作室', href: 'palette.html' }] },
    { id: 'aurora', keys: ['極光琴', '極光', 'aurora', '彈琴', '彈奏'],
      text: '極光琴是觸控就能演奏的音樂畫布：每條光弦是一個五聲音階的音，用手指或滑鼠劃過就會發聲，光會沿著流場漂成極光；還能錄循環、換情緒、存成桌布。',
      links: [{ label: '開啟極光琴', href: 'aurora.html' }] },
    { id: 'pulse-tiles', keys: ['踏拍', '踩格子', 'pulse tiles', '節奏遊戲', '音遊'],
      text: '踏拍是四軌踩格子的節奏遊戲：匯入自己的音檔，網頁會在本機分析節拍自動產生譜面；短格點一下、長格要按住，也內附兩首授權曲可以直接玩。',
      links: [{ label: '開啟踏拍', href: 'pulse-tiles.html' }] },
    { id: 'redred', keys: ['redred', '節奏模式'],
      text: '極光琴 REDRED 是極光琴的節奏模式：跟著 REDRED 的拍子彈光弦，可以先看自動示範；要跟原唱玩，請匯入你有權使用的音檔，本站不附商業錄音。',
      links: [{ label: '開啟 REDRED 節奏', href: 'aurora.html?mode=redred' }] },
    { id: 'freeway', keys: ['國道數位孿生', '數位孿生', '飛越台灣', '飛越真實台灣', '國道', '路況', '塞車', '3d地圖'],
      text: '飛越真實台灣・國道數位孿生：在同一張 3D 地圖上自由飛行、查看即時國道路況，還能放大探索立體地形和建物。',
      links: [{ label: '開啟國道數位孿生', href: 'freeway.html' }] },
    { id: 'shot', keys: ['截圖工作台', '截圖', '螢幕截圖'],
      text: '截圖工作台：貼上截圖就能加背景、外框、箭頭和馬賽克，還能把桌機加手機畫面放進同一張圖；全部在瀏覽器處理，不會上傳。',
      links: [{ label: '開啟截圖工作台', href: 'shot.html' }] },
    { id: 'fitting', keys: ['穿搭試驗室', '穿搭', '試衣', '換裝', '衣服'],
      text: '穿搭試驗室用真人照片呈現五套造型，點弧形卡片就會掃描換裝，也能收藏喜歡的穿搭。',
      links: [{ label: '開啟穿搭試驗室', href: 'fitting.html' }] },
    { id: 'focus', keys: ['專注時鐘', '番茄鐘', '專注', '讀書'],
      text: '專注時鐘把番茄鐘做成一杯慢慢漲潮的水：專注和休息自動輪替，專注時可以開雨聲或海浪白噪音，還會記下今天和這週的專注時間。',
      links: [{ label: '開啟專注時鐘', href: 'focus.html' }] },
    { id: 'countdown', keys: ['倒數日', '倒數', '紀念日'],
      text: '倒數日把期待的日子做成會跳動的倒數卡，天、時、分、秒即時翻動，生日和紀念日可以每年重複，也能分享連結或存成桌布。',
      links: [{ label: '開啟倒數日', href: 'countdown.html' }] },
    { id: 'breath', keys: ['呼吸練習', '呼吸', '放鬆', '冥想'],
      text: '呼吸練習：跟著一朵會開合的光花呼吸，有平穩呼吸、方塊呼吸、4-7-8 三種節奏，可選 1 到 5 分鐘。',
      links: [{ label: '開啟呼吸練習', href: 'breath.html' }] },
    { id: 'kana', keys: ['五十音', '假名', '平假名', '片假名', '日文'],
      text: '五十音練習是平假名、片假名四選一快問快答，越不熟的字越常出現，答錯馬上看到正確讀音。',
      links: [{ label: '開啟五十音練習', href: 'kana.html' }] },
    { id: 'sound', keys: ['聲景混音台', '聲景', '混音', '白噪音', '雨聲', '海浪'],
      text: '聲景混音台可以把雨、遠雷、海浪、風、營火、溪流、鳥鳴、咖啡廳八種聲音混在一起，各自調音量，也能定時淡出。',
      links: [{ label: '開啟聲景混音台', href: 'sound.html' }] },
    { id: 'squeeze', keys: ['圖片壓縮', '壓縮', 'webp', '照片太大'],
      text: '圖片壓縮：把照片拖進來就能轉 WebP、調畫質、縮尺寸，還能左右拖曳比較前後差別。照片全程在你的瀏覽器處理，不會上傳。',
      links: [{ label: '開啟圖片壓縮', href: 'squeeze.html' }] },
    { id: 'clock', keys: ['世界時鐘', '時鐘', '時區', '時差', '跨國'],
      text: '世界時鐘的天空會跟著當地時間變色，拖動時間軸就能找到跨國開會的時段。',
      links: [{ label: '開啟世界時鐘', href: 'clock.html' }] },
    { id: 'leaderboard', keys: ['排行榜', '排名', '前十名', '高分'],
      text: '格鬥遊戲「極限街頭對決」有即時排行榜，顯示前 10 名。打完一場就能把分數送上去。',
      links: [{ label: '看排行榜', href: 'leaderboard.html' }, { label: '去打一場', href: 'game.html' }] },
    { id: 'journey', keys: ['學習歷程', '時間軸', '歷程', '課堂作品', '上課'],
      text: '學習歷程時間軸整理了「直覺式網頁設計」課第 02 到 12 週的課堂作品，還有發表模式可以一張一張講。',
      links: [{ label: '看學習歷程', href: 'journey.html' }] },
    { id: 'privacy', weight: 10, keys: ['密碼', '住哪', '住在哪', '地址', '住址', '電話', '手機號碼', '身分證', '女朋友', '男朋友', '感情', '幾歲', '年齡'],
      text: '這是 Austen 的私人資訊，我不能透露，也不會亂猜。想找他的話可以寄信，或到網站最下方的聯絡區。',
      links: [{ label: '到聯絡區', href: '#contact' }] },
    { id: 'homework', weight: 10, need: ['幫我', '幫忙', '給我', '代寫', '替我'], keys: ['作業', '代寫', '寫程式', '寫一個', '考試答案', '報告'],
      text: '作業要自己寫才學得到東西 😉 我不代寫作業或程式。卡在哪個觀念，可以翻課本或問老師；想看 Austen 做過的東西，可以逛逛作品牆。',
      links: [{ label: '看作品牆', href: 'index.html' }] },
    { id: 'hello', keys: ['你好', '哈囉', '嗨', 'hi', 'hello', '安安', '早安', '晚安'],
      text: '嗨！我是小鞭 👋 想認識 Austen，還是想知道網站有哪些工具？' },
    { id: 'thanks', keys: ['謝謝', '感謝', '讚', '厲害', 'thx', 'thanks'],
      text: '不客氣！要我再甩一次鞭子嗎？啪！' }
  ];
  var FALLBACK = { id: 'fallback',
    text: '這題我還不會 😅 我比較懂這些：Austen 是誰、他會什麼、做過哪些專案、網站有哪些工具和遊戲、怎麼聯絡他。' };

  function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); }

  var ASCII = /^[a-z0-9+\-]+$/;
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // 英文關鍵字要整個單字才算（this 不算 hi、said 不算 ai）；中文照舊用包含比對
  function hit(t, raw, key) {
    if (!ASCII.test(key)) return t.indexOf(key) !== -1;
    return new RegExp('(^|[^a-z0-9])' + escapeRe(key) + '($|[^a-z0-9])').test(raw);
  }

  function answer(q) {
    var t = norm(q), raw = String(q || '').toLowerCase();
    if (!t) return FALLBACK;
    var best = null, bestScore = 0;
    for (var i = 0; i < KB.length; i++) {
      var e = KB[i], score = 0;
      // need：句子裡要有這些指向詞之一才算（例如「python」要問的是 Austen 會不會，而不是 Python 教學）
      if (e.need && !e.need.some(function (n) { return hit(t, raw, norm(n)); })) continue;
      for (var k = 0; k < KB[i].keys.length; k++) {
        var key = norm(KB[i].keys[k]);
        if (hit(t, raw, key)) score += key.length;
      }
      // 「有什麼、有哪些」這類泛用詞只算 0.5 分，問句裡有具體主題（例如遊戲）時讓主題勝出
      var weak = KB[i].weak || [];
      for (var w = 0; w < weak.length; w++) if (hit(t, raw, norm(weak[w]))) score += 0.5;
      score *= e.weight || 1;
      if (score > bestScore) { bestScore = score; best = KB[i]; }
    }
    return best || FALLBACK;
  }

  var api = { answer: answer, entries: KB, fallback: FALLBACK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PetBrain = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
