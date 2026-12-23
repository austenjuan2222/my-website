// 原音的第一個重拍在 136 ms。以音軌時間查表，跳幀或暫時切換分頁不會累積拍差。
export const STREET_SECONDS = 31.7;
const BPM = 121;
const first = .136;
const rad = Math.PI / 180;
const unit = v => Math.max(0, Math.min(1, v));
const smooth = v => unit(v) ** 2 * (3 - 2 * unit(v));
const mix = (a,b,t) => a + (b-a)*t;

// 手肘和掌心在軀幹座標中的位置。左右手各自往外為正 x，朝鏡頭為正 z。
// 部分姿勢另指定指尖相對外側的角度、翻腕角度（度）、張指比例。
const arms = {
  rest: [139,352,56, 68,320,131],
  down: [148,342,10, 164,254,28],
  back: [152,352,-48, 160,286,-100],
  pull: [169,394,19, 105,400,113],
  front: [113,365,94, 36,401,161],
  cross: [89,357,121, -47,493,182, 132,13,.47],
  lowCross: [84,356,81, -51,490,135, 137,13,.5],
  slide: [109,343,91, -43,414,146, 171,64,.55],
  roll: [121,373,110, -17,468,191, 155,54,.55],
  backX: [94,348,92, -57,466,144, 141,12,.55],
  highX: [84,365,140, -47,511,205, 132,20,.62],
  release: [115,352,86, -14,434,133, 149,20,.6],
  leadHand: [115,386,126, 12,516,206, 119,39,.84],
  peel: [121,377,106, 15,500,171, 118,45,.8],
  flick: [156,417,69, 79,519,123, 124,44,.87],
  fan: [187,444,43, 117,539,82, 124,3,1],
  level: [185,423,35, 122,509,89, 157,49,1],
  windup: [194,455,16, 154,567,34, 109,18,.88],
  draw: [176,433,-68, 153,547,-94, 105,29,.84],
  guard: [184,452,-53, 165,558,-59, 108,24,.86],
  through: [124,406,114, 93,467,230, 72,11,1],
  under: [89,373,92, -41,475,128],
  chin: [142,398,81, 80,476,121],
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
  line: [188,439,18, 279,455,18, 4,64,.35],
  diagonal: [184,448,22, 278,477,27, 8,62,.32],
  mask: [135,408,87, 28,482,148, 177,9,.79],
  bent: [175,379,-15, 146,314,71, -83,32,.49],
  pushBack: [165,447,-14, 202,449,-51, 18,43,.48],
  spread: [188,437,-23, 256,404,0, -35,68,.56],
  bowLeft: [191,448,-27, 279,442,-40, -5,72,.55],
  bowRight: [190,431,-10, 268,404,5, -14,70,.52],
};

// 腳踝相對站姿的側移、抬高、前後距離與腳尖角度。
const stand = [0,0,0,0], wide = [52,0,0,0], low = [73,0,0,0];
const inStep = [-25,0,12,0], lead = [12,0,59,0], trail = [19,0,-64,0];
const heel = [34,75,-93,25], knee = [-8,81,79,-25], kick = [16,68,142,-34];
const hop = [18,23,24,-12], sideKick = [104,36,37,-18], tap = [-14,23,12,10];

