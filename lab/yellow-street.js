// 原音的第一個重拍在 136 ms。以音軌時間查表，跳幀或暫時切換分頁不會累積拍差。
export const STREET_SECONDS = 31.7;
const BPM = 121;
const first = .136;
const rad = Math.PI / 180;
const unit = v => Math.max(0, Math.min(1, v));
const smooth = v => unit(v) ** 2 * (3 - 2 * unit(v));
const mix = (a,b,t) => a + (b-a)*t;

// 手肘和掌心在軀幹座標中的位置。左右手各自往外為正 x，朝鏡頭為正 z。
// 交叉手分前後兩層，避免兩隻手掌穿在一起。
const arms = {
  rest: [139,352,56, 68,320,131],
  down: [148,342,10, 164,254,28],
  back: [152,352,-48, 160,286,-100],
  pull: [169,394,19, 105,400,113],
  front: [113,365,94, 36,401,161],
  cross: [91,389,124, -39,489,168],
  under: [89,373,92, -41,475,128],
  chin: [142,398,81, 80,476,121],
  frame: [183,437,34, 118,524,62],
  pop: [193,427,31, 136,501,107],
  lift: [156,486,37, 166,572,83],
  wing: [180,419,23, 253,397,42],
  reach: [176,456,25, 244,508,57],
  sweep: [168,381,59, 212,312,112],
  cover: [148,471,87, 18,535,129],
  point: [78,391,116, 42,405,222],
  tuck: [110,333,82, 14,314,166],
  pump: [146,396,78, 76,438,149],
  drive: [151,375,94, 113,456,168],
};

// 腳踝相對站姿的側移、抬高、前後距離與腳尖角度。
const stand = [0,0,0,0], wide = [52,0,0,0], low = [73,0,0,0];
const inStep = [-25,0,12,0], lead = [12,0,59,0], trail = [19,0,-64,0];
const heel = [34,75,-93,25], knee = [-8,81,79,-25], kick = [16,68,142,-34];
const hop = [18,23,24,-12], sideKick = [104,36,37,-18], tap = [-14,23,12,10];

