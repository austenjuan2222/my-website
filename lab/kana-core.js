// 五十音練習（KANA DOJO）純邏輯：假名表、選項產生、加權抽題、熟練度。沒有 DOM。

const BASE = [
  ['a', 'あいうえお', 'アイウエオ', ['a', 'i', 'u', 'e', 'o']],
  ['k', 'かきくけこ', 'カキクケコ', ['ka', 'ki', 'ku', 'ke', 'ko']],
  ['s', 'さしすせそ', 'サシスセソ', ['sa', 'shi', 'su', 'se', 'so']],
  ['t', 'たちつてと', 'タチツテト', ['ta', 'chi', 'tsu', 'te', 'to']],
  ['n', 'なにぬねの', 'ナニヌネノ', ['na', 'ni', 'nu', 'ne', 'no']],
  ['h', 'はひふへほ', 'ハヒフヘホ', ['ha', 'hi', 'fu', 'he', 'ho']],
  ['m', 'まみむめも', 'マミムメモ', ['ma', 'mi', 'mu', 'me', 'mo']],
  ['y', 'やゆよ', 'ヤユヨ', ['ya', 'yu', 'yo']],
  ['r', 'らりるれろ', 'ラリルレロ', ['ra', 'ri', 'ru', 're', 'ro']],
  ['w', 'わをん', 'ワヲン', ['wa', 'wo', 'n']],
  ['g', 'がぎぐげご', 'ガギグゲゴ', ['ga', 'gi', 'gu', 'ge', 'go'], true],
  ['z', 'ざじずぜぞ', 'ザジズゼゾ', ['za', 'ji', 'zu', 'ze', 'zo'], true],
  ['d', 'だぢづでど', 'ダヂヅデド', ['da', 'ji', 'zu', 'de', 'do'], true],
  ['b', 'ばびぶべぼ', 'バビブベボ', ['ba', 'bi', 'bu', 'be', 'bo'], true],
  ['p', 'ぱぴぷぺぽ', 'パピプペポ', ['pa', 'pi', 'pu', 'pe', 'po'], true],
];

export const ROWS = BASE.map(([id, , , , voiced]) => ({ id, voiced: !!voiced, label: id === 'a' ? 'あ行' : `${BASE.find((b) => b[0] === id)[1][0]}行` }));

export const KANA = BASE.flatMap(([row, h, k, r, voiced]) => [...h].map((ch, i) => ({ id: `${row}${i}`, row, h: ch, k: k[i], r: r[i], voiced: !!voiced })));

// 同一個讀音可以有幾種羅馬字寫法
const ALIASES = { shi: ['si'], chi: ['ti'], tsu: ['tu'], fu: ['hu'], ji: ['zi', 'di'], zu: ['du'], wo: ['o'], n: ['nn'] };
export function accepts(r, input) {
  const s = String(input || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  return s === r || (ALIASES[r] || []).includes(s);
}

export function pool(rows, script) {
  const set = new Set(rows);
  const list = KANA.filter((k) => set.has(k.row));
  if (script === 'mix') return list.flatMap((k) => [{ ...k, sid: `h-${k.id}`, ch: k.h, script: 'h' }, { ...k, sid: `k-${k.id}`, ch: k.k, script: 'k' }]);
  return list.map((k) => ({ ...k, sid: `${script}-${k.id}`, ch: script === 'k' ? k.k : k.h, script }));
}

// 熟練度：0（沒學過／常錯）到 4（很熟）
export function grade(stats, sid, ok) {
  const cur = stats[sid] || { box: 0, seen: 0, miss: 0 };
  const next = { box: ok ? Math.min(4, cur.box + 1) : 0, seen: cur.seen + 1, miss: cur.miss + (ok ? 0 : 1) };
  return { ...stats, [sid]: next };
}

// 加權抽題：越不熟越常出現；不連續出同一題
export function pickNext(list, stats, last, rng = Math.random) {
  const cand = list.length > 1 ? list.filter((x) => x.sid !== last) : list;
  const w = cand.map((x) => [16, 8, 4, 2, 1][(stats[x.sid] || { box: 0 }).box]);
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cand.length; i++) { r -= w[i]; if (r < 0) return cand[i]; }
  return cand[cand.length - 1];
}

// 四個選項：正確答案＋三個讀音不同的干擾項（優先挑同一行或同母音，比較有挑戰）
export function choices(item, rng = Math.random) {
  const vowel = item.r.slice(-1);
  const others = [...new Set(KANA.map((k) => k.r))].filter((r) => r !== item.r);
  const near = others.filter((r) => r.slice(-1) === vowel || r[0] === item.r[0]);
  const far = others.filter((r) => !near.includes(r));
  const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const picked = [...shuffle(near).slice(0, 2), ...shuffle(far)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
  return shuffle([item.r, ...picked]);
}

export function mastery(list, stats) {
  if (!list.length) return 0;
  return list.reduce((s, x) => s + (stats[x.sid]?.box || 0), 0) / (list.length * 4);
}
