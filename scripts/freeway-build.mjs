/* 抓高公局三個 XML → data/freeway/sections.json、live-snapshot.json
 * 用法：
 *   node scripts/freeway-build.mjs                      # 線上抓取（GitHub Actions）
 *   node scripts/freeway-build.mjs --from-dir <目錄>    # 讀本機 Section.xml／SectionShape.xml／LiveTraffic.xml
 *   選項 --out <目錄>（預設 data/freeway）
 * 資料來源：交通部高速公路局「交通資料庫」 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSections, parseLive } from '../lab/freeway/data-core.js';

const BASE = 'https://tisvcloud.freeway.gov.tw/history/motc20/';
const FILES = ['Section', 'SectionShape', 'LiveTraffic'];
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = process.argv.slice(2);
const opt = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const fromDir = opt('--from-dir');
const outDir = resolve(opt('--out') || join(root, 'data', 'freeway'));

async function load(name) {
  if (fromDir) return readFile(join(resolve(fromDir), `${name}.xml`), 'utf8');
  const res = await fetch(`${BASE}${name}.xml`, { headers: { 'User-Agent': 'freeway-build/1.0' } });
  if (!res.ok) throw new Error(`${name}.xml HTTP ${res.status}`);
  return res.text();
}

const [sectionXml, shapeXml, liveXml] = await Promise.all(FILES.map(load));
const net = parseSections(sectionXml, shapeXml);
const live = parseLive(liveXml);
if (!net.sections.length) throw new Error('沒有解析到任何路段，請檢查來源格式');
if (!Object.keys(live.s).length) throw new Error('LiveTraffic 沒有任何有效車速');

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'sections.json'), JSON.stringify(net));
await writeFile(join(outDir, 'live-snapshot.json'), JSON.stringify(live));
console.log(`sections ${net.sections.length}，live ${Object.keys(live.s).length}，時間 ${live.t} → ${outDir}`);
