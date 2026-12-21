// 呼吸練習（BREATH LOOP）純邏輯：呼吸節奏、某一刻在哪個階段、花朵該張開多少。沒有 DOM。

export const PATTERNS = [
  { id: 'coherent', name: '平穩呼吸', hint: '吸 5.5 秒、吐 5.5 秒，每分鐘約 5.5 次，適合隨時做', steps: [['in', 5.5], ['out', 5.5]] },
  { id: 'box', name: '方塊呼吸', hint: '吸、停、吐、停各 4 秒，緊張時讓自己穩下來', steps: [['in', 4], ['hold', 4], ['out', 4], ['rest', 4]] },
  { id: '478', name: '4-7-8 放鬆', hint: '吸 4 秒、停 7 秒、慢慢吐 8 秒，睡前放鬆', steps: [['in', 4], ['hold', 7], ['out', 8]] },
];
export const LABELS = { in: '吸氣', hold: '停住', out: '吐氣', rest: '停一下' };

export const patternById = (id) => PATTERNS.find((p) => p.id === id) || PATTERNS[0];
export const cycleLen = (p) => p.steps.reduce((s, [, d]) => s + d, 0);

// 平滑的進出：慢起慢停
export const ease = (x) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, x))) / 2;

// t 秒時在哪一步：kind、這一步剩幾秒、這一步走了多少、已完成幾輪、花朵張開程度 0~1
export function phaseAt(p, t) {
  const len = cycleLen(p);
  const tt = Math.max(0, t);
  const cycle = Math.floor(tt / len);
  let r = tt - cycle * len;
  for (let i = 0; i < p.steps.length; i++) {
    const [kind, d] = p.steps[i];
    if (r < d || i === p.steps.length - 1) {
      const frac = Math.min(1, r / d);
      const open = kind === 'in' ? ease(frac) : kind === 'hold' ? 1 : kind === 'out' ? 1 - ease(frac) : 0;
      return { kind, label: LABELS[kind], index: i, left: Math.max(0, d - r), frac, cycle, open };
    }
    r -= d;
  }
  return null; // 不會到這裡
}

// 指定分鐘數要做幾輪（至少 1 輪，取最接近的整數輪，讓練習剛好停在一輪結束）
export function sessionCycles(p, mins) {
  return Math.max(1, Math.round((mins * 60) / cycleLen(p)));
}

export function sessionLength(p, mins) {
  return sessionCycles(p, mins) * cycleLen(p);
}

// 秒數倒數顯示：剩 3.2 秒顯示 4
export const secLabel = (left) => String(Math.max(1, Math.ceil(left - 1e-6)));

export function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
