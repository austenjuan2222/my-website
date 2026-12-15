/* 分層疊穿試衣間：純資料與純函式（無 DOM）。畫布 600×900，人台置中於 x=300。
   所有 SVG 字串只由本檔的 catalog 產生；顏色、名稱都來自自有資料。 */
export const VIEW_W = 600, VIEW_H = 900;

// ---------- 小工具 ----------
const f = n => Math.round(n * 10) / 10;
const rgb = h => { if (h.length === 4) h = '#' + [...h.slice(1)].map(x => x + x).join(''); return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };
const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const shade = (h, t) => toHex(rgb(h).map(v => (t < 0 ? v * (1 + t) : v + (255 - v) * t)));
const lum = h => { const [r, g, b] = rgb(h); return (.299 * r + .587 * g + .114 * b) / 255; };
const edge = h => shade(h, lum(h) > .8 ? -.3 : -.4);
const thread = h => (lum(h) > .5 ? shade(h, -.22) : shade(h, .3));
const pt = ([x, y]) => `${f(x)} ${f(y)}`;
const mir = pts => pts.map(([x, y]) => [600 - x, y]).reverse();
// 以點列產生平滑曲線（呼叫前游標已在 pts[0]）；重複一個點可得到尖角
const seg = pts => {
  let d = '';
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b] = pts[i], [c, e] = pts[i + 1];
    d += `Q${f(a)} ${f(b)} ${f((a + c) / 2)} ${f((b + e) / 2)}`;
  }
  return d + `L${pt(pts[pts.length - 1])}`;
};
const poly = (...pts) => 'M' + pts.map(pt).join('L') + 'Z';
const line = (...pts) => 'M' + pts.map(pt).join('L');
// 只含 M/L/Q/C/Z 絕對座標的路徑，鏡射成右半邊
const mirrorD = d => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${f(600 - x)} ${y}`);
const sym = s => `${s}<g transform="translate(600 0) scale(-1 1)">${s}</g>`;

const P = (d, c, w = 1.2, g = 'gSh') =>
  `<path d="${d}" fill="${c}" stroke="${edge(c)}" stroke-width="${w}" stroke-linejoin="round"/><path d="${d}" fill="url(#${g})"/>`;
const S = (d, c, w = 1, dash = '', o = 1) =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}${o < 1 ? ` opacity="${o}"` : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d, c, o = 1) => `<path d="${d}" fill="${c}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const dot = (x, y, r, c) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${c}" stroke="${edge(c)}" stroke-width=".6"/>`;
const ell = (x, y, rx, ry, c, w = 1.2) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" fill="${c}" stroke="${edge(c)}" stroke-width="${w}"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" fill="url(#gSh)"/>`;
const rect = (x, y, w, h, r, c, sw = 1.2) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="${c}" stroke="${edge(c)}" stroke-width="${sw}"/>`;

const DEFS = '<defs>'
  + '<linearGradient id="gSh" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".2"/><stop offset=".24" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>'
  + '<linearGradient id="gSv" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>'
  + '<filter id="fSh" x="-12%" y="-8%" width="124%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="3.4" flood-color="#1c1410" flood-opacity=".3"/></filter>'
  + '</defs>';

// 在 clipPath 內繪製細節：key 對應該款式的幾何，故同款式的 id 內容一致
const G = (key, parts, over = '', extra = '') =>
  `<clipPath id="cp-${key}">${parts.map(([d]) => `<path d="${d}"/>`).join('')}</clipPath>`
  + parts.map(([d, c, g]) => P(d, c, 1.2, g)).join('')
  + `<g clip-path="url(#cp-${key})">${over}</g>${extra}`;

// ---------- 手臂 / 袖子幾何（左側；右側用 mirrorD） ----------
const ARM = [[240, 212, 26], [300, 207, 25], [380, 190, 20], [430, 181, 18], [486, 172, 17], [540, 166, 15]];
function armAt(y) {
  for (let i = 1; i < ARM.length; i++) {
    const a = ARM[i - 1], b = ARM[i];
    if (y <= b[0] || i === ARM.length - 1) { const t = Math.max(0, (y - a[0]) / (b[0] - a[0])); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  }
}
function limb(y0, y1, k = 0, fl = 0) {
  const ys = [Math.max(y0, 252)];
  for (const a of ARM) if (a[0] > ys[0] && a[0] < y1) ys.push(a[0]);
  ys.push(y1);
  const w = y => { const [x, h] = armAt(y); return [x, h + k + fl * Math.min(1, Math.max(0, (y - 300) / 186))]; };
  const outer = ys.map(y => { const [x, h] = w(y); return [x - h, y]; });
  const inner = ys.map(y => { const [x, h] = w(y); return [x + h, y]; }).reverse();
  const cap = [[238, 222], [208 - k * .5, 228]];
  const o = [...cap, ...outer];
  return `M${pt(o[0])}${seg(o)}L${pt(inner[0])}${seg(inner)}Z`;
}
const SLV = { short: 330, three: 404, long: 488 };

// ---------- 人台 ----------
const SKIN = '#e4c6a9';
function bodyLayer() {
  const legO = [[233, 500], [234, 560], [244, 640], [247, 700], [255, 780], [258, 826]];
  const legI = [[290, 826], [289, 780], [285, 700], [290, 640], [296, 580], [300, 534]];
  const leg = `M${pt(legO[0])}${seg(legO)}L${pt(legI[0])}${seg(legI)}Z`;
  const foot = 'M256 816Q238 858 247 874Q270 886 293 872Q298 846 291 816Z';
  const tl = [[283, 200], [255, 216], [232, 224], [229, 262], [231, 300], [243, 420], [236, 490], [234, 540]];
  const tr = mir(tl);
  const torso = `M${pt(tl[0])}${seg(tl)}L${pt(tr[0])}${seg(tr)}Z`;
  const hand = 'M155 484Q149 522 159 546Q169 558 181 547Q193 522 189 484Z';
  return `<ellipse cx="300" cy="884" rx="132" ry="10" fill="#1c1410" opacity=".14"/>`
    + sym(P(leg, SKIN) + P(foot, SKIN)) + P(torso, SKIN)
    + sym(P(limb(0, 488, 0, 0), SKIN) + P(hand, SKIN))
    + P('M283 148L283 202Q283 214 268 220L332 220Q317 214 317 202L317 148Z', SKIN)
    + F('M283 150Q300 176 317 150L317 170Q300 188 283 170Z', '#7a5338', .22)
    + sym(`<ellipse cx="257" cy="114" rx="5" ry="10" fill="${SKIN}" stroke="${edge(SKIN)}" stroke-width="1"/>`)
    + ell(300, 108, 43, 54, SKIN)
    + F('M257 106Q250 50 300 46Q350 50 343 106Q339 84 324 76Q300 90 276 76Q261 84 257 106Z', '#38302b')
    + S('M272 62Q300 48 328 62', '#ffffff', 1.6, '', .16)
    + F('M236 488H364L368 530Q340 540 300 556Q260 540 232 530Z', '#d8d0c5')
    + S('M236 488H364', '#b8b0a4', 1.2);
}

// ---------- 上身：共用骨架 ----------
const hemBand = (y0, y1, c) => F(`M200 ${y0}H400V${y1}H200Z`, shade(c, -.12))
  + S(`M200 ${y0}H400`, shade(c, -.32), 1.2)
  + S(Array.from({ length: 31 }, (_, i) => `M${208 + i * 6} ${y0 + 1}V${y1}`).join(''), shade(c, -.28), .7, '', .45);
const cuffBand = (y0, y1, c) => {
  const one = F(`M110 ${y0}H214V${y1}H110Z`, shade(c, -.12)) + S(`M110 ${y0}H214`, shade(c, -.32), 1.2)
    + S(Array.from({ length: 17 }, (_, i) => `M${112 + i * 6} ${y0 + 1}V${y1}`).join(''), shade(c, -.28), .7, '', .45);
  return sym(one);
};
const folds = c => sym(S('M236 308Q248 346 244 396', shade(c, -.26), 1.5, '', .5) + S('M252 330Q262 360 258 400', shade(c, -.2), 1.1, '', .35));
const seam = (d, c) => S(d, thread(c), .9, '3 2.4', .85);
const btn = (x, y, c, r = 3.2) => dot(x, y, r, shade(c, lum(c) > .5 ? -.12 : .22)) + `<circle cx="${f(x - r * .25)}" cy="${f(y - r * .25)}" r="${f(r * .3)}" fill="#fff" opacity=".5"/>`;
const btnCol = (x, y0, y1, n, c, r) => Array.from({ length: n }, (_, i) => btn(x, y0 + (y1 - y0) * i / Math.max(1, n - 1), c, r)).join('');
const crewRib = (col, nd, nw = 26) => S(`M${300 - nw} 207Q300 ${207 + 2 * nd} ${300 + nw} 207`, col, 6) + S(`M${300 - nw} 207Q300 ${207 + 2 * nd} ${300 + nw} 207`, shade(col, .25), 1.1, "", .5);
const vRib = (col, nd, nw = 26) => S(`M${300 - nw} 207L300 ${207 + nd}L${300 + nw} 207`, col, 5.5) + S(`M${300 - nw} 207L300 ${207 + nd}L${300 + nw} 207`, shade(col, .25), 1.1, "", .5);
const flap = (c, alt) => sym(P(poly([278, 198], [260, 208], [252, 230], [288, 250], [298, 232]), alt || c, 1.1));

function neckStr(type, L0, nd) {
  if (type === 'v') return `L300 ${207 + nd}L${pt(L0)}`;
  if (type === 'flat') return `L${pt(L0)}`;
  return `Q300 ${207 + 2 * nd} ${pt(L0)}`;
}
function topL(o) {
  const k = o.k ?? 8, nw = o.nw ?? 26, fl = o.flare ?? 0, drop = o.drop ?? 0, hem = o.hem ?? 520;
  if (o.sleeve === 'none') {
    return [[300 - nw, 207], [262, 214], [247, 229], [240, 262], [234 - k * .5, 300], [241 - k * .8, 420], [237 - k - fl, hem]];
  }
  return [[300 - nw, 207], [256, 216], [221 - k * .6 - drop, 230], [228 - k - drop * .4, 300], [241 - k * .9, 420], [237 - k - fl, hem]];
}
function bodyD(L, neck) {
  const R = mir(L);
  return `M${pt(L[0])}${seg(L)}L${pt(R[0])}${seg(R)}${neck}Z`;
}
// 通用上衣
function top(key, c, o, cx) {
  const tuck = !!cx?.tuck, hex = c.hex, k = o.k ?? 8, sc = o.sc || hex, end = SLV[o.sleeve];
  let L = topL(o), hem = o.hem ?? 520;
  // 紮進褲子：衣身收在腰線（被褲頭蓋住），不再往下垂
  if (tuck) { hem = 440; L = [...L.slice(0, -1), [249, 440]]; }
  const parts = [];
  if (o.sleeve !== 'none') { const sd = limb(0, end, k, o.cf ?? 0); parts.push([sd, sc], [mirrorD(sd), sc]); }
  parts.push([bodyD(L, neckStr(o.neck || 'crew', L[0], o.nd ?? 16)), hex]);
  const ctx = { c, hex, k, L, o, hem, end };
  let over = o.fold === false ? '' : folds(hex);
  if (!tuck) over += o.rib ? hemBand(hem - o.rib, hem + 2, o.ribc || hex) : seam(`M200 ${hem - 8}H400`, hex);
  if (o.sleeve !== 'none') over += o.cuffRib ? cuffBand(end - o.cuffRib, end + 2, o.trim || sc) : sym(seam(`M110 ${end - 8}H214`, sc));
  if (o.over) over += o.over(ctx);
  return G(tuck ? `${key}-t` : key, parts, over, o.extra ? o.extra(ctx) : '');
}

// ---------- 色票 ----------
const PAL = {
  white: ['白色', '#f3f1ea', 1], ivory: ['象牙白', '#ebe4d2', 1], cream: ['奶油色', '#efe3c6', 1], beige: ['米色', '#d9c9a8', 1],
  sand: ['沙色', '#cbb48c', 1], khaki: ['卡其', '#b39c6e', 1], brown: ['咖啡', '#7b5a3e', 1], camel: ['駝色', '#b98c55', 0],
  black: ['黑色', '#26272a', 1], charcoal: ['炭灰', '#44484e', 1], gray: ['灰色', '#9a9ca0', 1], lightgray: ['淺灰', '#cfd0d0', 1],
  navy: ['海軍藍', '#26334f', 1], indigo: ['靛藍', '#34507d', 0], denimlt: ['淺藍', '#8fb0d3', 0], denimmid: ['中藍', '#5f86b5', 0],
  sky: ['天藍', '#9ec4e4', 0], olive: ['橄欖綠', '#6a7041', 0], forest: ['森林綠', '#2f5a41', 0], sage: ['灰綠', '#9bab8d', 0],
  burgundy: ['酒紅', '#6e2434', 0], red: ['紅色', '#b3382f', 0], rust: ['鐵鏽', '#a2502d', 0], mustard: ['芥末黃', '#cfa133', 0],
  pink: ['粉色', '#e3b5b0', 0], gold: ['金色', '#d4af37', 0], silver: ['銀色', '#c9ced6', 1], tan: ['駝棕', '#a8764a', 0],
};
const pal = ids => ids.map(x => {
  const [a, b] = x.split('.'), A = PAL[a], B = b && PAL[b];
  return { id: x, name: B ? `${A[0]}配${B[0]}` : A[0], hex: A[1], alt: B ? B[1] : undefined, n: !!A[2] && (!B || !!B[2]) };
});

// ---------- 內層 ----------
const chestPocket = (hex, x = 252, y = 314) => P(`M${x} ${y}H${x + 30}V${y + 30}L${x + 15} ${y + 36}L${x} ${y + 30}Z`, hex, 1) + seam(`M${x + 3} ${y + 5}H${x + 27}`, hex);
const TXT = 'font-family="Inter,Arial,sans-serif"';
const INNER = [
  { id: 'tee', name: '基本 Tee', colors: pal(['white', 'black', 'gray', 'navy', 'beige', 'olive', 'burgundy', 'sky']),
    draw: (c, cx) => top('tee', c, { sleeve: 'short', k: 8, hem: 520, nd: 15, extra: ({ hex }) => crewRib(shade(hex, -.28), 15) }, cx) },
  { id: 'college', name: '寬版大學 Tee', colors: pal(['white.navy', 'gray.burgundy', 'navy.cream', 'cream.forest', 'black.white', 'sage.cream']),
    draw: (c, cx) => top('college', c, { sleeve: 'short', k: 17, drop: 12, hem: 556, nd: 17, cf: 6, extra: ({ hex }) => crewRib(shade(hex, -.28), 17),
      over: () => `<text x="300" y="334" text-anchor="middle" ${TXT} font-weight="800" font-size="27" letter-spacing="3" fill="${c.alt}">ARTS</text><text x="300" y="350" text-anchor="middle" ${TXT} font-weight="600" font-size="9" letter-spacing="4" fill="${c.alt}" opacity=".85">UNIVERSITY</text>` }, cx) },
  { id: 'longtee', name: '長袖 Tee', colors: pal(['white', 'black', 'charcoal', 'navy', 'cream', 'sage', 'rust']),
    draw: (c, cx) => top('longtee', c, { sleeve: 'long', k: 8, hem: 532, nd: 15, cuffRib: 10, extra: ({ hex }) => crewRib(shade(hex, -.28), 15) }, cx) },
  { id: 'linen', name: '亞麻襯衫', colors: pal(['white', 'ivory', 'sky', 'sage', 'sand', 'pink', 'navy']),
    draw: (c, cx) => top('linen', c, { sleeve: 'long', k: 11, hem: 568, flare: 4, cf: 4, neck: 'v', nd: 46, cuffRib: 12,
      over: ({ hex }) => S(Array.from({ length: 22 }, (_, i) => `M${210 + i * 8.7} ${236 + (i * 37) % 40}V${300 + (i * 53) % 260}`).join(''), shade(hex, -.3), .8, '', .22),
      extra: ({ hex }) => S('M276 200Q300 190 324 200', shade(hex, -.28), 4) + flap(hex) + S('M300 250V568', shade(hex, -.3), 1.1, '', .7) + chestPocket(hex) + btnCol(300, 262, 540, 8, hex, 3)
        + sym(btn(160, 478, hex, 2.4)) }, cx) },
  { id: 'polo', name: 'Polo 衫', colors: pal(['white', 'navy', 'black', 'forest', 'sky', 'burgundy', 'khaki']),
    draw: (c, cx) => top('polo', c, { sleeve: 'short', k: 8, hem: 518, neck: 'v', nd: 40, cuffRib: 11,
      extra: ({ hex }) => S('M276 200Q300 192 324 200', shade(hex, -.28), 4) + flap(hex) + P('M294 232H306V292H294Z', shade(hex, -.06), 1) + btnCol(300, 250, 276, 2, hex, 2.8) }, cx) },
  { id: 'tank', name: '無袖背心', colors: pal(['white', 'black', 'gray', 'beige', 'sage', 'red']),
    draw: (c, cx) => top('tank', c, { sleeve: 'none', k: 6, hem: 514, nd: 30, nw: 28,
      extra: ({ hex }) => crewRib(shade(hex, -.28), 30, 28) + sym(S('M247 229Q238 262 231 300', shade(hex, -.28), 4.5)) }, cx) },
  { id: 'ringer', name: '黑邊滾領 Tee', colors: pal(['white.black', 'cream.navy', 'gray.burgundy', 'sky.navy', 'sage.cream', 'black.white']),
    draw: (c, cx) => top('ringer', c, { sleeve: 'short', k: 8, hem: 520, nd: 15, cuffRib: 9, trim: c.alt, extra: () => crewRib(c.alt, 15) }, cx) },
  { id: 'vtee', name: 'V 領 Tee', colors: pal(['white', 'gray', 'black', 'navy', 'beige', 'forest', 'rust']),
    draw: (c, cx) => top('vtee', c, { sleeve: 'short', k: 8, hem: 522, neck: 'v', nd: 54, extra: ({ hex }) => vRib(shade(hex, -.28), 54) }, cx) },
  { id: 'rugby', name: '條紋橄欖球衫', colors: pal(['burgundy.cream', 'navy.white', 'forest.cream', 'black.white', 'indigo.cream', 'rust.cream']),
    draw: (c, cx) => top('rugby', c, { sleeve: 'long', k: 9, hem: 544, neck: 'v', nd: 44, cuffRib: 12, trim: '#efe9db', fold: false,
      over: () => Array.from({ length: 12 }, (_, i) => F(`M100 ${248 + i * 28}H500V${262 + i * 28}H100Z`, c.alt, .92)).join(''),
      extra: ({ hex }) => S('M276 200Q300 192 324 200', '#efe9db', 4) + flap(hex, '#efe9db') + P('M294 232H306V290H294Z', '#e6e0d0', 1) + btnCol(300, 248, 274, 2, '#e6e0d0', 2.8) }, cx) },
  { id: 'henley', name: '亨利領長袖', colors: pal(['cream', 'charcoal', 'navy', 'olive', 'rust', 'gray']),
    draw: (c, cx) => top('henley', c, { sleeve: 'long', k: 9, hem: 534, nd: 14, cuffRib: 11,
      extra: ({ hex }) => crewRib(shade(hex, -.28), 14) + P('M294 218H306V290H294Z', shade(hex, -.08), 1) + btnCol(300, 232, 276, 3, hex, 2.8) }, cx) },
];

// ---------- 中層 ----------
const knitTex = (hex, y0 = 230, y1 = 560) => S(Array.from({ length: 30 }, (_, i) => `M${204 + i * 6.8} ${y0}V${y1}`).join(''), shade(hex, -.3), 1, '', .12);
function hoodDown(hex) {
  const ring = 'M240 214a60 34 0 1 0 120 0a60 34 0 1 0-120 0ZM270 206a30 16 0 1 0 60 0a30 16 0 1 0-60 0Z';
  return `<path d="${ring}" fill-rule="evenodd" fill="${hex}" stroke="${edge(hex)}" stroke-width="1.2"/><path d="${ring}" fill-rule="evenodd" fill="url(#gSv)"/>`
    + `<ellipse cx="300" cy="206" rx="30" ry="16" fill="none" stroke="${shade(hex, -.45)}" stroke-width="3"/>`
    + S('M250 222Q262 244 282 248M350 222Q338 244 318 248', shade(hex, -.3), 1.2, '', .6)
    + sym(S('M284 228L281 286', '#ece7d8', 2.4) + `<rect x="278.6" y="284" width="4.4" height="9" rx="2" fill="#bdb6a2"/>`);
}
const cable = (x, y, hex) => S(`M${x - 6} ${y}C${x + 8} ${y + 9} ${x - 8} ${y + 19} ${x + 6} ${y + 28}M${x + 6} ${y}C${x - 8} ${y + 9} ${x + 8} ${y + 19} ${x - 6} ${y + 28}`, shade(hex, .24), 3.2)
  + S(`M${x - 6} ${y}C${x + 8} ${y + 9} ${x - 8} ${y + 19} ${x + 6} ${y + 28}`, shade(hex, -.3), 1);
const MID = [
  { id: 'knit', name: '針織毛衣', colors: pal(['cream', 'forest', 'charcoal', 'navy', 'camel', 'burgundy', 'sage', 'gray']),
    draw: (c, cx) => top('knit', c, { sleeve: 'long', k: 14, hem: 544, nd: 14, nw: 28, rib: 16, cuffRib: 14, over: ({ hex }) => knitTex(hex), extra: ({ hex }) => crewRib(shade(hex, -.22), 14, 28) }, cx) },
  { id: 'cable', name: '麻花針織衫', colors: pal(['cream', 'navy', 'forest', 'camel', 'gray', 'burgundy']),
    draw: (c, cx) => top('cable', c, { sleeve: 'long', k: 14, hem: 544, nd: 14, nw: 28, rib: 16, cuffRib: 14,
      over: ({ hex }) => knitTex(hex) + [270, 300, 330].map(x => Array.from({ length: 9 }, (_, i) => cable(x, 246 + i * 28, hex)).join('')).join(''),
      extra: ({ hex }) => crewRib(shade(hex, -.22), 14, 28) }, cx) },
  { id: 'hoodie', name: '連帽上衣', colors: pal(['gray', 'black', 'cream', 'navy', 'forest', 'burgundy', 'sand']),
    draw: (c, cx) => top('hoodie', c, { sleeve: 'long', k: 16, drop: 4, hem: 550, nd: 16, nw: 30, rib: 14, cuffRib: 14,
      over: ({ hex }) => P('M256 446H344L354 512H246Z', shade(hex, -.04), 1) + S('M256 446L248 512M344 446L352 512', shade(hex, -.34), 1.1) + seam('M262 452H338', hex),
      extra: ({ hex }) => hoodDown(hex) }, cx) },
  { id: 'sweat', name: '圓領衛衣', colors: pal(['gray', 'navy', 'cream', 'black', 'sage', 'rust', 'sky']),
    draw: (c, cx) => top('sweat', c, { sleeve: 'long', k: 14, hem: 542, nd: 17, nw: 30, rib: 14, cuffRib: 14,
      extra: ({ hex }) => crewRib(shade(hex, -.26), 17, 30) + F('M284 222L316 222L300 252Z', shade(hex, -.16)) + S('M284 222L300 252L316 222', shade(hex, -.36), 1.1) }, cx) },
  { id: 'turtle', name: '高領針織', colors: pal(['cream', 'black', 'camel', 'charcoal', 'burgundy', 'forest']),
    draw: (c, cx) => top('turtle', c, { sleeve: 'long', k: 10, hem: 534, neck: 'flat', nw: 24, cuffRib: 12, over: ({ hex }) => knitTex(hex),
      extra: ({ hex }) => P('M276 166Q300 158 324 166L330 214Q300 228 270 214Z', hex, 1.2) + S('M274 182Q300 192 326 182M272 198Q300 208 328 198', shade(hex, -.28), 1.3, '', .7) }, cx) },
  { id: 'cardi', name: '開襟針織衫', colors: pal(['camel', 'charcoal', 'cream', 'sage', 'navy', 'burgundy', 'gray']),
    draw: (c, cx) => top('cardi', c, { sleeve: 'long', k: 14, hem: 560, neck: 'v', nd: 62, nw: 28, rib: 12, cuffRib: 13,
      over: ({ hex }) => knitTex(hex) + F('M293 268H307V560H293Z', shade(hex, -.14)) + S('M293 268V560M307 268V560', shade(hex, -.34), 1)
        + sym(P('M240 440H280V488H240Z', hex, 1) + seam('M243 446H277', hex)),
      extra: ({ hex }) => vRib(shade(hex, -.22), 62, 28) + btnCol(300, 286, 534, 6, hex, 3.4) }, cx) },
  { id: 'vest', name: '針織背心', colors: pal(['camel', 'navy', 'forest', 'cream', 'gray', 'burgundy']),
    draw: (c, cx) => top('vest', c, { sleeve: 'none', k: 9, hem: 512, neck: 'v', nd: 58, nw: 27, rib: 14,
      over: ({ hex }) => knitTex(hex) + S(Array.from({ length: 14 }, (_, i) => `M${130 + i * 26} 216L${400 + i * 26} 540`).join(''), shade(hex, .3), 1.4, '', .4) + S(Array.from({ length: 14 }, (_, i) => `M${470 - i * 26} 216L${200 - i * 26} 540`).join(''), shade(hex, -.3), 1.4, '', .3),
      extra: ({ hex }) => vRib(shade(hex, -.22), 58, 27) + sym(S('M247 229Q238 262 231 300', shade(hex, -.22), 5)) }, cx) },
];

// ---------- 外套（可敞開 / 扣上）----------
const flapPts = open => (open
  ? [[278, 198], [259, 208], [249, 232], [272, 256], [284, 236]]
  : [[278, 198], [260, 208], [251, 232], [288, 252], [298, 232]]);
const foldCollar = (hex, open, alt) => S('M264 206Q300 188 336 206', shade(hex, -.3), 5.5) + sym(P(poly(...flapPts(open)), alt || hex, 1.2));
const lapelPts = (open, g, vd) => [[284, 206], [262, 213], [246, 242], [264, 258], [300 - g, 207 + vd]];
const ribCollar = (rc, alt) => P('M262 206Q300 178 338 206L332 224Q300 202 268 224Z', rc, 1.2)
  + (alt ? S('M266 208Q300 182 334 208M268 214Q300 190 332 214', alt, 1.6) : S('M270 210Q300 186 330 210', shade(rc, -.25), 1, '', .6));
const zipper = (y0, y1) => S(line([300, y0], [300, y1]), '#cfd3d6', 2.6) + S(line([300, y0], [300, y1]), '#6e7276', 2.2, '1.4 2.2') + `<rect x="297.4" y="${y0 - 2}" width="5.2" height="9" rx="2" fill="#aeb2b6" stroke="#6e7276" stroke-width=".6"/>`;
const quilt = (hex, y0, y1, step = 34) => {
  let s = '';
  for (let y = y0; y < y1; y += step) {
    s += S(`M100 ${y}Q300 ${y + 12} 500 ${y}`, shade(hex, -.45), 1.6, '', .55) + S(`M100 ${y - 10}Q300 ${y + 2} 500 ${y - 10}`, '#ffffff', 10, '', .045);
  }
  return s;
};
const facing = (hex, g, vd, hem) => sym(F(poly([300 - g - 7, 207 + vd], [300 - g, 207 + vd], [300 - g, hem], [300 - g - 7, hem]), shade(hex, -.22)) + S(line([300 - g, 207 + vd], [300 - g, hem]), shade(hex, -.45), 1.3));

function outer(key, c, o, ctx) {
  const hex = c.hex, k = o.k ?? 12, hem = o.hem ?? 520, open = ctx.open, g = open ? (o.gap ?? 24) : 0, vd = o.vd ?? 40, fl = o.flare ?? 0, sc = o.sc || hex, drop = o.drop || 0;
  const less = o.sleeve === 'none';
  const L = less
    ? [[284, 206], [260, 213], [247, 229], [240, 262], [232 - k * .5, 300], [240 - k * .8, 420], [236 - k - fl, hem]]
    : [[284, 206], [256, 214], [218 - k * .6 - drop, 229], [225 - k - drop * .4, 300], [240 - k * .9, 420], [236 - k - fl, hem]];
  const parts = [];
  if (!less) { const sd = limb(0, 488, k, o.cf ?? 0); parts.push([sd, sc], [mirrorD(sd), sc]); }
  if (open) { const left = `M${pt(L[0])}${seg(L)}L${300 - g} ${hem}L${300 - g} ${207 + vd}Z`; parts.push([left, hex], [mirrorD(left), hex]); }
  else { const R = mir(L); parts.push([`M${pt(L[0])}${seg(L)}L${pt(R[0])}${seg(R)}L300 ${207 + vd}Z`, hex]); }
  const x = { c, hex, k, L, hem, open, g, vd, o, sc };
  let over = (o.fold === false ? '' : folds(hex)) + (open ? facing(hex, g, vd, hem) : S(line([300, 207 + vd], [300, hem]), shade(hex, -.38), 1.3));
  over += o.rib ? hemBand(hem - o.rib, hem + 2, o.ribc || hex) : seam(`M200 ${hem - 7}H400`, hex);
  if (!less) over += o.cuffRib ? cuffBand(488 - o.cuffRib, 490, o.trim || sc) : sym(seam('M110 480H214', sc));
  if (o.over) over += o.over(x);
  return G(`${key}-${open ? 'o' : 'c'}`, parts, over, o.extra ? o.extra(x) : '');
}

const flapPocket = (hex, x, y, w = 32) => P(poly([x, y], [x + w, y], [x + w, y + 17], [x + w / 2, y + 23], [x, y + 17]), hex, 1) + seam(`M${x + 2} ${y + 3}H${x + w - 2}`, hex) + btn(x + w / 2, y + 14, hex, 2.6);
const patchPocket = (hex, x, y, w, h) => P(poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]), hex, 1) + S(line([x + 2, y + 5], [x + w - 2, y + 5]), thread(hex), .9, '3 2.4', .85);

const OUTER = [
  { id: 'denim', name: '牛仔外套', colors: pal(['indigo', 'denimmid', 'denimlt', 'black', 'ivory', 'khaki']),
    draw: (c, cx) => outer('denim', c, { k: 12, hem: 504, vd: 34, over: ({ hex }) => sym(seam('M258 262V498', hex) + flapPocket(hex, 232, 290, 36)) + S('M200 ' + 486 + 'H400', shade(hex, -.3), 1.1) + cuffBand(462, 490, hex),
      extra: ({ hex, open, vd, hem }) => foldCollar(hex, open) + (open ? '' : btnCol(300, 207 + vd + 12, hem - 22, 5, hex, 3.2)) + sym(btn(160, 476, hex, 2.6)) }, cx) },
  { id: 'blazer', name: '西裝外套', colors: pal(['black', 'charcoal', 'navy', 'gray', 'camel', 'olive']),
    draw: (c, cx) => outer('blazer', c, { k: 16, hem: 584, vd: 130, gap: 22,
      over: ({ hex }) => sym(S('M240 318H270', shade(hex, -.5), 2.4) + P(poly([236, 470], [278, 462], [280, 476], [238, 484]), hex, 1) + S('M238 484L280 476', shade(hex, -.45), 1.4))
        + S('M200 520Q300 528 400 520', shade(hex, .2), 5, '', .08) + sym(btn(158, 458, hex, 2.4) + btn(158, 470, hex, 2.4) + btn(158, 482, hex, 2.4)),
      extra: ({ hex, open, g, vd }) => S('M268 208Q300 192 332 208', shade(hex, -.3), 5.5) + sym(P(poly(...lapelPts(open, g, vd)), shade(hex, .07), 1.2) + S(`M246 242L264 258`, shade(hex, -.5), 1.2))
        + (open ? '' : btn(299, 372, hex, 3.6) + btn(299, 418, hex, 3.6)) }, cx) },
  { id: 'chore', name: '工裝外套', colors: pal(['khaki', 'navy', 'olive', 'sand', 'brown', 'black']),
    draw: (c, cx) => outer('chore', c, { k: 15, hem: 552, vd: 44, cuffRib: 0,
      over: ({ hex }) => sym(patchPocket(hex, 232, 296, 38, 36) + patchPocket(hex, 228, 440, 44, 50) + btn(251, 316, hex, 2.8) + seam('M110 468H214', hex) + btn(160, 476, hex, 2.6)),
      extra: ({ hex, open, vd, hem }) => foldCollar(hex, open) + (open ? '' : btnCol(300, 207 + vd + 14, hem - 28, 5, hex, 3.3)) }, cx) },
  { id: 'overshirt', name: '襯衫外套', colors: pal(['olive', 'rust', 'sand', 'charcoal', 'navy', 'forest', 'mustard']),
    draw: (c, cx) => outer('overshirt', c, { k: 14, hem: 562, vd: 44, flare: 2, cf: 3,
      over: ({ hex }) => sym(flapPocket(hex, 232, 296, 36) + flapPocket(hex, 230, 400, 38)) + seam('M226 244Q300 262 374 244', hex) + cuffBand(468, 490, hex) + sym(btn(160, 478, hex, 2.6)),
      extra: ({ hex, open, vd, hem }) => foldCollar(hex, open) + (open ? '' : btnCol(300, 207 + vd + 12, hem - 24, 6, hex, 3.2)) }, cx) },
  { id: 'puffer', name: '羽絨外套', colors: pal(['black', 'navy', 'olive', 'cream', 'red', 'gray', 'sage']),
    draw: (c, cx) => outer('puffer', c, { k: 22, drop: 6, hem: 576, vd: 6, cuffRib: 12, trim: shade(c.hex, -.15), fold: false,
      over: ({ hex, hem }) => quilt(hex, 252, hem + 20),
      extra: ({ hex, open, hem }) => P('M254 198Q300 164 346 198L340 228Q300 198 260 228Z', hex, 1.2) + S('M270 190Q300 178 330 190', shade(hex, -.4), 1.4) + (open ? '' : zipper(222, hem - 2)) }, cx) },
  { id: 'trench', name: '風衣', colors: pal(['beige', 'khaki', 'black', 'navy', 'camel', 'olive']),
    draw: (c, cx) => outer('trench', c, { k: 14, hem: 728, flare: 24, vd: 120, gap: 22, cf: 3,
      over: ({ hex, open }) => F('M200 428H400V452H200Z', shade(hex, -.08)) + S('M200 428H400M200 452H400', shade(hex, -.4), 1.1) + seam('M200 424H400', hex)
        + sym(P(poly([232, 232], [276, 214], [282, 226], [238, 244]), hex, 1) + btn(268, 224, hex, 2.4) + S('M246 478L262 492', shade(hex, -.45), 2) + P('M120 454H212V466H120Z', shade(hex, -.06), 1) + btn(190, 460, hex, 2.4)),
      extra: ({ hex, open, g, vd }) => S('M264 206Q300 188 336 206', shade(hex, -.3), 6) + sym(P(poly([284, 206], [260, 212], [240, 246], [262, 262], [300 - g, 207 + vd]), shade(hex, .06), 1.2) + S('M240 246L262 262', shade(hex, -.5), 1.2))
        + (open ? '' : sym(btnCol(280, 352, 420, 3, hex, 3.4) + btnCol(280, 474, 700, 5, hex, 3.4)) + P('M286 436H314V446H286Z', '#c4c0b6', 1) + `<rect x="292" y="437" width="16" height="8" rx="1.5" fill="none" stroke="#6e6a60" stroke-width="1.3"/>`)
        + (open ? '' : '') }, cx) },
  { id: 'bomber', name: '飛行外套', colors: pal(['olive', 'black', 'navy', 'burgundy', 'sand', 'forest']),
    draw: (c, cx) => outer('bomber', c, { k: 16, hem: 490, vd: 8, rib: 20, ribc: shade(c.hex, -.12), cuffRib: 16, trim: shade(c.hex, -.12), cf: 0,
      over: ({ hex }) => F('M110 330H190V362H110Z', shade(hex, -.06), 1) + S('M110 346H190', '#d0d3d6', 2.2, '1.4 2.2') + F('M200 232L400 232L400 238L200 238Z', '#fff', .05)
        + S('M200 236Q300 250 400 236', shade(hex, .25), 7, '', .1),
      extra: ({ hex, open, hem }) => ribCollar(shade(hex, -.12)) + (open ? '' : zipper(224, hem - 20)) }, cx) },
  { id: 'varsity', name: '棒球外套', colors: pal(['navy.cream', 'burgundy.cream', 'forest.cream', 'black.white', 'indigo.white', 'rust.cream']),
    draw: (c, cx) => outer('varsity', c, { k: 13, hem: 508, vd: 12, rib: 16, ribc: shade(c.hex, -.1), sc: c.alt, cuffRib: 15, trim: shade(c.alt, -.1), gap: 22,
      over: ({ hex }) => F('M246 296a16 16 0 1 0 32 0a16 16 0 1 0-32 0Z', c.alt) + `<text x="262" y="308" text-anchor="middle" ${TXT} font-weight="800" font-size="19" fill="${hex}">M</text>`
        + S('M200 ' + 484 + 'H400', c.alt, 2.4, '', .9),
      extra: ({ hex, open, hem }) => ribCollar(shade(hex, -.1), c.alt) + (open ? '' : btnCol(300, 232, hem - 28, 6, c.alt, 3)) }, cx) },
  { id: 'puffvest', name: '羽絨背心', colors: pal(['black', 'navy', 'olive', 'sand', 'charcoal', 'burgundy']),
    draw: (c, cx) => outer('puffvest', c, { sleeve: 'none', k: 20, hem: 540, vd: 6, fold: false,
      over: ({ hex, hem }) => quilt(hex, 252, hem + 20),
      extra: ({ hex, open, hem }) => P('M256 198Q300 168 344 198L340 226Q300 200 260 226Z', hex, 1.2) + sym(S('M247 229Q240 262 232 300', shade(hex, -.35), 4.5)) + (open ? '' : zipper(222, hem - 2)) }, cx) },
  { id: 'coach', name: '教練外套', colors: pal(['black', 'navy', 'olive', 'sand', 'sky', 'burgundy']),
    draw: (c, cx) => outer('coach', c, { k: 13, hem: 526, vd: 16, rib: 10, cuffRib: 12, fold: false,
      over: ({ hex }) => F('M214 238L252 238L206 526L168 526Z', '#fff', .05) + F('M262 238L274 238L228 526L216 526Z', '#fff', .03) + sym(S('M236 450L254 462', shade(hex, -.45), 2)),
      extra: ({ hex, open, hem }) => S('M264 206Q300 186 336 206', shade(hex, -.3), 6) + (open ? '' : P('M293 214H307V' + (hem - 2) + 'H293Z', shade(hex, -.05), .8) + Array.from({ length: 7 }, (_, i) => btn(300, 232 + i * 40, hex, 2.6)).join('')) }, cx) },
];

// ---------- 下身 ----------
function pants(key, c, o) {
  const hex = c.hex, k = o.k ?? 2, wy = 428, hem = o.hem ?? 826, ww = o.ww ?? 57, long = hem > 700;
  const out = long ? [[300 - ww, wy], [232 - k, 500], [o.ko, 650], [o.ho, hem]] : [[300 - ww, wy], [232 - k, 500], [o.ho, hem]];
  const inn = long ? [[o.hi, hem], [o.ki, 650], [296, 580], [300, 534]] : [[o.hi, hem], [296, 580], [300, 534]];
  const mi = mir(inn), mo = mir(out);
  const d = `M${pt(out[0])}${seg(out)}L${pt(inn[0])}${seg(inn)}${seg(mi)}L${pt(mo[0])}${seg(mo)}Z`;
  const wb = o.elastic ? 20 : 15;
  let over = F(`M200 ${wy}H400V${wy + wb}H200Z`, shade(hex, -.07)) + S(`M200 ${wy + wb}H400`, shade(hex, -.4), 1.2)
    + sym(S(`M${232 - k + 6} 520Q${(o.ho + 232) / 2 + 4} 700 ${o.ho + 3} ${hem - 4}`, '#fff', 8, '', .05));
  if (!o.elastic) over += [250, 272, 328, 350].map(x => F(`M${x} ${wy - 1}h5v${wb + 3}h-5Z`, shade(hex, -.2))).join('');
  over += sym(seam(`M${o.ho + 1} ${hem - 8}H${o.hi - 1}`, hex));
  if (o.over) over += o.over({ hex, k, wy, hem, o, wb });
  return G(key, [[d, hex]], over, o.extra ? o.extra({ hex, k, wy, hem, o }) : '');
}
const fly = (hex, wy) => S(`M300 ${wy + 15}V478Q300 490 291 484`, thread(hex), 1, '3 2.4', .9);
const crease = (o, hem) => sym(S(`M264 470L${(o.ho + o.hi) / 2} ${hem - 6}`, '#fff', 2.4, '', .16) + S(`M265 470L${(o.ho + o.hi) / 2 + 1} ${hem - 6}`, '#000', 1, '', .14));
const BOTTOMS = [
  { id: 'jeans', name: '直筒牛仔褲', colors: pal(['denimlt', 'denimmid', 'indigo', 'black', 'ivory', 'gray']),
    draw: c => pants('jeans', c, { k: 3, ko: 240, ho: 250, hi: 292, ki: 290,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M244 ${wy + 15}Q270 ${wy + 26} 268 ${wy + 62}`, '#d9a441', 1.1, '3 2.2', .9) + dot(246, wy + 16, 2.1, '#b9803a')) + sym(F('M246 540Q256 560 252 600Q240 580 246 540Z', '#fff', .1)) + dot(300, wy + 7, 3.4, '#b9803a') }) },
  { id: 'wide', name: '寬褲', colors: pal(['beige', 'charcoal', 'black', 'navy', 'olive', 'cream']),
    draw: c => pants('wide', c, { k: 11, ko: 222, ho: 212, hi: 297, ki: 297, ww: 58,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M266 ${wy + 16}Q262 470 262 530`, shade(hex, -.35), 1.2, '', .8) + S(`M280 ${wy + 16}Q280 460 280 500`, shade(hex, -.35), 1, '', .5)) + crease({ ho: 212, hi: 297 }, 826), extra: ({ hex }) => btn(300, 436, hex, 3) }) },
  { id: 'chino', name: '卡其褲', colors: pal(['khaki', 'beige', 'cream', 'navy', 'olive', 'sand']),
    draw: c => pants('chino', c, { k: 2, ko: 242, ho: 254, hi: 292, ki: 290,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M246 ${wy + 15}Q262 ${wy + 38} 255 ${wy + 78}`, thread(hex), 1, '3 2.4', .9)) + sym(S('M262 560L258 700', '#fff', 1.4, '', .12)), extra: ({ hex }) => btn(300, 436, hex, 3) }) },
  { id: 'cargo', name: '工裝褲', colors: pal(['cream', 'olive', 'khaki', 'black', 'charcoal', 'sand']),
    draw: c => pants('cargo', c, { k: 9, ko: 228, ho: 242, hi: 294, ki: 292,
      over: ({ hex, wy }) => fly(hex, wy) + sym(P('M226 560H260V626H226Z', shade(hex, -.04), 1) + P('M226 560H260V578L243 584L226 578Z', shade(hex, -.1), 1) + btn(243, 573, hex, 2.6) + seam('M229 600H257', hex)
        + S(`M244 ${wy + 15}Q262 ${wy + 36} 257 ${wy + 72}`, thread(hex), 1, '3 2.4', .9)), extra: ({ hex }) => btn(300, 436, hex, 3) }) },
  { id: 'pleat', name: '打褶西褲', colors: pal(['charcoal', 'gray', 'black', 'navy', 'brown', 'beige']),
    draw: c => pants('pleat', c, { k: 7, ko: 230, ho: 246, hi: 295, ki: 293, ww: 58,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M262 ${wy + 16}Q256 470 256 520M278 ${wy + 16}Q276 462 276 496`, shade(hex, -.38), 1.2, '', .8) + S(`M246 ${wy + 15}Q250 ${wy + 40} 246 ${wy + 62}`, shade(hex, -.4), 1.4, '', .7)) + crease({ ho: 246, hi: 295 }, 826), extra: ({ hex }) => btn(300, 436, hex, 3) }) },
  { id: 'shorts', name: '短褲', colors: pal(['khaki', 'navy', 'olive', 'denimmid', 'beige', 'gray', 'black']),
    draw: c => pants('shorts', c, { k: 6, hem: 644, ho: 224, hi: 297, ww: 58,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M244 ${wy + 15}Q262 ${wy + 36} 256 ${wy + 70}`, thread(hex), 1, '3 2.4', .9)), extra: ({ hex }) => btn(300, 436, hex, 3) }) },
  { id: 'skirt', name: '百褶裙', colors: pal(['black', 'navy', 'beige', 'burgundy', 'gray', 'forest', 'khaki']),
    draw: c => {
      const hex = c.hex, wy = 428, L = [[243, wy], [234, 500], [222, 580], [212, 652]], R = mir(L);
      const d = `M${pt(L[0])}${seg(L)}Q300 662 ${pt(R[0])}${seg(R)}Z`;
      let pl = '';
      for (let i = -9; i <= 9; i++) pl += `M${300 + i * 5.8} ${wy + 16}L${300 + i * 9.9} 656`;
      return G('skirt', [[d, hex]], F(`M200 ${wy}H400V${wy + 16}H200Z`, shade(hex, -.08)) + S(`M200 ${wy + 16}H400`, shade(hex, -.4), 1.2)
        + S(pl, shade(hex, -.4), 1.1, '', .45)
        + Array.from({ length: 9 }, (_, i) => F(`M${300 + (2 * i - 9) * 5.8} ${wy + 16}L${300 + (2 * i - 8) * 5.8} ${wy + 16}L${300 + (2 * i - 8) * 9.9} 656L${300 + (2 * i - 9) * 9.9} 656Z`, '#fff', .07)).join(''),
      btn(300, 436, hex, 3));
    } },
  { id: 'jogger', name: '慢跑褲', colors: pal(['black', 'gray', 'navy', 'charcoal', 'olive', 'camel']),
    draw: c => pants('jogger', c, { k: 6, ko: 232, ho: 252, hi: 291, ki: 290, elastic: true,
      over: ({ hex, wy }) => hemBandJ(hex, 826) + S(`M286 ${wy + 20}Q283 ${wy + 38} 280 ${wy + 52}M314 ${wy + 20}Q317 ${wy + 38} 320 ${wy + 52}`, '#ece7d8', 2.2) + S(`M246 ${wy + 20}Q252 520 250 700`, '#fff', 2, '', .12)
        + S(Array.from({ length: 16 }, (_, i) => `M${232 + i * 9} ${wy}V${wy + 20}`).join(''), shade(hex, -.3), .8, '', .4) }) },
];
function hemBandJ(hex, hem) {
  return sym(F(`M240 ${hem - 18}H300V${hem + 2}H240Z`, shade(hex, -.14)) + S(`M240 ${hem - 18}H300`, shade(hex, -.4), 1.1) + S(Array.from({ length: 10 }, (_, i) => `M${246 + i * 5} ${hem - 17}V${hem}`).join(''), shade(hex, -.3), .7, '', .45));
}

