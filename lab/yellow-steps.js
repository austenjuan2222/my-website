// 一拍半秒。第 1 段雙手抱頭、肩膀反向帶動，接著張臂踏步轉圈，最後再抱頭定拍。
export const BUDDY_SECONDS = 8;
const pi = Math.PI;
function ease(t) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

export function steps({ time = 0, danceTime = -1, reduce = false, lookX = 0, lookY = 0 }) {
  const beat = Math.max(0, Math.min(16, danceTime * 2));
  const gate = (start, end) => ease((beat - start) / (end - start));
  const dancing = gate(0, 1) - gate(15, 16);
  const swing = Math.sin(pi * (beat - .2));
  const pulse = Math.sin(2 * pi * beat);
  const breath = reduce ? 0 : Math.sin(time * 2.15) * (1 - dancing);
  const open = reduce ? 0 : gate(6, 7) - gate(12, 13);
  const hold = (dancing - open) * (reduce ? 0 : 1);
  const groove = swing * (reduce ? dancing * .12 : dancing);
  const idle = (1 - dancing) * (reduce ? 0 : 1);
  const spin = reduce ? 0 : gate(8, 11.8) * pi * 2;
  // 轉圈時縮小左右偏移。抬起非支撐腳，讓支撐腳踩穩再換邊。
  const weight = groove * (1 - .55 * open);
  const bounce = Math.sin(pi * beat);
  return {
    hold, open, groove,
    hip: 38 * weight,
    lean: .174 * weight + .014 * breath,
    turn: spin - .23 * groove + idle * lookX * .13,
    nod: idle * lookY * .09 + dancing * (reduce ? 0 : -.04 + .087 * pulse),
    glance: idle * lookX * .24 + groove * .16,
    height: 2 * breath - (reduce ? 0 : dancing * (8 + 9 * Math.cos(2 * pi * beat))),
    rise: open * Math.max(0, 1 - ((beat % 1 - .55) / .33) ** 2) * 34,
    smile: dancing * (.74 + .26 * Math.sin(pi * beat * .5)),
    hands: breath * 2.7, stretch: 1 + .007 * breath + (reduce ? 0 : dancing * .014 * pulse),
    feet: [-1, 1].map(side => {
      const lift = Math.max(0, -side * bounce) ** 2 * (reduce ? 0 : dancing);
      return {
        lift, up: lift * (16 + open * 58),
        out: lift * (42 * open - 27 * hold),
        forward: lift * (45 + 29 * open),
      };
    }),
  };
}
