// 把 scripts/brand/*.html 輸出成 og.jpg（1200×630）與 favicon.png（256）、icons/icon-512.png、icons/icon-192.png
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(dir, '..');
const b = await chromium.launch();
const og = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await og.goto('file://' + path.join(dir, 'brand', 'og.html'));
await og.evaluate(() => document.fonts.ready);
await og.screenshot({ path: path.join(root, 'og.jpg'), type: 'jpeg', quality: 86 });
for (const size of [256, 512, 192]) {
  const p = await b.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: size / 1024 });
  await p.goto('file://' + path.join(dir, 'brand', 'icon.html'));
  const out = size === 256 ? 'favicon.png' : `icons/icon-${size}.png`;
  await p.screenshot({ path: path.join(root, out) });
  console.log('ok', out);
}
await b.close();