// ---------- 鞋子 ----------
function shoe(key, c, o) {
  const hex = c.hex, alt = c.alt || '#f3f1ea', t = o.top;
  const pts = o.pts || [[254, t], [253, 842], [241, 858], [239, 872], [250, 881], [285, 881], [296, 872], [294, 850], [291, t]];
  const d = `M${pt(pts[0])}${seg(pts)}Z`;
  const sole = o.sole || alt, sy = o.soleY ?? 866;
  let over = F(`M200 ${sy}H400V900H200Z`, sole) + S(`M200 ${sy}H400`, shade(sole, -.35), 1.2) + F(`M200 ${sy + 12}H400V900H200Z`, '#000', .1);
  if (o.over) over += o.over({ hex, alt, t, sy });
  return G(key, [[d, hex], [mirrorD(d), hex]], over, o.extra ? o.extra({ hex, alt, t }) : '');
}
const laces = (y0, n, col, x0 = 262, x1 = 286) => sym(S(Array.from({ length: n }, (_, i) => `M${x0 + i * .6} ${y0 + i * 8}H${x1 + i * .5}`).join(''), col, 1.6));
const SHOES = [
  { id: 'sneaker', name: '運動鞋', colors: pal(['white.black', 'white.navy', 'black.white', 'gray.white', 'cream.forest', 'sky.white']),
    draw: c => shoe('sneaker', c, { top: 818, soleY: 862, sole: '#f1efe9',
      over: ({ alt }) => laces(826, 4, '#eeeeee') + sym(S('M246 856Q262 846 292 850', alt, 3.2) + F('M240 850Q262 838 296 846L296 862H240Z', alt, .25) + S('M248 872Q268 866 292 870', '#000', 1, '', .12)) }) },
  { id: 'canvas', name: '帆布鞋', colors: pal(['white.black', 'black.white', 'navy.white', 'red.white', 'cream.brown', 'olive.white']),
    draw: c => shoe('canvas', c, { top: 826, soleY: 866, sole: '#f1efe9',
      over: ({ alt }) => sym(F('M236 852Q264 840 296 850V866H236Z', '#f4f1ea') + S('M240 850Q266 840 296 850', '#c9c4b8', 1) + S('M236 870H296', alt, 2.2)) + laces(832, 3, '#f1efe9') }) },
  { id: 'hightop', name: '高筒帆布鞋', colors: pal(['black.white', 'white.black', 'red.white', 'navy.white', 'olive.cream']),
    draw: c => shoe('hightop', c, { top: 786, soleY: 866, sole: '#f1efe9', pts: [[252, 786], [252, 842], [241, 858], [239, 872], [250, 881], [285, 881], [296, 872], [294, 850], [293, 786]],
      over: ({ alt }) => sym(F('M236 852Q264 840 296 850V866H236Z', '#f4f1ea') + S('M240 850Q266 840 296 850', '#c9c4b8', 1) + S('M236 870H296', alt, 2.2) + F('M260 810a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z', alt, .9)) + laces(796, 7, '#f1efe9', 262, 285) + sym(S('M253 786H293', alt, 2)) }) },
  { id: 'loafer', name: '樂福鞋', colors: pal(['black', 'brown', 'tan', 'burgundy', 'navy']),
    draw: c => shoe('loafer', c, { top: 828, soleY: 872, sole: shade(c.hex, -.5),
      over: ({ hex }) => sym(S('M258 842Q272 852 292 842', shade(hex, -.45), 1.6) + P('M254 841H294L294 849H254Z', shade(hex, .06), .9) + S('M262 845H286', shade(hex, -.5), 1) + S('M244 862Q268 852 296 860', shade(hex, .3), 1.3, '', .35)) }) },
  { id: 'chelsea', name: '切爾西靴', colors: pal(['black', 'brown', 'tan', 'burgundy', 'gray']),
    draw: c => shoe('chelsea', c, { top: 774, soleY: 870, sole: '#2a2420', pts: [[252, 774], [252, 842], [241, 858], [239, 872], [250, 881], [285, 881], [296, 872], [294, 850], [293, 774]],
      over: ({ hex }) => sym(F('M252 806H271V836H252Z', shade(hex, -.45)) + S('M252 806H271M252 836H271', shade(hex, -.6), 1) + S('M240 856Q268 846 296 854', shade(hex, .3), 1.3, '', .3)) + sym(P('M258 770H270V782H258Z', shade(hex, -.1), .8)) }) },
  { id: 'workboot', name: '工作靴', colors: pal(['tan', 'brown', 'black', 'camel', 'olive']),
    draw: c => shoe('workboot', c, { top: 790, soleY: 864, sole: '#cdbf9f', pts: [[252, 790], [252, 842], [241, 858], [239, 872], [250, 881], [285, 881], [296, 872], [294, 850], [293, 790]],
      over: ({ hex }) => laces(800, 6, '#ece4cc', 262, 285) + sym(Array.from({ length: 6 }, (_, i) => dot(257, 800 + i * 8, 1.6, '#d8cfb4')).join('') + S('M240 856Q268 846 296 854', shade(hex, .3), 1.3, '', .3) + S(Array.from({ length: 8 }, (_, i) => `M${242 + i * 7} 876V881`).join(''), '#6b5b3c', 2, '', .7)) }) },
];

