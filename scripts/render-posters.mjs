// 把 scripts/posters/*.html 截成 lab/img/<id>.jpg（544×800）
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['aiot', 'fitting', 'table', 'leaderboard', 'journey', 'freeway'];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 544, height: 800 }, deviceScaleFactor: 1 });
for (const id of ids) {
  await p.goto('file://' + path.join(dir, 'posters', id + '.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(dir, '..', 'lab', 'img', 'poster-' + id + '.jpg'), type: 'jpeg', quality: 88 });
  console.log('ok', id);
}
await b.close();
