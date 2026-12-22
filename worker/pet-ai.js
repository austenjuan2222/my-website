/* 小鞭的 AI 代理：Cloudflare Workers AI（免費額度，不需要任何模型金鑰）。
 * 部署方式見 worker/README.md。部署後在 index.html 的 pet.js 前加：
 *   <script>window.PET_AI_ENDPOINT='https://pet-ai.<你的帳號>.workers.dev'</script>
 * 額度用完或出錯時回 5xx，前端會自動改用本地預設問答。
 */
const ALLOWED_ORIGINS = ['https://austenjuan2222.github.io', 'http://localhost:8765'];
// Cloudflare 會汰換模型，所以依序嘗試，前一個停用或失敗就換下一個
const MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/google/gemma-4-26b-a4b-it', '@cf/openai/gpt-oss-20b', '@cf/meta/llama-3.1-8b-instruct-fp8'];
const SYSTEM = `你是「小鞭」，阮孟杰（Austen）個人網站角落的火柴人助理。
一律使用台灣繁體中文（不要用簡體字），2 到 4 句話，語氣輕鬆友善，純文字回答，不要用 Markdown 或程式碼區塊。
已知資料：Austen 是大同大學資訊工程學系四年級學生（2022 年入學），專注智慧物聯網 AIoT 與 Vibe Coding；會 C/C++、Python、HTML/CSS/JavaScript、Arduino/ESP32 與感測器整合。興趣是重量訓練和自助旅行。GitHub：austenjuan2222。
畢業專題「智慧交通可信任聯邦式學習」：用國道 VD（車輛偵測器）真實車速資料做車速預測，每個偵測器只在本地訓練（聯邦學習），加上差分隱私與 IoT 安全機制，原始資料不出端。
網站是純 HTML/CSS/JavaScript 靜態網站，放在 GitHub Pages；Canvas 動畫、three.js 3D、Firebase 即時資料庫、Cloudflare Workers AI。
首頁作品牆共 20 件：AIoT 畢業專題、穿搭試驗室（真人照片五套造型換裝）、極限街頭對決（格鬥遊戲）、線上猜拳對決（4 位數房號即時連線）、台北天氣（7 天預報）、火柴人小鞭（你自己）、聚餐助手（找餐廳、協調偏好、分帳）、格鬥排行榜（前 10 名）、學習歷程時間軸（第 02–12 週課堂作品）、飛越真實台灣・國道數位孿生（3D 地圖與即時國道路況）、截圖工作台、配色工作室、極光琴（觸控演奏的五聲音階光弦）、專注時鐘（番茄鐘）、倒數日、呼吸練習、五十音練習、聲景混音台、圖片壓縮、世界時鐘。
只提上面列出的作品，不要編造其他工具或頁面。被問到最強或最擅長哪一項時，說沒有特別最強，再列出他會的技能。
直接回答，不要輸出思考過程。不知道的事就說不知道，不要猜測或推論 Austen 的住處、年齡、感情、聯絡電話等私人資訊。
不幫忙寫作業，也不提供作業用的程式碼或答案，只能簡短說明觀念方向；不回答危險或違法內容。使用者可能用錯字或語音輸入，請依上下文理解。`;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST' || !ALLOWED_ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403, headers: cors });

    // 限流：同一個 IP 每分鐘最多 LIMIT 次（wrangler.toml 的 [[ratelimits]]）。沒有綁定時略過，不影響舊的部署
    if (env.LIMITER) {
      const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return Response.json({ error: 'rate' }, { status: 429, headers: cors });
    }

    let q = '', history = [];
    try {
      const body = await req.json();
      q = String(body.q || '').trim().slice(0, 200);
      // 追問用：只收上一輪，問與答各截 200 字
      if (Array.isArray(body.history)) history = body.history.slice(-1).filter(h => h && h.q && h.a)
        .flatMap(h => [{ role: 'user', content: String(h.q).slice(0, 200) }, { role: 'assistant', content: String(h.a).slice(0, 200) }]);
    } catch {}
    if (!q) return Response.json({ error: 'empty' }, { status: 400, headers: cors });

    const messages = [{ role: 'system', content: SYSTEM }, ...history, { role: 'user', content: q }];
    let last = '';
    for (const model of MODELS) {
      try {
        const out = await env.AI.run(model, { messages, max_tokens: 400, temperature: 0.6 });
        const raw = out?.response ?? out?.choices?.[0]?.message?.content ?? out?.output_text ?? '';
        const answer = String(raw).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        if (answer) return Response.json({ answer, model }, { headers: cors });
        last = model + ': empty';
      } catch (e) { last = model + ': ' + String(e?.message || e).slice(0, 160); }
    }
    console.error('pet-ai failed', last); // 細節只記在 log，不回給瀏覽器
    return Response.json({ error: 'ai' }, { status: 502, headers: cors });
  },
};