// ---------- 配件：頸部 ----------
const NECK = [
  { id: 'scarf', name: '圍巾', colors: pal(['burgundy', 'navy', 'camel', 'gray', 'forest', 'cream', 'red.black']),
    draw: c => {
      const hex = c.hex, t1 = 'M274 222L312 226L304 376L262 370Z', t2 = 'M304 228L336 222L346 334L312 340Z', ring = 'M248 198Q300 168 352 198L358 228Q300 254 242 228Z';
      const fr = (x0, x1, y) => S(Array.from({ length: 6 }, (_, i) => `M${x0 + (x1 - x0) * i / 5} ${y}l${-1 + i * .4} 9`).join(''), shade(hex, -.15), 1.6);
      return G('scarf', [[t1, hex], [t2, shade(hex, -.06)], [ring, hex]], c.alt ? S(Array.from({ length: 22 }, (_, i) => `M200 ${170 + i * 12}H400`).join(''), c.alt, 5, '', .9) : '')
        + fr(262, 304, 372) + fr(312, 346, 337)
        + S('M262 238Q290 252 330 240M254 214Q300 238 346 214', shade(hex, -.3), 1.2, '', .55);
    } },
  { id: 'necklace', name: '項鍊', colors: pal(['gold', 'silver', 'black', 'ivory']),
    draw: c => {
      const hex = c.hex, pearl = c.id === 'ivory';
      const chain = pearl ? S('M270 212Q300 280 330 212', '#f4efe2', 4.6, '0.1 5.4') + S('M270 212Q300 280 330 212', '#bdb4a0', 1, '', .5)
        : S('M270 212Q300 280 330 212', c.id === 'black' ? '#1d1d20' : hex, 2.2) + (c.id === 'black' ? '' : S('M270 212Q300 280 330 212', '#fff', .9, '2 3', .6));
      return chain + dot(300, 262, pearl ? 5 : 6, pearl ? '#f4efe2' : hex) + (pearl ? '' : S('M296 258l4-3', '#fff', 1.4, '', .8));
    } },
  { id: 'tie', name: '領帶', colors: pal(['navy.red', 'burgundy', 'black', 'forest', 'navy', 'gray', 'camel']),
    draw: c => {
      const hex = c.hex, blade = 'M292 244L308 244L316 276L326 410L300 436L274 410L284 276Z', knot = 'M289 226H311L315 244H285Z';
      return G('tie', [[blade, hex], [knot, shade(hex, .05)]], (c.alt ? Array.from({ length: 10 }, (_, i) => S(`M260 ${236 + i * 22}L340 ${262 + i * 22}`, c.alt, 5, '', .85)).join('') : '') + S('M300 246V430', shade(hex, -.3), 1, '', .5))
        + S('M285 244H315', shade(hex, -.5), 1.4);
    } },
  { id: 'bow', name: '領結', colors: pal(['black', 'burgundy', 'navy', 'red', 'forest']),
    draw: c => {
      const hex = c.hex;
      return sym(P('M298 228L266 210Q258 226 266 244Z', hex, 1.1) + S('M296 228L272 222M296 230L272 232', shade(hex, -.4), 1, '', .6)) + P('M291 220H309V238H291Z', shade(hex, .08), 1.1);
    } },
];

