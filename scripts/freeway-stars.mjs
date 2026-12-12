// 由 d3-celestial 的 stars.6.json（BSD-3，Olaf Frohn；資料源自 Hipparcos）產生 data/freeway/stars.json。
// 用法：node scripts/freeway-stars.mjs <stars.6.json> [maxMag=5.0]
// 輸出：[[ra 度 0–360, dec 度, 星等, B−V], …]，依星等排序（亮的在前）。
import { readFileSync, writeFileSync } from 'node:fs';

const [src, maxMagArg] = process.argv.slice(2);
if (!src) { console.error('用法：node scripts/freeway-stars.mjs <stars.6.json> [maxMag]'); process.exit(1); }
const maxMag = Number(maxMagArg ?? 5.0);
const fc = JSON.parse(readFileSync(src, 'utf8'));
const out = fc.features
  .filter((f) => f.properties.mag <= maxMag)
  .map((f) => {
    const [lon, dec] = f.geometry.coordinates;
    const ra = (lon + 360) % 360;
    const bv = Number(f.properties.bv);
    return [+ra.toFixed(3), +dec.toFixed(3), f.properties.mag, Number.isFinite(bv) ? +bv.toFixed(2) : 0.6];
  })
  .sort((a, b) => a[2] - b[2]);
writeFileSync(new URL('../data/freeway/stars.json', import.meta.url), JSON.stringify(out));
console.log(`寫入 ${out.length} 顆星（星等 ≤ ${maxMag}）`);
