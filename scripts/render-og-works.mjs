// 把 scripts/brand/og-work.html 依每個作品頁輸出 og-<id>.jpg（1200×630，JPEG q86）到專案根目錄
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, '..');
const tpl = pathToFileURL(path.join(dir, 'brand', 'og-work.html')).href;
export const pages = [
  { id: 'game', n: '03', code: 'CYBR FGHT', title: '極限街頭對決', img: 'lab/img/game.jpg' },
  { id: 'rps', n: '04', code: 'RPS LIVE', title: '線上猜拳對決', img: 'lab/img/rps.jpg' },
  { id: 'weather', n: '05', code: 'WTHR TPE', title: '台北天氣預報', img: 'lab/img/weather.jpg' },
  { id: 'freeway', n: '10', code: 'FRWY TWIN', title: '國道即時數位孿生', img: 'lab/img/poster-freeway.jpg' },
  { id: 'journey', n: '09', code: 'LEARN LOG', title: '學習歷程時間軸', img: 'lab/img/poster-journey.jpg' },
  { id: 'leaderboard', n: '08', code: 'RANK BOARD', title: '格鬥遊戲排行榜', img: 'lab/img/poster-leaderboard.jpg' },
  { id: 'table', n: '07', code: 'COMMON TABLE', title: '聚餐助手', img: 'lab/img/poster-table.jpg' },
  { id: 'fitting', n: '02', code: 'FITTING LAB', title: '穿搭試驗室', img: 'lab/img/poster-fitting.jpg' },
  { id: 'shot', n: '11', code: 'SHOT STUDIO', title: '截圖工作台', img: 'lab/img/poster-shot.jpg' },
  { id: 'palette', n: '12', code: 'HUE STUDIO', title: '配色工作室', img: 'lab/img/poster-palette.jpg' },
  { id: 'aurora', n: '13', code: 'AURORA LOOM', title: '極光琴', img: 'lab/img/poster-aurora.jpg' },
  { id: 'focus', n: '14', code: 'FOCUS TIDE', title: '專注時鐘', img: 'lab/img/poster-focus.jpg' },
  { id: 'countdown', n: '15', code: 'DAYS UNTIL', title: '倒數日', img: 'lab/img/poster-countdown.jpg' },
  { id: 'breath', n: '16', code: 'BREATH LOOP', title: '呼吸練習', img: 'lab/img/poster-breath.jpg' },
  { id: 'kana', n: '17', code: 'KANA DOJO', title: '五十音練習', img: 'lab/img/poster-kana.jpg' },
  { id: 'sound', n: '18', code: 'SOUND SCAPE', title: '聲景混音台', img: 'lab/img/poster-sound.jpg' },
  { id: 'squeeze', n: '19', code: 'PHOTO SQUEEZE', title: '圖片壓縮', img: 'lab/img/poster-squeeze.jpg' },
  { id: 'clock', n: '20', code: 'WORLD CLOCK', title: '世界時鐘', img: 'lab/img/poster-clock.jpg' },
  { id: 'taiwan', n: '', code: 'TWN FLYOVER', title: '飛越真實台灣', img: 'lab/img/poster-taiwan.jpg' },
];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const w of pages) {
  const qs = new URLSearchParams({ code: w.code, title: w.title, img: w.img, n: w.n });
  await p.goto(`${tpl}?${qs}`);
  await p.evaluate(async () => {
    await document.fonts.ready;
    const im = document.getElementById('poster');
    if (!im.complete) await new Promise((r) => { im.onload = im.onerror = r; });
  });
  await p.screenshot({ path: path.join(root, `og-${w.id}.jpg`), type: 'jpeg', quality: 86 });
  console.log('ok', `og-${w.id}.jpg`);
}
await b.close();