// ---------- 配件：包包 ----------
const BAG = [
  { id: 'cross', name: '斜背包', colors: pal(['black', 'tan', 'brown', 'olive', 'navy', 'cream']),
    draw: c => {
      const hex = c.hex, strap = 'M256 210L268 206L376 462L362 470Z', body = 'M338 466Q338 462 344 462H388Q396 462 396 468V514Q396 520 390 520H344Q338 520 338 514Z';
      return P(strap, shade(hex, -.05), 1.1) + S('M262 214L368 466', thread(hex), .9, '3 2.4', .8)
        + P(body, hex, 1.2) + P('M338 466H396V492Q367 500 338 492Z', shade(hex, .06), 1.1) + S('M341 470H393', thread(hex), .9, '3 2.4', .85) + dot(367, 494, 3.6, '#cbb36a');
    } },
  { id: 'tote', name: '托特包', colors: pal(['cream', 'tan', 'black', 'olive', 'denimmid', 'burgundy']),
    draw: c => {
      const hex = c.hex, body = 'M326 454H410L416 556H322Z';
      return S('M346 454C338 380 352 300 350 226', shade(hex, -.25), 7) + S('M346 454C338 380 352 300 350 226', hex, 5)
        + S('M392 454C384 390 372 296 360 226', shade(hex, -.25), 7) + S('M392 454C384 390 372 296 360 226', hex, 5)
        + P(body, hex, 1.2) + S('M324 466H412', shade(hex, -.3), 1.2, '', .7) + seam('M327 460H409', hex)
        + P('M344 500H394V536H344Z', shade(hex, -.06), 1) + seam('M347 506H391', hex);
    } },
  { id: 'pack', name: '後背包', colors: pal(['black', 'navy', 'olive', 'sand', 'charcoal', 'rust']),
    draw: c => {
      const hex = c.hex;
      return sym(S('M252 212Q236 284 242 336Q240 400 248 462', edge(hex), 16.4) + S('M252 212Q236 284 242 336Q240 400 248 462', hex, 14.4) + S('M252 212Q236 284 242 336Q240 400 248 462', thread(hex), .9, '3 2.4', .8) + P('M238 454H260V470H238Z', shade(hex, -.08), 1))
        + S('M240 322H360', edge(hex), 6) + S('M240 322H360', hex, 4.4) + P('M290 314H310V330H290Z', shade(hex, .1), 1) + S('M296 322H304', '#222', 1.4);
    } },
  { id: 'fanny', name: '腰包', colors: pal(['black', 'olive', 'tan', 'navy', 'cream']),
    draw: c => {
      const hex = c.hex;
      return P('M221 442Q300 454 379 442V460Q300 472 221 460Z', shade(hex, -.04), 1.1) + P('M258 446Q300 452 342 446Q350 462 346 492Q300 504 254 492Q250 462 258 446Z', hex, 1.2)
        + S('M262 458Q300 466 338 458', shade(hex, -.45), 1.4) + S('M262 458Q300 466 338 458', '#d4d4d4', .8, '1.6 2', .7) + P('M330 458H342V470H330Z', '#b9b9b9', .8) + P('M266 474H300V490H266Z', shade(hex, -.08), 1);
    } },
];

