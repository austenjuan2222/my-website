// 布丁龍桌寵的純函式：判斷「叫它跳舞」、算出每個時間點的舞步姿勢（可在 node 測）
export const DANCE_SECONDS = 6;

export function isDanceRequest(q) {
  const s = String(q || '').toLowerCase();
  return /跳.{0,3}舞|來跳|扭一扭|搖擺一下/.test(s) || /(^|[^a-z])danc(e|ing)([^a-z]|$)/.test(s);
}

const TAU = Math.PI * 2;
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// t：開始跳舞後的秒數。回傳 y（跳高）、spin（轉圈弧度）、tilt（左右歪）、armL/armR（手擺角度）、squash（落地壓扁比例）
export function dancePose(t, reduce) {
  const k = Math.min(Math.max(t, 0), DANCE_SECONDS);
  const env = Math.pow(Math.sin(Math.PI * k / DANCE_SECONDS), 2);   // 頭尾為 0，中段最大
  const beat = k * 2;                                               // 每秒兩拍
  if (reduce) {
    const sway = env * Math.sin(TAU * k * 0.5) * 0.12;
    return { y: 0, spin: 0, tilt: sway, armL: sway * 2, armR: -sway * 2, squash: 1 };
  }
  const hop = Math.abs(Math.sin(Math.PI * beat));
  const y = env * hop * 0.38;
  const spin = TAU * smooth((k - 2.2) / 1.6);                       // 2.2～3.8 秒轉一整圈
  const tilt = env * Math.sin(Math.PI * beat) * 0.22;
  const wave = Math.sin(TAU * k * 1.5);
  return {
    y,
    spin,
    tilt,
    armL: env * (0.9 + 0.7 * wave),
    armR: env * (0.9 - 0.7 * wave),
    squash: 1 - env * (1 - hop) * 0.14,
  };
}