// 關鍵姿勢依序為拍數、畫面左手／右手、左腳／右腳、重心、下蹲、側傾、轉向、前傾和離地高度。
// 開頭和最後一段重複交叉手、手掌打開框臉。用半拍停頓留出每次重擊。
const hook = [
  [0, 'front','pull', stand,wide, 8,12,0,5,3],
  [.27, 'cross','under', wide,wide, 30,40,6,8,3],
  [.63, 'cross','under', wide,wide, 37,32,5,7,1],
  [.94, 'front','front', hop,stand, 12,5,1,0,4],
  [1.32, 'under','cross', low,wide, -33,43,-6,-9,4],
  [1.65, 'under','cross', low,wide, -34,32,-4,-8,2],
  [1.93, 'chin','chin', wide,tap, -4,8,1,0,-3],
  [2.23, 'frame','frame', wide,wide, 32,40,5,9,0],
  [2.62, 'pop','frame', wide,wide, 35,27,6,12,2],
  [2.96, 'pop','pop', hop,stand, 2,4,0,0,3,10],
  [3.28, 'frame','pop', low,wide, -36,37,-6,-11,0],
  [3.66, 'frame','frame', low,wide, -30,22,-4,-8,2],
  [3.82, 'pull','pull', wide,tap, 1,6,0,0,5],
];
// 向前跑，腳跟向後勾，接斜伸手、遮臉、開合跳，最後俯身張臂。
const run = [
  [0, 'sweep','pull', stand,trail, -13,17,-4,-16,9],
  [.35, 'drive','back', heel,inStep, 34,6,4,17,12,10],
  [.78, 'pump','wing', heel,inStep, 39,21,6,20,17],
  [1, 'tuck','down', tap,stand, 7,34,1,0,11],
  [1.34, 'wing','drive', inStep,heel, -33,3,-6,-18,12,12],
  [1.74, 'back','pump', inStep,heel, -38,19,-8,-21,17],
  [2, 'down','tuck', stand,tap, -7,33,0,0,11],
  [2.34, 'drive','sweep', heel,inStep, 36,4,5,15,12,11],
  [2.67, 'pump','wing', heel,inStep, 38,21,8,17,14],
  [3, 'tuck','down', stand,stand, 8,28,1,0,8],
  [3.38, 'sweep','drive', inStep,heel, -30,5,-5,-15,11,17],
  [3.73, 'down','front', hop,knee, -16,9,0,-4,10,13],
  [4, 'tuck','tuck', wide,wide, 0,39,0,6,16],
  [4.33, 'reach','cover', sideKick,wide, 33,17,9,16,15],
  [4.66, 'reach','cover', low,wide, 29,29,8,15,18],
  [5, 'down','tuck', stand,hop, -7,25,-2,2,10],
  [5.37, 'cover','reach', wide,sideKick, -33,15,-10,-16,14],
  [5.7, 'cover','wing', wide,low, -29,24,-8,-13,19],
  [6, 'down','down', stand,stand, 0,19,0,0,12],
  [6.33, 'wing','wing', wide,wide, 0,14,0,0,32,16],
  [6.57, 'wing','wing', low,low, 0,50,0,0,44],
  [6.87, 'sweep','sweep', wide,wide, 0,37,0,0,28],
  [7.1, 'back','back', wide,wide, 0,6,-2,-6,-5],
  [7.52, 'pull','front', tap,stand, 18,13,5,7,4],
];
// 轉向出拳，跟著肩線把手臂橫掃到另一側。
const sweep = [
  [0, 'pump','pull', wide,stand, -18,16,-3,24,2],
  [.3, 'point','front', wide,wide, 12,14,-2,48,4],
  [.66, 'point','under', wide,wide, 29,24,0,38,1],
  [1, 'point','under', wide,wide, 10,14,2,8,1],
  [1.52, 'point','under', wide,wide, -24,20,3,-34,5],
  [2, 'point','under', wide,wide, -35,31,4,-57,7],
  [2.42, 'wing','front', wide,wide, -23,23,2,-32,-2],
  [2.7, 'lift','sweep', stand,knee, -28,4,-8,-11,-6],
  [3.18, 'reach','down', stand,lead, -25,9,-5,5,0],
  [3.64, 'back','back', wide,wide, 0,5,0,2,-8],
  [4, 'down','down', wide,wide, 7,13,-2,0,-2],
  [4.39, 'back','back', hop,hop, 0,4,0,0,-6,27],
  [4.75, 'down','down', inStep,inStep, 0,28,0,0,6],
  [5.06, 'pull','pull', wide,wide, 0,38,0,0,3],
  [5.44, 'pop','frame', wide,wide, 27,20,5,10,0,9],
  [5.83, 'frame','frame', wide,wide, 32,37,5,11,2],
  [6.22, 'pop','pop', stand,hop, -8,7,0,0,4,10],
  [6.55, 'frame','pop', wide,wide, -31,35,-6,-9,1],
  [6.96, 'frame','frame', wide,wide, -27,26,-3,-8,3],
  [7.36, 'pop','pop', hop,hop, 0,7,0,0,6,19],
  [7.7, 'down','tuck', stand,stand, -9,24,-2,-4,10],
];
// 側身跑跳，支撐腳交替，另一腳先後勾再踢出。
const kicks = [];
for (let i=0; i<3; i++) {
  const swap = i === 1;
  const stride = (b, l, r, a, c, hip, ...body) => {
    kicks.push(swap ? [2*i+b,r,l,c,a,-hip,...body] : [2*i+b,l,r,a,c,hip,...body]);
  };
  stride(0, 'back','lift', kick,trail, 14,6,3,-54,-7,19);
  stride(.38, 'back','sweep', lead,trail, -16,32,2,-64,13);
  stride(.8, 'drive','back', inStep,heel, -27,7,0,-59,1,15);
  stride(1.16, 'lift','down', trail,kick, -12,5,2,-49,-9,8);
  stride(1.52, 'sweep','back', trail,lead, 20,20,0,-45,3);
  stride(1.82, 'back','drive', heel,stand, 26,9,-2,-50,5,12);
}
kicks.push(
  [6, 'reach','down', sideKick,wide, 15,24,8,-12,14],
  [6.36, 'lift','tuck', low,wide, 29,43,13,-3,16],
  [6.9, 'sweep','front', wide,wide, -21,34,9,14,14],
  [7.32, 'front','down', stand,lead, -28,29,-4,-12,18],
  [7.69, 'pull','pull', stand,stand, 0,18,0,0,4],
);
const lunge = [
  [0, 'lift','lift', wide,wide, 0,9,0,0,-5,14],
  [.5, 'lift','reach', wide,wide, -26,17,8,-14,-8],
  [1, 'sweep','tuck', wide,wide, -42,54,15,-16,22],
  [1.51, 'pump','wing', inStep,heel, -31,15,8,12,21,8],
  [2, 'point','reach', lead,trail, -26,16,10,-7,25],
  [2.5, 'drive','back', heel,inStep, 21,22,9,9,24],
  [3, 'tuck','down', wide,wide, 31,53,-10,16,20],
  [3.45, 'pull','reach', stand,knee, -18,14,-7,-24,9,15],
  [4, 'cover','reach', stand,lead, -25,20,-9,-29,14],
  [4.45, 'chin','pop', tap,stand, 19,23,7,22,9],
  [4.9, 'pull','pump', kick,trail, 18,4,2,-42,-3,8],
  [5.4, 'back','drive', lead,heel, -34,18,3,-43,12],
  [5.9, 'tuck','front', wide,wide, -35,40,9,14,14],
  [6.34, 'lift','tuck', wide,low, 25,27,-11,-4,9],
  [6.78, 'lift','down', wide,wide, 38,17,-9,-7,1],
  [7.24, 'wing','pull', hop,wide, 20,8,0,5,6,19],
  [7.68, 'pull','pull', wide,wide, 0,23,0,0,7],
];