// ---------- 配件：手腕 ----------
const WRIST = [
  { id: 'watch', name: '圓面手錶', colors: pal(['black.silver', 'brown.gold', 'tan.silver', 'navy.silver', 'gray.black']),
    draw: c => {
      const hex = c.hex, cs = c.alt || '#c9ced6';
      return P('M154 466Q172 462 190 466L191 494Q172 498 153 494Z', hex, 1.1) + seam('M156 470Q172 466 188 470', hex)
        + `<circle cx="172" cy="480" r="13" fill="${cs}" stroke="${edge(cs)}" stroke-width="1.2"/><circle cx="172" cy="480" r="10" fill="#f6f4ee" stroke="#00000033" stroke-width=".6"/>`
        + S('M172 480V473M172 480L177 483', '#222', 1.3) + dot(172, 480, 1.1, '#222') + `<rect x="184.5" y="478" width="3" height="4" rx="1" fill="${cs}"/>`;
    } },
  { id: 'smart', name: '智慧錶', colors: pal(['black', 'white', 'sage', 'pink', 'navy']),
    draw: c => {
      const hex = c.hex;
      return P('M155 462Q172 458 189 462L191 496Q172 500 153 496Z', hex, 1.1)
        + `<rect x="160" y="466" width="24" height="28" rx="7" fill="#1b1c20" stroke="#000" stroke-width="1"/><rect x="162.5" y="468.5" width="19" height="23" rx="5" fill="#2a3a4a"/>`
        + S('M166 476H178M166 482H175', '#9fd4ff', 1.6, '', .85) + `<rect x="184" y="474" width="2.6" height="7" rx="1" fill="#555"/>`;
    } },
  { id: 'bangle', name: '手環', colors: pal(['gold', 'silver', 'black', 'tan', 'red']),
    draw: c => {
      const hex = c.hex;
      return [468, 477, 486].map(y => S(`M154 ${y}Q172 ${y + 8} 190 ${y}`, edge(hex), 4.6) + S(`M154 ${y}Q172 ${y + 8} 190 ${y}`, hex, 3.2) + S(`M158 ${y}Q172 ${y + 6} 186 ${y}`, '#fff', 1, '', .5)).join('');
    } },
];

// ---------- 配件：眼鏡 ----------
const lens = (shapeL, fill, o) => `<path d="${shapeL}" fill="${fill}" fill-opacity="${o}"/>`;
const glasses = (c, shapeL, o = {}) => {
  const hex = c.hex, sun = o.sun, fill = sun ? (c.id === 'brown' ? '#3a2616' : '#17181c') : '#bfe3ff', op = sun ? .86 : .2;
  const sh = sym(lens(shapeL, fill, op) + `<path d="${shapeL}" fill="none" stroke="${hex}" stroke-width="${o.w ?? 2.6}" stroke-linejoin="round"/>` + S('M256 108L250 106', hex, 2.2) + (sun ? S('M266 100L276 98', '#fff', 1.6, '', .35) : S('M268 102Q273 99 278 100', '#fff', 1.4, '', .7)));
  return sh + S(o.bridge || 'M293 108Q300 104 307 108', hex, o.w ?? 2.6);
};
const EYES = [
  { id: 'round', name: '圓框眼鏡', colors: pal(['black', 'brown', 'gold', 'silver', 'navy']), draw: c => glasses(c, 'M265 110a14 14 0 1 0 28 0a14 14 0 1 0-28 0Z') },
  { id: 'square', name: '方框眼鏡', colors: pal(['black', 'brown', 'navy', 'gold', 'gray']), draw: c => glasses(c, 'M262 100H294V118Q294 124 288 124H268Q262 124 262 118Z', { w: 3.2 }) },
  { id: 'aviator', name: '飛行員墨鏡', colors: pal(['gold', 'silver', 'black', 'brown']), draw: c => glasses(c, 'M263 99H296Q296 124 280 128Q263 124 263 99Z', { sun: true, w: 1.8, bridge: 'M296 104Q300 100 304 104' }) },
  { id: 'sunround', name: '圓框墨鏡', colors: pal(['black', 'brown', 'gold', 'silver']), draw: c => glasses(c, 'M264 110a15 15 0 1 0 30 0a15 15 0 1 0-30 0Z', { sun: true, w: 2.6 }) },
];

// ---------- 配件：帽子 ----------
const HEAD = [
  { id: 'cap', name: '棒球帽', colors: pal(['olive', 'black', 'navy', 'cream', 'khaki', 'burgundy', 'gray']),
    draw: c => {
      const hex = c.hex;
      return P('M253 98Q250 50 300 42Q350 50 347 98Q300 88 253 98Z', hex, 1.3) + sym(S('M300 44V92M279 48Q270 72 272 92', shade(hex, -.35), 1, '', .7) + seam('M256 96Q300 86 344 96', hex)) + dot(300, 43, 3.2, shade(hex, -.1))
        + P('M256 94Q300 106 344 94Q356 120 300 130Q244 120 256 94Z', shade(hex, -.12), 1.3) + S('M262 106Q300 118 338 106', shade(hex, -.45), 1, '', .5);
    } },
  { id: 'beanie', name: '毛帽', colors: pal(['black', 'charcoal', 'navy', 'burgundy', 'mustard', 'forest', 'cream']),
    draw: c => {
      const hex = c.hex;
      return P('M250 98Q244 36 300 30Q356 36 350 98Z', hex, 1.3) + S(Array.from({ length: 15 }, (_, i) => `M${262 + i * 5} 40V90`).join(''), shade(hex, -.3), .8, '', .3)
        + P('M247 82Q300 96 353 82L355 108Q300 122 245 108Z', shade(hex, -.08), 1.3) + S(Array.from({ length: 19 }, (_, i) => `M${252 + i * 5.6} ${88 + 0}V${113 - 0}`).join(''), shade(hex, -.4), .8, '', .45);
    } },
  { id: 'bucket', name: '漁夫帽', colors: pal(['khaki', 'black', 'navy', 'cream', 'olive', 'denimmid']),
    draw: c => {
      const hex = c.hex;
      return P('M259 94Q256 50 300 44Q344 50 341 94Z', hex, 1.3) + S('M259 82Q300 92 341 82', shade(hex, -.3), 3.4, '', .6)
        + P('M234 90Q300 76 366 90Q394 102 380 112Q300 142 220 112Q206 102 234 90Z', shade(hex, -.06), 1.3) + seam('M226 108Q300 130 374 108', hex) + S('M240 92Q300 82 360 92', '#fff', 1, '', .2);
    } },
  { id: 'beret', name: '貝雷帽', colors: pal(['black', 'burgundy', 'navy', 'camel', 'gray', 'red']),
    draw: c => {
      const hex = c.hex;
      return P('M238 80Q240 42 302 38Q366 38 364 72Q362 94 300 96Q240 100 238 80Z', hex, 1.3) + dot(304, 37, 3, shade(hex, -.12)) + S('M250 84Q300 98 356 80', shade(hex, -.4), 1.2, '', .6) + S('M262 52Q300 44 340 54', '#fff', 2, '', .12);
    } },
  { id: 'straw', name: '草編帽', colors: pal(['sand.black', 'sand.navy', 'cream.burgundy', 'tan.forest', 'black.white']),
    draw: c => {
      const hex = c.hex;
      return P('M186 92Q300 64 414 92Q422 108 300 120Q178 108 186 92Z', hex, 1.3) + P('M255 94Q250 44 300 40Q350 44 345 94Z', hex, 1.3)
        + F('M254 80Q300 90 346 80L347 92Q300 102 253 92Z', c.alt) + S(Array.from({ length: 9 }, (_, i) => `M${196 + i * 26} ${100 + (i % 2)}Q${230 + i * 20} 110 ${300} 112`).join(''), shade(hex, -.3), .8, '', .25);
    } },
];

