// 保留明暗的上色：只動「幾乎沒有飽和度」的布料像素（白、灰、米色單品），皮膚、鈕扣、滾邊不受影響。
// lref = 該圖層布料的參考亮度（由 scripts/build-fitting-layers.py 量出），亮度比 / lref 決定陰影深淺。
export const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// contrast < 1 flattens the shading: dark source fabric (JPEG noise, hand shadows) would otherwise be amplified into blotches
export function tintPixels(data, hex, lref, contrast = 1) {
  const [tr, tg, tb] = hexToRgb(hex).map(v => v / 255);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, g, b), sat = mx ? (mx - Math.min(r, g, b)) / mx : 0;
    const w = Math.min(1, Math.max(0, (0.2 - sat) / 0.1)); // sat<0.1 全上色，>0.2 不動
    if (!w) continue;
    const k0 = ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) / lref, k = 1 + (k0 - 1) * contrast;
    const shade = t => (k <= 1 ? t * k : t + (1 - t) * (k - 1) * 0.9);
    data[i] = r + (shade(tr) * 255 - r) * w;
    data[i + 1] = g + (shade(tg) * 255 - g) * w;
    data[i + 2] = b + (shade(tb) * 255 - b) * w;
  }
  return data;
}
