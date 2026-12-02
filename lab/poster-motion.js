import { cases } from './traffic-cases.js';

/* Transparent overlay in normalized poster coordinates. Playback follows the centered card. */
export function posterMotion(canvas) {
  const ctx = canvas.getContext('2d');
  let selected, started;
  function label(text, x, y, size = 20) {
    ctx.font = 'bold ' + size + 'px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y);
  }
  return function draw(id, rect, time, enabled) {
    if (!enabled) { canvas.hidden = true; selected = null; return; }
    if (selected !== id) { selected = id; started = time; }
    const phase = (time - started - 220) / 1100;
    canvas.hidden = phase < 0 || phase >= 1;
    if (canvas.hidden) return;
    const w = rect.r - rect.l, h = rect.b - rect.t;
    canvas.style.transform = 'translate(' + rect.l + 'px,' + rect.t + 'px)';
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.clearRect(0, 0, 200, 290);
    const beat = Math.sin(Math.PI * phase);
    ctx.globalAlpha = Math.min(1, beat * 4);
    ctx.fillStyle = '#c6ff63';
    ctx.strokeStyle = '#c6ff63';
    ctx.lineWidth = 3;
    switch (id) {
      case 'fighter': {
        const reach = 40 * Math.sin(Math.PI * Math.min(1, phase * 1.8));
        ctx.fillStyle = '#f02e36';
        ctx.fillRect(115, 144, 12 + reach, 7);
        ctx.fillRect(122 + reach, 139, 13, 12);
        break;
      }
      case 'aiot': {
        const speeds = cases[0].history;
        const lo = Math.min(...speeds) - 3, hi = Math.max(...speeds) + 3;
        const i = phase * (speeds.length - 1), j = Math.floor(i);
        const value = speeds[j] + (speeds[j + 1] - speeds[j]) * (i - j);
        const x = (42 + i * 54) * 200 / 680;
        const y = (783 - (value - lo) / (hi - lo) * 245) * 290 / 1000;
        ctx.beginPath(); ctx.arc(x, y, 5, 0, 2 * Math.PI); ctx.fill(); break;
      }
      case 'noise':
        for (let j = 0; j < 9; j++) { const height = 4 + 24 * Math.abs(Math.sin(j + phase * 8)); ctx.fillRect(48 + j * 12, 145 - height, 6, height); }
        break;
      case 'pet':
        ctx.beginPath(); ctx.moveTo(35,160); ctx.quadraticCurveTo(95,60 + 95 * phase,164,150 - 53 * beat); ctx.stroke(); break;
      default: {
        const frames = {
          split: ['$360','÷ 3','$120 × 3'], rps: ['✊','✌','✋'], lunch: ['炒飯','水餃','牛肉麵'],
          sleep: ['☾','☾ ·','☾ · ✦'], weather: ['☁','⛅','☀'], designs: ['GLASS','BENTO','SWISS']
        };
        const text = frames[id]?.[Math.min(2, Math.floor(phase * 3))];
        if (!text) break;
        ctx.fillStyle = '#14212b'; ctx.fillRect(32, 184 - beat * 5, 136, 36);
        ctx.fillStyle = '#e9ffbb'; label(text, 100, 210 - beat * 5);
      }
    }
  };
}