// ---------- 配件：腰帶（與下身同層級，紮進時才看得到）----------
const buckle = (x, w, h, col) => `<rect x="${x - w / 2}" y="${437 - h / 2}" width="${w}" height="${h}" rx="2" fill="none" stroke="${col}" stroke-width="2.6"/><rect x="${x - w / 2 + 1}" y="${437 - h / 2 + 1}" width="${w - 2}" height="${h - 2}" rx="1.6" fill="none" stroke="#fff" stroke-width=".7" opacity=".5"/>` + S(`M${x - w / 4} 437H${x + w / 2}`, col, 2);
const BELT = [
  { id: 'leather', name: '皮帶', colors: pal(['black', 'brown', 'tan', 'burgundy', 'navy']),
    draw: c => P('M241 430Q300 436 359 430V445Q300 451 241 445Z', c.hex, 1.1) + seam('M243 433Q300 439 357 433', c.hex) + buckle(300, 22, 17, '#c9ced6') + dot(318, 440, 1.4, '#222') },
  { id: 'web', name: '帆布腰帶', colors: pal(['olive.khaki', 'navy.white', 'black.gray', 'khaki.brown', 'red.navy']),
    draw: c => P('M241 431Q300 437 359 431V443Q300 449 241 443Z', c.hex, 1.1) + S('M241 436Q300 442 359 436', c.alt, 2.2, '', .95)
      + `<rect x="288" y="428" width="20" height="18" rx="2" fill="none" stroke="#b9bec6" stroke-width="2.6"/><rect x="292" y="431" width="8" height="12" rx="1.5" fill="none" stroke="#b9bec6" stroke-width="2.2"/>`
      + P('M262 442L282 442L286 470L264 474Z', c.hex, 1) + S('M270 446L272 470', c.alt, 2, '', .9) },
  { id: 'wide', name: '寬版皮帶', colors: pal(['black', 'brown', 'tan', 'camel', 'burgundy']),
    draw: c => P('M240 424Q300 432 360 424V446Q300 454 240 446Z', c.hex, 1.1) + seam('M243 429Q300 437 357 429', c.hex) + seam('M243 441Q300 449 357 441', c.hex)
      + `<rect x="284" y="425" width="32" height="22" rx="3" fill="#d4af37" stroke="#8a6d1c" stroke-width="1.2"/><rect x="289" y="430" width="22" height="12" rx="2" fill="none" stroke="#8a6d1c" stroke-width="1.2"/>` },
];

// ---------- 擴充款式 ----------
const GOLD = '#a8884a', SILV = '#cfd3d6';
const parkaHood = hex => {
  const ring = 'M236 216a64 36 0 1 0 128 0a64 36 0 1 0-128 0ZM268 208a32 17 0 1 0 64 0a32 17 0 1 0-64 0Z', inner = 'M268 208a32 17 0 1 0 64 0a32 17 0 1 0-64 0Z';
  return `<path d="${ring}" fill-rule="evenodd" fill="${hex}" stroke="${edge(hex)}" stroke-width="1.2"/><path d="${ring}" fill-rule="evenodd" fill="url(#gSv)"/>`
    + S(inner, '#e9e3d3', 9) + S(inner, '#bfb7a2', 9, '1 3.2', .8) + S(inner, '#fff', 3, '1 6', .5);
};
const lapel = (hex, open, g, vd, pts) => S('M264 206Q300 188 336 206', shade(hex, -.3), 5.5) + sym(P(poly(...(pts || lapelPts(open, g, vd))), shade(hex, .08), 1.2) + S('M246 242L264 258', shade(hex, -.5), 1.2));

INNER.push(
  { id: 'breton', name: '條紋海軍衫', colors: pal(['white.navy', 'cream.navy', 'white.black', 'white.red', 'sky.navy', 'ivory.forest']),
    draw: (c, cx) => top('breton', c, { sleeve: 'long', k: 9, hem: 530, neck: 'flat', nw: 40, cuffRib: 0, fold: false,
      over: () => Array.from({ length: 17 }, (_, i) => F(`M100 ${232 + i * 20}H500V${241 + i * 20}H100Z`, c.alt)).join(''),
      extra: ({ hex }) => S('M260 207H340', shade(hex, -.3), 3.4) + S('M260 207H340', c.alt, 1.4) }, cx) },
  { id: 'oxford', name: '牛津襯衫', colors: pal(['white', 'sky', 'pink', 'navy', 'sage', 'lightgray']),
    draw: (c, cx) => top('oxford', c, { sleeve: 'long', k: 10, hem: 560, flare: 3, cf: 3, neck: 'v', nd: 36, cuffRib: 12, over: ({ hex }) => knitTex(hex, 236, 560),
      extra: ({ hex }) => S('M278 200Q300 192 322 200', shade(hex, -.28), 4) + flap(hex) + sym(btn(285, 243, hex, 1.7)) + S('M300 243V560', shade(hex, -.3), 1.1, '', .7)
        + chestPocket(hex) + btnCol(300, 256, 540, 7, hex, 3) + sym(btn(160, 478, hex, 2.4)) }, cx) },
  { id: 'mock', name: '高領貼身內搭', colors: pal(['black', 'white', 'charcoal', 'cream', 'navy', 'burgundy']),
    draw: (c, cx) => top('mock', c, { sleeve: 'long', k: 5, hem: 528, neck: 'flat', nw: 23, cuffRib: 8, fold: false,
      extra: ({ hex }) => P('M281 180Q300 174 319 180L323 210Q300 220 277 210Z', hex, 1.2) + S('M279 192Q300 200 321 192', shade(hex, -.28), 1.2, '', .6) }, cx) },
);

MID.push(
  { id: 'qzip', name: '半拉鍊刷毛衫', colors: pal(['gray', 'navy', 'charcoal', 'cream', 'forest', 'burgundy', 'sand']),
    draw: (c, cx) => top('qzip', c, { sleeve: 'long', k: 14, hem: 540, neck: 'flat', nw: 25, rib: 13, cuffRib: 13,
      over: ({ hex }) => S(Array.from({ length: 24 }, (_, i) => `M200 ${240 + i * 13}H400`).join(''), shade(hex, .35), 2.4, '1.2 4.2', .28),
      extra: ({ hex }) => P('M276 178Q300 170 324 178L330 214Q300 228 270 214Z', hex, 1.2) + S('M274 196Q300 206 326 196', shade(hex, -.28), 1.1, '', .55) + zipper(188, 290) }, cx) },
  { id: 'zhoodie', name: '拉鍊連帽外套', colors: pal(['gray', 'black', 'navy', 'forest', 'burgundy', 'cream', 'sage']),
    draw: (c, cx) => top('zhoodie', c, { sleeve: 'long', k: 16, drop: 4, hem: 550, neck: 'v', nd: 24, nw: 28, rib: 14, cuffRib: 14,
      over: ({ hex }) => sym(S('M244 440Q262 448 266 486', shade(hex, -.4), 1.4) + S('M247 443Q264 451 268 488', '#fff', 1, '', .12)),
      extra: ({ hex }) => hoodDown(hex) + zipper(222, 548) }, cx) },
  { id: 'knitpolo', name: '針織 Polo 衫', colors: pal(['navy', 'cream', 'camel', 'forest', 'charcoal', 'burgundy']),
    draw: (c, cx) => top('knitpolo', c, { sleeve: 'long', k: 11, hem: 538, neck: 'v', nd: 42, rib: 12, cuffRib: 12, over: ({ hex }) => knitTex(hex),
      extra: ({ hex }) => S('M276 200Q300 192 324 200', shade(hex, -.28), 4) + flap(hex, shade(hex, .06)) + P('M294 234H306V298H294Z', shade(hex, -.06), 1) + btnCol(300, 250, 284, 3, hex, 2.8) }, cx) },
);

OUTER.push(
  { id: 'biker', name: '騎士皮衣', colors: pal(['black', 'brown', 'burgundy', 'tan', 'charcoal']),
    draw: (c, cx) => outer('biker', c, { k: 12, hem: 498, vd: 70, gap: 26, fold: false, cuffRib: 12, trim: shade(c.hex, -.1),
      over: ({ hex }) => F('M214 240L254 240L218 470L186 470Z', '#fff', .08) + F('M330 300L352 300L346 440L326 440Z', '#fff', .05)
        + F('M200 452H400V466H200Z', shade(hex, -.12)) + S('M200 452H400M200 466H400', shade(hex, -.4), 1) + sym(rect(262, 450, 11, 18, 2, SILV, .8) + S('M236 346L274 336', SILV, 2.2, '1.4 2') + S('M114 462L150 468', SILV, 2, '1.4 2') + P(poly([238, 224], [262, 214], [267, 221], [243, 233]), shade(hex, -.05), 1) + btn(251, 224, hex, 2)),
      extra: ({ hex, open, g, vd, hem }) => lapel(hex, open, g, vd, [[284, 206], [256, 212], [230, 252], [258, 278], [300 - g, 207 + vd]])
        + (open ? '' : S(line([300, 277], [300, hem - 4]), SILV, 2.6) + S(line([300, 277], [300, hem - 4]), '#6e7276', 2.2, '1.4 2.2') + S('M336 252L304 296', SILV, 2.2, '1.4 2')) }, cx) },
  { id: 'parka', name: '派克大衣', colors: pal(['olive', 'black', 'navy', 'sand', 'forest', 'rust']),
    draw: (c, cx) => outer('parka', c, { k: 20, drop: 4, hem: 640, flare: 8, vd: 10, cuffRib: 12, trim: shade(c.hex, -.15), fold: false,
      over: ({ hex }) => sym(flapPocket(hex, 230, 330, 36) + flapPocket(hex, 224, 488, 46)) + S('M214 404Q300 416 386 404', shade(hex, -.45), 2.2, '3 2') + sym(dot(262, 411, 2.4, shade(hex, -.3)))
        + sym(S('M236 520L228 640', shade(hex, -.3), 1.2, '', .4) + S('M262 520L258 640', shade(hex, -.3), 1.2, '', .3)),
      extra: ({ hex, open, hem }) => parkaHood(hex) + (open ? '' : zipper(228, hem - 2) + S(line([314, 232], [314, hem - 2]), shade(hex, -.3), 1, '3 2.4')) }, cx) },
  { id: 'peacoat', name: '雙排釦海軍大衣', colors: pal(['navy', 'black', 'charcoal', 'camel', 'olive', 'burgundy']),
    draw: (c, cx) => outer('peacoat', c, { k: 15, hem: 604, flare: 6, vd: 104, gap: 22, cf: 2, cuffRib: 0, fold: false,
      over: ({ hex, open }) => knitTex(hex, 240, 604) + sym(S('M236 470Q256 474 266 494', shade(hex, -.45), 1.6)) + (open ? '' : F('M300 262L330 272V604H300Z', '#fff', .06) + S('M330 272V604', shade(hex, -.4), 1.2)),
      extra: ({ hex, open, g, vd }) => lapel(hex, open, g, vd) + (open ? sym(btnCol(266, 332, 456, 3, GOLD, 3.2) + btnCol(244, 332, 456, 3, GOLD, 3.2)) : btnCol(282, 336, 456, 3, GOLD, 3.2) + btnCol(318, 336, 456, 3, GOLD, 3.2)) }, cx) },
  { id: 'longcoat', name: '長版羊毛大衣', colors: pal(['camel', 'charcoal', 'black', 'navy', 'gray', 'beige']),
    draw: (c, cx) => outer('longcoat', c, { k: 14, hem: 692, flare: 16, vd: 128, gap: 22, cf: 2, cuffRib: 0, fold: false,
      over: ({ hex }) => knitTex(hex, 240, 692) + sym(flapPocket(hex, 228, 480, 40) + S('M236 336H262', shade(hex, -.5), 2.2) + S('M224 540L214 692', shade(hex, -.3), 1.2, '', .35)),
      extra: ({ hex, open, g, vd }) => lapel(hex, open, g, vd) + (open ? '' : btn(299, 372, hex, 3.6) + btn(299, 430, hex, 3.6) + btn(299, 488, hex, 3.6)) }, cx) },
);