const keys = [];
function phrase(start, section) {
  for (const [beat,...rest] of section) keys.push([start+beat,...rest]);
}
phrase(-first * BPM/60, [[0,'rest','rest',stand,stand,0,0,0,0,0]]);
phrase(0,hook);
phrase(4,hook.slice(0,-1));
phrase(8,run);
phrase(16,sweep);
phrase(24,run.slice(0,-1));
phrase(32,kicks);
phrase(40,lunge);
phrase(48,hook);
phrase(52,hook.slice(0,-1));
phrase(56,run.slice(0,-2));
phrase(63, [
  [0,'wing','wing',low,low,0,49,0,0,46],
  [.28,'sweep','sweep',wide,wide,0,33,0,0,25],
]);
const last = (STREET_SECONDS - first) * BPM/60;
phrase(last, [[0,'rest','rest',stand,stand,0,0,0,0,0]]);

export function streetSteps(t) {
  const beat = (Math.max(0, Math.min(t, STREET_SECONDS)) - first) * BPM/60;
  const next = keys.findIndex(k => k[0] > beat);
  const i = next === -1 ? keys.length-1 : Math.max(1,next);
  const a = keys[i-1], b = keys[i];
  const phase = (beat - a[0]) / (b[0] - a[0]);
  const k = smooth(phase);
  const value = j => mix(a[j] || 0,b[j] || 0,k);
  const vector = (from,to,w) => from.map((x,j) => mix(x,to[j],w));
  // 手掌略慢於肩膀，落地壓低，重拍後回彈。
  const swing = smooth(phase - .06 * Math.sin(Math.PI * phase));
  const weight = smooth(t / .3) * smooth((STREET_SECONDS - t) / .25);
  const pulse = Math.sin(beat * 2 * Math.PI) * weight;
  const pitch = value(9)*rad;
  return {
    arms: [1,2].map(j => vector(arms[a[j]],arms[b[j]],swing)),
    feet: [3,4].map(j => {
      const [out,up,forward,angle] = vector(a[j],b[j],k);
      return {out,up,forward,angle:angle*rad,lift:unit(up/76)};
    }),
    hip:value(5), height:-value(6), lean:value(7)*rad, turn:value(8)*rad,
    pitch, rise:value(10), stretch:1 + .012*pulse,
    glance:-value(8)*rad*.37, nod:.065*pulse + pitch*.38,
    smile:weight*(.54+.27*Math.cos(Math.PI*beat/2)-.23*pitch),
    hold:0, open:0, groove:0, hands:0,
  };
}