// 關鍵姿勢依序為拍數、畫面左手／右手、左腳／右腳、重心、下蹲、側傾、轉向、前傾和離地高度。
// 兩手為 null 的段落只記錄軀幹與腳步，手臂由下方的半拍節奏獨立控制。
const hook = [
  [0, 'release','front', stand,wide, 17,19,2,2,1],
  [.16, 'cross','lowCross', low,wide, 46,52,5,2,2],
  [.38, 'cross','lowCross', low,wide, 39,47,4,0,0],
  [.65, 'slide','roll', wide,wide, -1,9,1,0,0],
  [.95, 'backX','highX', wide,low, -43,49,-5,-2,2],
  [1.37, 'backX','highX', wide,low, -37,39,-5,-3,0],
  [1.5, 'release','leadHand', wide,wide, -18,25,-2,-1,-1],
  [1.64, 'peel','flick', wide,wide, 0,16,1,0,0],
  [1.78, 'fan','level', wide,wide, 21,37,4,2,-1],
  [1.96, null,null, low,wide, 36,44,6,3,-5],
  [2.36, null,null, low,wide, 43,54,5,8,6],
  [2.48, null,null, low,wide, 39,48,4,9,9],
  [2.69, null,null, wide,wide, 13,26,2,4,1],
  [2.9, null,null, wide,wide, -12,16,-2,-2,-5],
  [3.28, null,null, wide,low, -42,54,-5,-8,6],
  [3.41, null,null, wide,low, -40,48,-4,-9,9],
  [3.62, null,null, wide,low, -29,32,-4,-4,1],
  [3.8, 'pull','pull', wide,tap, 1,9,0,0,2],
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
  [3.95, 'down','down', wide,wide, 12,46,1,2,20],
  [4.09, 'sweep','pull', wide,wide, 23,33,-1,3,21],
  [4.22, 'line','mask', wide,low, 42,30,-6,6,22],
  [4.41, 'diagonal','mask', wide,low, 47,34,-6,6,26],
  [4.68, 'line','mask', wide,low, 39,34,-5,3,26],
  [4.95, 'down','down', wide,wide, -3,41,1,-1,22],
  [5.22, 'pushBack','bent', low,wide, -37,31,5,-4,43],
  [5.46, 'pushBack','spread', low,wide, -39,33,6,-4,48],
  [5.85, 'down','bent', low,wide, -12,40,2,-4,43],
  [6.1, 'spread','spread', wide,wide, 6,38,-2,1,50],
  [6.26, 'bowLeft','bowRight', low,low, 5,43,-3,2,62],
  [6.54, 'bowLeft','bowRight', low,low, 4,47,-3,2,65],
  [6.67, 'bowRight','spread', low,low, 2,50,-1,1,63],
  [6.84, 'sweep','sweep', wide,wide, 4,35,0,0,36],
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
  [5.4, null,null, wide,wide, 27,20,5,6,-5,9],
  [5.78, null,null, wide,wide, 32,37,5,8,6],
  [5.91, null,null, wide,wide, 27,43,4,9,9],
  [6.11, null,null, wide,wide, 11,17,1,4,1],
  [6.32, null,null, stand,hop, -8,10,-1,-2,-5,10],
  [6.72, null,null, wide,wide, -31,35,-6,-8,6],
  [6.84, null,null, wide,wide, -29,41,-4,-9,9],
  [7.12, null,null, wide,wide, -27,26,-3,-5,1],
  [7.36, 'fan','fan', hop,hop, 0,7,0,0,6,19],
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

// 每半拍換手，四下約一秒。共用同一條音軌時間軸，保留原來的步伐和重心。
const armKeys = keys.filter(key => key[1] !== null);
for (const start of [2.1, 6.1, 21.55, 50.1, 54.1]) {
  armKeys.push([start-.24, 'windup','guard']);
  for (let i=0; i<4; i++) {
    const beat = start + i*.5;
    armKeys.push(i%2 ? [beat,'draw','through'] : [beat,'through','draw']);
  }
}
armKeys.sort((a,b) => a[0]-b[0]);

function segment(track, beat) {
  const next = track.findIndex(k => k[0] > beat);
  const i = next === -1 ? track.length-1 : Math.max(1,next);
  const a = track[i-1], b = track[i];
  return [a,b,(beat-a[0])/(b[0]-a[0])];
}

export function streetSteps(t) {
  const beat = (Math.max(0, Math.min(t, STREET_SECONDS)) - first) * BPM/60;
  const [a,b,phase] = segment(keys,beat);
  const [armA,armB,armPhase] = segment(armKeys,beat);
  const k = smooth(phase);
  const value = j => mix(a[j] || 0,b[j] || 0,k);
  const vector = (from,to,w) => from.map((x,j) => mix(x,to[j],w));
  // 手掌略慢於肩膀，落地壓低，重拍後回彈。
  const swing = smooth(armPhase - .06 * Math.sin(Math.PI * armPhase));
  const weight = smooth(t / .3) * smooth((STREET_SECONDS - t) / .25);
  const pulse = Math.sin(beat * 2 * Math.PI) * weight;
  const pitch = value(9)*rad;
  return {
    arms: [1,2].map(j => {
      const from = arms[armA[j]], to = arms[armB[j]];
      // 進出指定的手勢時逐漸交由前臂帶動，避免手腕突然翻面。
      if (from.length === 6 && to.length === 6) return vector(from,to,swing);
      const pos = vector(from.slice(0,6),to,swing);
      // 換手時手肘向外、手掌沿弧線經過耳旁，前後手保持相反方向。
      if ((from === arms.draw && to === arms.through) || (from === arms.through && to === arms.draw)) {
        const arc = 4*swing*(1-swing);
        pos[0] += 38*arc;
        pos[3] += 22*arc;
        pos[4] += 42*arc;
      }
      const start = from.length > 6, end = to.length > 6;
      const wrist = vector((start ? from : to).slice(6), (end ? to : from).slice(6), swing);
      return [...pos, ...wrist, mix(Number(start),Number(end),swing)];
    }),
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