BOTTOMS.push(
  { id: 'widejeans', name: '寬版牛仔褲', colors: pal(['denimlt', 'denimmid', 'indigo', 'black', 'gray', 'ivory']),
    draw: c => pants('widejeans', c, { k: 12, ko: 218, ho: 206, hi: 297, ki: 297, ww: 58,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M244 ${wy + 15}Q270 ${wy + 26} 268 ${wy + 62}`, '#d9a441', 1.1, '3 2.2', .9) + dot(246, wy + 16, 2.1, '#b9803a') + F('M236 540Q248 570 242 620Q230 590 236 540Z', '#fff', .1) + S('M262 600Q256 700 258 780', shade(hex, -.3), 1.2, '', .3)) + dot(300, wy + 7, 3.4, '#b9803a') }) },
  { id: 'flare', name: '喇叭褲', colors: pal(['denimmid', 'indigo', 'black', 'charcoal', 'brown', 'cream']),
    draw: c => pants('flare', c, { k: 3, ko: 244, ho: 214, hi: 297, ki: 288,
      over: ({ hex, wy }) => fly(hex, wy) + sym(S(`M246 ${wy + 15}Q262 ${wy + 38} 255 ${wy + 78}`, thread(hex), 1, '3 2.4', .9) + S('M258 560L252 700', '#fff', 1.4, '', .12) + S('M236 650Q244 740 224 810', shade(hex, -.3), 1.1, '', .3)), extra: ({ hex }) => btn(300, 436, hex, 3) }) },
  { id: 'midi', name: 'A 字中長裙', colors: pal(['black', 'navy', 'camel', 'sage', 'burgundy', 'beige']),
    draw: c => {
      const hex = c.hex, wy = 428, L = [[243, wy], [232, 500], [216, 610], [196, 722]], R = mir(L);
      const d = `M${pt(L[0])}${seg(L)}Q300 736 ${pt(R[0])}${seg(R)}Z`;
      let fl = '';
      for (let i = -4; i <= 4; i++) fl += `M${300 + i * 8} ${wy + 16}L${300 + i * 22} 726`;
      return G('midi', [[d, hex]], F(`M200 ${wy}H400V${wy + 16}H200Z`, shade(hex, -.08)) + S(`M200 ${wy + 16}H400`, shade(hex, -.4), 1.2) + S(fl, shade(hex, -.4), 1.2, '', .22)
        + F('M204 590L250 590L226 730L180 730Z', '#fff', .05) + seam('M200 714H400', hex), btn(300, 436, hex, 3));
    } },
  { id: 'sshorts', name: '運動短褲', colors: pal(['black.white', 'navy.white', 'gray.black', 'forest.white', 'charcoal.sky', 'red.white']),
    draw: c => pants('sshorts', c, { k: 7, hem: 640, ho: 224, hi: 297, ww: 58, elastic: true,
      over: ({ wy }) => sym(S('M247 440Q235 500 232 636', c.alt, 4.5)) + S(`M286 ${wy + 20}Q283 ${wy + 38} 280 ${wy + 52}M314 ${wy + 20}Q317 ${wy + 38} 320 ${wy + 52}`, '#ece7d8', 2.2) }) },
);

SHOES.push(
  { id: 'sandal', name: '涼鞋', colors: pal(['tan', 'black', 'brown', 'cream', 'white', 'navy']),
    draw: c => {
      const hex = c.hex, sole = shade(hex, -.38);
      const st = d => S(d, edge(hex), 6.6) + S(d, hex, 5);
      return sym(P('M246 868Q240 880 252 884Q284 889 297 876L294 866Q270 874 246 868Z', sole, 1.1) + st('M250 850Q272 840 296 848') + st('M252 824Q272 830 294 824')
        + st('M263 868Q270 858 281 860') + dot(293, 826, 2.2, SILV));
    } },
  { id: 'derby', name: '德比鞋', colors: pal(['black', 'brown', 'tan', 'burgundy', 'navy']),
    draw: c => shoe('derby', c, { top: 822, soleY: 870, sole: '#2a2420',
      over: ({ hex }) => laces(832, 4, '#e8e0cc') + sym(P('M254 824H274L271 846H256Z', shade(hex, -.08), .9) + S('M240 852Q268 844 296 850', shade(hex, -.45), 1.3) + S('M244 864Q268 856 296 862', shade(hex, -.4), 1, '2.4 2', .8) + S('M244 860Q268 852 296 858', shade(hex, .3), 1.3, '', .3)) }) },
  { id: 'runner', name: '跑鞋', colors: pal(['gray.mustard', 'white.red', 'black.red', 'navy.sky', 'sage.cream', 'cream.forest']),
    draw: c => shoe('runner', c, { top: 814, soleY: 852, sole: '#f4f2ec',
      over: ({ alt }) => F('M200 874H400V900H200Z', alt, .9) + laces(822, 4, '#f4f2ec') + sym(F('M240 842Q262 830 296 846V852H240Z', alt, .9) + S('M244 836Q262 846 292 842', alt, 2.4) + S('M240 860H296', '#000', 1, '', .15)) }) },
  { id: 'martin', name: '馬丁靴', colors: pal(['black', 'burgundy', 'brown', 'tan', 'forest']),
    draw: c => shoe('martin', c, { top: 782, soleY: 862, sole: '#1e1e1e', pts: [[252, 782], [252, 842], [241, 858], [239, 872], [250, 881], [285, 881], [296, 872], [294, 850], [293, 782]],
      over: ({ hex }) => laces(792, 7, '#e8e0cc', 262, 285) + sym(Array.from({ length: 6 }, (_, i) => dot(257, 792 + i * 8, 1.5, '#cfc6aa')).join('') + S('M240 859H296', '#e2b93b', 1.8, '3 2.2') + S('M243 852Q268 842 296 850', '#e2b93b', 1, '2.4 2', .9) + S('M252 782H293', shade(hex, -.4), 2.2) + S('M240 856Q268 846 296 854', shade(hex, .3), 1.3, '', .3)) }) },
);

NECK.push(
  { id: 'bandana', name: '三角領巾', colors: pal(['red.white', 'navy.white', 'black.white', 'burgundy.cream', 'sky.white', 'forest.cream']),
    draw: c => {
      const hex = c.hex, tri = 'M258 222Q300 240 342 222L306 304Q300 312 294 304Z', ring = 'M250 200Q300 176 350 200L356 224Q300 248 244 224Z', dots = [];
      for (let r = 0; r < 10; r++) for (let x = 246 + (r % 2) * 7; x < 358; x += 14) dots.push(`<circle cx="${x}" cy="${190 + r * 13}" r="1.9" fill="${c.alt}" opacity=".92"/>`);
      return G('bandana', [[tri, hex], [ring, hex]], dots.join('') + S('M300 236V302', shade(hex, -.3), 1, '', .4))
        + S('M262 226Q300 242 338 226', c.alt, 1.2, '3 2.4', .9) + S('M254 214Q300 238 346 214', shade(hex, -.3), 1.2, '', .5);
    } },
  { id: 'chain', name: '粗鍊項鍊', colors: pal(['gold', 'silver', 'black', 'charcoal']),
    draw: c => {
      const hex = c.hex, n = 15;
      let s = '';
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, u = 1 - t, x = u * u * 266 + 2 * t * u * 300 + t * t * 334, y = u * u * 210 + 2 * t * u * 316 + t * t * 210;
        const a = f(Math.atan2(2 * u * 106 - 2 * t * 106, 2 * u * 34 + 2 * t * 34) * 180 / Math.PI), big = i % 2 === 0, rx = big ? 5.6 : 3.4, ry = big ? 3.4 : 2;
        const tr = `transform="rotate(${a} ${f(x)} ${f(y)})"`;
        s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" fill="none" stroke="${edge(hex)}" stroke-width="3.6" ${tr}/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" fill="none" stroke="${hex}" stroke-width="2.2" ${tr}/>`;
      }
      return s;
    } },
);

BAG.push(
  { id: 'messenger', name: '郵差包', colors: pal(['tan', 'black', 'olive', 'brown', 'navy', 'khaki']),
    draw: c => {
      const hex = c.hex, strap = 'M254 211L272 203L384 466L366 475Z', body = 'M328 470Q328 465 334 465H398Q404 465 404 471V530Q404 536 398 536H334Q328 536 328 530Z', flp = 'M328 465H404V506Q366 520 328 506Z';
      return P(strap, shade(hex, -.05), 1.1) + S('M262 213L374 470', thread(hex), .9, '3 2.4', .8) + P(body, hex, 1.2) + P(flp, shade(hex, .06), 1.1) + S('M332 469H400', thread(hex), .9, '3 2.4', .85)
        + P('M343 466H353V510H343Z', shade(hex, -.12), .9) + P('M379 466H389V510H379Z', shade(hex, -.12), .9) + dot(348, 502, 2.6, '#cbb36a') + dot(384, 502, 2.6, '#cbb36a');
    } },
  { id: 'handbag', name: '手提包', colors: pal(['tan', 'black', 'red', 'cream', 'sage', 'pink']),
    draw: c => {
      const hex = c.hex, body = 'M418 500H460L464 540Q464 548 456 548H422Q414 548 414 540Z';
      return S('M424 502C422 468 456 468 454 502', edge(hex), 6) + S('M424 502C422 468 456 468 454 502', hex, 4) + P(body, hex, 1.2) + P('M418 500H460L461 514H417Z', shade(hex, .07), 1) + S('M421 506H457', thread(hex), .9, '3 2.4', .85) + dot(439, 516, 3, '#cbb36a');
    } },
);

WRIST.push(
  { id: 'beads', name: '串珠手鍊', colors: pal(['brown.gold', 'black.silver', 'red.gold', 'sky.white', 'sage.cream', 'navy.gold']),
    draw: c => S('M155 476Q172 490 189 476', '#444', .8)
      + Array.from({ length: 9 }, (_, i) => { const t = i / 8; return dot(155 + 34 * t, 476 + 28 * t * (1 - t), 3.3, i % 3 === 1 ? c.alt : c.hex); }).join('') },
);

EYES.push(
  { id: 'cateye', name: '貓眼框墨鏡', colors: pal(['black', 'brown', 'burgundy', 'white', 'gold']),
    draw: c => glasses(c, 'M258 97Q276 98 294 106Q294 124 277 124Q259 122 258 97Z', { sun: true, w: 2.8 }) },
);

HEAD.push(
  { id: 'newsboy', name: '報童帽', colors: pal(['gray', 'charcoal', 'brown', 'navy', 'camel', 'olive']),
    draw: c => {
      const hex = c.hex;
      return P('M246 98Q232 54 296 42Q364 46 354 98Q300 86 246 98Z', hex, 1.3) + sym(S('M300 44V90M277 47Q267 70 269 92', shade(hex, -.35), 1, '', .7))
        + S(Array.from({ length: 30 }, (_, i) => `M${254 + (i % 10) * 10} ${56 + Math.floor(i / 10) * 11 + (i % 2) * 4}l3 2`).join(''), shade(hex, -.4), 1, '', .3)
        + dot(300, 43, 3, shade(hex, -.1)) + P('M250 90Q300 102 350 90L352 100Q300 114 248 100Z', shade(hex, -.1), 1.2) + P('M258 98Q300 110 342 98Q348 112 300 116Q252 112 258 98Z', shade(hex, -.18), 1.2);
    } },
  { id: 'headphones', name: '頭戴式耳機', colors: pal(['black', 'white', 'sky', 'pink', 'red']),
    draw: c => {
      const hex = c.hex, band = 'M254 114C250 46 276 38 300 38C324 38 350 46 346 114';
      return S(band, edge(hex), 9) + S(band, hex, 7) + S('M262 96C262 62 276 48 300 46', '#fff', 1.5, '', .3)
        + sym(S('M253 112V120', edge(hex), 7) + ell(250, 116, 10, 17, hex, 1.2) + ell(249, 116, 5.6, 10, shade(hex, -.2), 1) + S('M244 104Q249 99 255 102', '#fff', 1.4, '', .4));
    } },
);

BELT.push(
  { id: 'braid', name: '編織皮帶', colors: pal(['tan.brown', 'brown.tan', 'black.charcoal', 'navy.sky', 'olive.khaki']),
    draw: c => {
      const belt = 'M241 430Q300 436 359 430V445Q300 451 241 445Z', hex = c.hex;
      return G('braid', [[belt, hex]], S(Array.from({ length: 26 }, (_, i) => `M${236 + i * 5} 426L${244 + i * 5} 454`).join(''), c.alt, 1.8, '', .85) + S(Array.from({ length: 26 }, (_, i) => `M${244 + i * 5} 426L${236 + i * 5} 454`).join(''), shade(hex, -.3), 1.4, '', .7))
        + buckle(300, 22, 17, '#c9ced6') + dot(318, 440, 1.4, '#222');
    } },
);

// ---------- 目錄 ----------
export const SLOTS = [
  { id: 'bottoms', label: '下身', crop: [180, 410, 240, 440] },
  { id: 'inner', label: '內層', crop: [120, 170, 360, 420] },
  { id: 'mid', label: '中層', crop: [120, 170, 360, 420] },
  { id: 'outer', label: '外套', crop: [110, 160, 380, 440] },
  { id: 'shoes', label: '鞋子', crop: [200, 750, 200, 150] },
  { id: 'neck', label: '頸部', crop: [200, 140, 200, 310] },
  { id: 'bag', label: '包包', crop: [150, 190, 330, 390] },
  { id: 'wrist', label: '手腕', crop: [110, 420, 130, 130] },
  { id: 'eyes', label: '眼鏡', crop: [225, 70, 150, 90] },
  { id: 'head', label: '帽子', crop: [170, 10, 260, 150] },
  { id: 'belt', label: '腰帶', crop: [200, 395, 200, 90] },
];
export const SLOT_IDS = SLOTS.map(s => s.id);
export const CATALOG = { bottoms: BOTTOMS, inner: INNER, mid: MID, outer: OUTER, shoes: SHOES, neck: NECK, bag: BAG, wrist: WRIST, eyes: EYES, head: HEAD, belt: BELT };
export const findItem = (slot, id) => (Object.hasOwn(CATALOG, slot) ? CATALOG[slot].find(i => i.id === id) : undefined);
export const findColor = (item, id) => item?.colors.find(c => c.id === id);

// ---------- 狀態（純函式，不就地修改） ----------
export const emptyLook = () => ({ slots: Object.fromEntries(SLOT_IDS.map(s => [s, null])), tuck: false, open: true });
export const cloneLook = look => ({ slots: Object.fromEntries(SLOT_IDS.map(s => [s, look.slots[s] ? { ...look.slots[s] }: null])), tuck: look.tuck, open: look.open });
// 換款：盡量保留顏色 id，否則用該款第一個顏色
export function wearItem(look, slot, itemId, colorId) {
  const item = findItem(slot, itemId);
  if (!item) return look;
  const prev = look.slots[slot]?.color;
  const color = (colorId && findColor(item, colorId)) ? colorId : (prev && findColor(item, prev)) ? prev : item.colors[0].id;
  const next = cloneLook(look);
  next.slots[slot] = { item: item.id, color };
  return next;
}
export function setColor(look, slot, colorId) {
  const e = look.slots[slot], item = e && findItem(slot, e.item);
  if (!item || !findColor(item, colorId)) return look;
  const next = cloneLook(look);
  next.slots[slot] = { item: e.item, color: colorId };
  return next;
}
export function takeOff(look, slot) { const next = cloneLook(look); next.slots[slot] = null; return next; }
export const undress = () => emptyLook();
export const withToggle = (look, key, value) => ({ ...cloneLook(look), [key]: !!value });

export function entryName(slot, entry) {
  const item = findItem(slot, entry?.item), color = findColor(item, entry?.color);
  if (!item || !color) return '';
  return `${color.name}${/^[A-Za-z]/.test(item.name) ? ' ' : ''}${item.name}`;
}
export function lookName(look) {
  const main = ['outer', 'mid', 'inner', 'bottoms', 'shoes', 'head', 'bag', 'neck', 'eyes', 'wrist', 'belt'].find(s => look.slots[s]);
  if (!main) return '空白搭配';
  const base = entryName(main, look.slots[main]);
  return main !== 'bottoms' && look.slots.bottoms ? `${base} × ${entryName('bottoms', look.slots.bottoms)}` : base;
}
// 外觀相同的搭配有相同的 key（用來去除重複收藏）
export function lookKey(look) {
  const hasTop = look.slots.inner || look.slots.mid;
  return JSON.stringify([SLOT_IDS.map(s => (look.slots[s] ? `${look.slots[s].item}/${look.slots[s].color}` : '')), look.tuck && hasTop && look.slots.bottoms ? 1 : 0, look.open || !look.slots.outer ? 1 : 0]);
}

// ---------- 疊層順序與繪製 ----------
export function layerOrder(look) {
  const mid = look.tuck ? ['inner', 'mid', 'bottoms', 'belt'] : ['bottoms', 'belt', 'inner', 'mid'];
  return ['body', ...mid, 'outer', 'shoes', 'neck', 'bag', 'wrist', 'eyes', 'head'];
}
const SHADOWED = new Set(['mid', 'outer', 'neck', 'bag', 'head']);
function layerInner(look, id) {
  if (id === 'body') return bodyLayer();
  const e = look.slots[id], item = e && findItem(id, e.item), color = findColor(item, e?.color);
  if (!item || !color) return '';
  let s = item.draw(color, { tuck: look.tuck && !!look.slots.bottoms, open: look.open });
  return SHADOWED.has(id) ? `<g filter="url(#fSh)">${s}</g>` : s;
}
export const renderLayers = look => layerOrder(look).map((id, order) => ({ id, order, markup: layerInner(look, id) }));
export function describeLook(look) {
  const names = SLOT_IDS.filter(s => look.slots[s]).map(s => entryName(s, look.slots[s]));
  return names.length ? `人台目前穿著：${names.join('、')}` : '人台目前沒有穿任何衣物';
}
export function renderLook(look, o = {}) {
  const vb = o.viewBox || `0 0 ${VIEW_W} ${VIEW_H}`;
  const a11y = o.hidden ? 'aria-hidden="true"' : `role="img" aria-label="${describeLook(look)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" ${a11y}>${DEFS}`
    + renderLayers(look).map(l => `<g data-layer="${l.id}"${l.id === 'body' && o.ghost ? ' opacity=".4"' : ''}>${l.markup}</g>`).join('') + '</svg>';
}
// 縮圖：同一個 renderer，只穿那一件，viewBox 裁到該部位
export function thumbnail(slot, itemId, colorId, o = {}) {
  const meta = SLOTS.find(s => s.id === slot);
  const look = wearItem(emptyLook(), slot, itemId, colorId);
  look.open = o.open ?? false;
  return renderLook(look, { viewBox: meta.crop.join(' '), ghost: true, hidden: true });
}

// ---------- 靈感穿搭 ----------
const mk = (spec, { tuck = false, open = true } = {}) => {
  let look = emptyLook();
  for (const [slot, [item, color]] of Object.entries(spec)) look = wearItem(look, slot, item, color);
  return { ...look, tuck, open };
};
export const PRESETS = [
  { id: 'demo-0', name: '白色基本 Tee', look: mk({ inner: ['tee', 'white'], bottoms: ['jeans', 'denimmid'], shoes: ['sneaker', 'white.black'] }) },
  { id: 'demo-1', name: '寬版白色大學 Tee', look: mk({ inner: ['college', 'white.navy'], bottoms: ['wide', 'charcoal'], shoes: ['sneaker', 'white.navy'] }) },
  { id: 'demo-2', name: '亞麻白襯衫', look: mk({ inner: ['linen', 'white'], bottoms: ['chino', 'beige'], shoes: ['loafer', 'tan'] }) },
  { id: 'demo-3', name: '灰色連帽上衣', look: mk({ inner: ['tee', 'white'], mid: ['hoodie', 'gray'], bottoms: ['jogger', 'black'], shoes: ['sneaker', 'white.black'] }) },
  { id: 'demo-4', name: '黑邊滾領 Tee', look: mk({ inner: ['ringer', 'white.black'], bottoms: ['jeans', 'indigo'], shoes: ['canvas', 'white.black'] }) },
  { id: 'demo-5', name: '靛藍牛仔外套', look: mk({ inner: ['tee', 'white'], outer: ['denim', 'indigo'], bottoms: ['chino', 'beige'], shoes: ['sneaker', 'white.black'] }) },
  { id: 'demo-6', name: '森林綠針織上衣', look: mk({ inner: ['linen', 'white'], mid: ['knit', 'forest'], bottoms: ['chino', 'khaki'], shoes: ['loafer', 'brown'] }) },
  { id: 'demo-7', name: '卡其工裝外套', look: mk({ inner: ['tee', 'white'], outer: ['chore', 'khaki'], bottoms: ['jeans', 'indigo'], shoes: ['workboot', 'tan'] }) },
  { id: 'demo-8', name: '海軍藍 Tee × 米白工裝褲', look: mk({ inner: ['tee', 'navy'], bottoms: ['cargo', 'cream'], shoes: ['canvas', 'white.black'] }) },
  { id: 'demo-9', name: '淺藍牛仔褲 × 黑色斜背包', look: mk({ inner: ['tee', 'white'], bottoms: ['jeans', 'denimlt'], bag: ['cross', 'black'], shoes: ['sneaker', 'white.black'] }) },
  { id: 'demo-10', name: '炭灰打褶褲 × 橄欖綠棒球帽', look: mk({ inner: ['tee', 'white'], bottoms: ['pleat', 'charcoal'], belt: ['leather', 'black'], head: ['cap', 'olive'], shoes: ['loafer', 'black'] }, { tuck: true }) },
  { id: 'demo-11', name: '橄欖綠襯衫外套 × 米色直筒褲', look: mk({ inner: ['tee', 'white'], outer: ['overshirt', 'olive'], bottoms: ['chino', 'beige'], shoes: ['sneaker', 'white.black'] }) },
  { id: 'demo-12', name: '酒紅條紋橄欖球衫 × 奶油色斜紋褲', look: mk({ inner: ['rugby', 'burgundy.cream'], bottoms: ['chino', 'cream'], shoes: ['canvas', 'white.black'] }) },
  { id: 'demo-13', name: '黑色西裝外套 × 灰色西褲', look: mk({ inner: ['linen', 'white'], outer: ['blazer', 'black'], bottoms: ['pleat', 'gray'], belt: ['leather', 'black'], shoes: ['loafer', 'black'] }, { tuck: true }) },
];

// ---------- 儲存格式驗證 / 遷移 ----------
// 嚴格驗證：未知 slot、款式、顏色一律丟棄，tuck/open 只收布林值；非物件回傳 null
export function sanitizeLook(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const look = emptyLook(), s = raw.slots;
  if (s && typeof s === 'object' && !Array.isArray(s)) {
    for (const slot of SLOT_IDS) {
      const e = Object.hasOwn(s, slot) ? s[slot] : null;
      if (!e || typeof e !== 'object') continue;
      const item = typeof e.item === 'string' ? findItem(slot, e.item) : undefined;
      if (item && typeof e.color === 'string' && findColor(item, e.color)) look.slots[slot] = { item: item.id, color: e.color };
    }
  }
  look.tuck = raw.tuck === true;
  look.open = raw.open !== false;
  return look;
}
// ---------- 分享連結：#look=inner-tee-white,outer-denim-indigo,tuck,shut ----------
// 款式與顏色 id 只含 a-z0-9.，所以用 - 與 , 分隔不會衝突；解碼一律交給 sanitizeLook
export function encodeLook(look) {
  const parts = SLOT_IDS.filter(s => look.slots[s]).map(s => `${s}-${look.slots[s].item}-${look.slots[s].color}`);
  if (look.tuck) parts.push('tuck');
  if (!look.open) parts.push('shut');
  return parts.join(',');
}
export function decodeLook(text) {
  if (typeof text !== 'string' || text.length > 600) return null;
  const raw = { slots: {}, tuck: false, open: true };
  let any = false;
  for (const part of text.split(',')) {
    if (part === 'tuck') { raw.tuck = true; continue; }
    if (part === 'shut') { raw.open = false; continue; }
    const [slot, item, color, ...rest] = part.split('-');
    if (rest.length || !slot || !item || !color || !Object.hasOwn(CATALOG, slot) || Object.hasOwn(raw.slots, slot)) continue;
    raw.slots[slot] = { item, color }; any = true;
  }
  const look = sanitizeLook(raw);
  return any && look && !isEmptyLook(look) ? look : null;
}
export const lookFromHash = hash => {
  const m = /^#?(?:.*&)?look=([^&]*)/.exec(typeof hash === 'string' ? hash : '');
  return m ? decodeLook(m[1]) : null;
};

// ---------- 復原（past 為舊到新的陣列，不就地修改）----------
export const UNDO_LIMIT = 50;
export function pushHistory(past, prev, next, limit = UNDO_LIMIT) {
  if (JSON.stringify(prev) === JSON.stringify(next)) return past;
  return [...past, cloneLook(prev)].slice(-limit);
}
export const popHistory = past => (past.length ? { look: past[past.length - 1], past: past.slice(0, -1) } : null);

export const isEmptyLook = look => SLOT_IDS.every(s => !look.slots[s]);
// 舊版 v1 存的是 'demo-0'..'demo-13'，對應第 N 套靈感
export function migrateV1(ids) {
  const out = [], seen = new Set();
  for (const id of Array.isArray(ids) ? ids : []) {
    const p = typeof id === 'string' ? PRESETS.find(x => x.id === id) : undefined;
    if (!p) continue;
    const key = lookKey(p.look);
    if (seen.has(key)) continue;
    seen.add(key); out.push(cloneLook(p.look));
  }
  return out;
}

// ---------- 隨機搭配（多數用中性色，最多兩個亮色重點）----------
export function randomLook(rng = Math.random) {
  const pick = a => a[Math.min(a.length - 1, Math.floor(rng() * a.length))];
  const chance = { bottoms: 1, inner: .9, mid: .35, outer: .5, shoes: .95, neck: .22, bag: .3, wrist: .3, eyes: .25, head: .25, belt: .35 };
  let look = emptyLook(), accents = 0;
  const roll = slot => {
    const item = pick(CATALOG[slot]);
    const neutral = item.colors.filter(c => c.n), bold = item.colors.filter(c => !c.n);
    const useNeutral = neutral.length && (rng() < .72 || accents >= 2 || !bold.length);
    const color = pick(useNeutral ? neutral : bold.length ? bold : item.colors);
    if (!color.n) accents++;
    look = wearItem(look, slot, item.id, color.id);
  };
  for (const slot of SLOT_IDS) if (slot === 'inner' || rng() < chance[slot]) roll(slot);
  if (!look.slots.inner && !look.slots.mid && !look.slots.outer) roll('inner');
  // 相鄰上衣層避免同色
  const chain = ['inner', 'mid', 'outer'].filter(s => look.slots[s]);
  for (let i = 1; i < chain.length; i++) {
    const a = look.slots[chain[i - 1]], b = look.slots[chain[i]], it = findItem(chain[i], b.item);
    if (a.color === b.color) { const alt = it.colors.find(c => c.id !== a.color); if (alt) look.slots[chain[i]] = { item: b.item, color: alt.id }; }
  }
  look.tuck = rng() < .35;
  look.open = rng() < .7;
  return look;
}

// ---------- 計數 ----------
export const countStyles = () => SLOT_IDS.reduce((n, s) => n + CATALOG[s].length, 0);
export const countColors = () => SLOT_IDS.reduce((n, s) => n + CATALOG[s].reduce((a, i) => a + i.colors.length, 0), 0);
// 每個部位可選「不穿」或任一(款式×顏色)，各部位獨立；不含紮進/敞開切換
export const countCombos = () => SLOT_IDS.reduce((n, s) => n * BigInt(1 + CATALOG[s].reduce((a, i) => a + i.colors.length, 0)), 1n);
// 目前穿著清單：先列衣物（由外到內），再列鞋子與配件
const CLOTH = new Set(['outer', 'mid', 'inner', 'bottoms', 'belt']);
export function wornLayers(look) {
  const order = layerOrder(look).filter(id => id !== 'body' && look.slots[id]).reverse();
  return [...order.filter(id => CLOTH.has(id)), ...order.filter(id => !CLOTH.has(id))]
    .map(slot => ({ slot, label: SLOTS.find(s => s.id === slot).label, name: entryName(slot, look.slots[slot]) }));
}
