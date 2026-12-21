// 配色工作室首屏：跟著下方調色盤同步（MutationObserver 讀舞台色塊），原本 palette.js 不動。
import { textOn, contrast, grade, nameOf, hexToRgb, rgbToOklch } from './palette-core.js';

const hero = document.querySelector('.kl-hero');
const stage = document.getElementById('stage');
if (hero && stage) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => hero.querySelector(s);
  const word = $('.kl-word'), wTop = $('.kl-w-top'), wBot = $('.kl-w-bot');
  const chips = $('.kl-chips'), dots = $('.kl-dots'), list = $('.kl-list');
  let colors = [], sel = 0, shown = '', swapT = 0;

  const toHex = v => {
    const m = String(v).match(/#[0-9a-f]{6}/i);
    if (m) return m[0].toLowerCase();
    const n = String(v).match(/\d+/g);
    return n ? '#' + n.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('') : '';
  };
  function read() {
    const cols = [...stage.querySelectorAll('.col')];
    if (!cols.length) return false;
    colors = cols.map(c => toHex(c.style.getPropertyValue('--bg'))).filter(Boolean);
    const s = cols.findIndex(c => c.classList.contains('sel'));
    sel = s < 0 ? 0 : s;
    return colors.length > 0;
  }
  // 大字偏好白色（像原版），白字對比不到 3 才換深色
  const fgOn = h => (contrast(h, '#ffffff') >= 3 ? '#ffffff' : '#141413');
  const modeName = () => document.querySelector('#modes [aria-checked="true"]')?.textContent.trim() || '配色';

  function paint() {
    if (!read()) return;
    const hex = colors[sel], fg = fgOn(hex);
    hero.style.setProperty('--kl', hex);
    hero.style.setProperty('--kl-fg', fg);

    // 規格列
    $('.kl-count').textContent = String(colors.length).padStart(2, '0');
    $('.kl-name').textContent = nameOf(hex);
    $('.kl-mode').textContent = `${modeName()} · ${colors.length} 色`;
    const key = colors.join();
    if (list.dataset.k !== key) {
      list.dataset.k = key;
      list.innerHTML = colors.map((h, i) => {
        const l = rgbToOklch(hexToRgb(h));
        return `<li style="--n:${i}"><span class="kl-hex" style="--sw:${h}" aria-hidden="true"></span><span><b>${h.slice(1).toUpperCase()}</b><small>${nameOf(h)} · L${(l.l * 100).toFixed(0)}</small></span></li>`;
      }).join('');
    }

    // 色卡扇：選中的在最前面
    if (chips.children.length !== colors.length) {
      chips.replaceChildren(...colors.map(() => { const d = document.createElement('div'); d.className = 'kl-chip'; d.innerHTML = '<span><b></b><small></small></span>'; return d; }));
    }
    [...chips.children].forEach((c, i) => {
      const d = i - sel, h = colors[i];
      c.style.setProperty('--sw', h);
      c.style.setProperty('--fg', textOn(h));
      c.style.setProperty('--d', Math.max(-2, Math.min(2, d)) * 0.55);
      c.style.setProperty('--a', Math.abs(d));
      c.style.visibility = Math.abs(d) > 2 ? 'hidden' : '';
      c.querySelector('b').textContent = nameOf(h);
      c.querySelector('small').textContent = h.toUpperCase();
    });

    // 圓形色票
    if (dots.children.length !== colors.length) {
      dots.replaceChildren(...colors.map((_, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'kl-dot'; b.setAttribute('role', 'radio'); b.style.setProperty('--n', i);
        b.innerHTML = '<span class="sr"></span>';
        b.addEventListener('click', () => pick(i));
        return b;
      }));
    }
    [...dots.children].forEach((b, i) => {
      b.style.setProperty('--sw', colors[i]);
      b.setAttribute('aria-checked', String(i === sel));
      b.tabIndex = i === sel ? 0 : -1;
      b.querySelector('.sr').textContent = `${nameOf(colors[i])} ${colors[i].toUpperCase()}`;
      b.querySelector('.kl-dot-label')?.remove();
      if (i === sel) b.insertAdjacentHTML('beforeend', '<span class="kl-dot-label" aria-hidden="true">Select</span>');
    });

    // 對比度條：白字或黑字在這個顏色上的比值（滿格 = 21）
    const r = contrast(hex, fg);
    $('.kl-fill').style.setProperty('--p', `${Math.max(12, (r / 21) * 100)}%`);
    $('.kl-ratio').textContent = `${fg === '#ffffff' ? '白字' : '黑字'} ${r.toFixed(1)} : 1`;
    $('.kl-grade').textContent = grade(r);

    // 大字：色碼，換色時上下撕開
    const label = hex.slice(1).toUpperCase();
    if (label !== shown) {
      const first = !shown;
      shown = label;
      if (first || reduce) { wTop.textContent = wBot.textContent = label; return; }
      clearTimeout(swapT);
      word.classList.remove('in'); word.classList.add('out');
      const front = chips.children[sel]; front?.classList.remove('pop'); void front?.offsetWidth; front?.classList.add('pop');
      swapT = setTimeout(() => {
        wTop.textContent = wBot.textContent = label;
        word.classList.remove('out'); void word.offsetWidth; word.classList.add('in');
      }, 300);
    }
  }

  // 點色票：等同點下方那一欄（交給原本的選取邏輯）
  function pick(i) {
    const col = stage.querySelectorAll('.col')[i];
    if (col) col.click();
  }
  $('.kl-prev').addEventListener('click', () => pick((sel - 1 + colors.length) % colors.length));
  $('.kl-next').addEventListener('click', () => pick((sel + 1) % colors.length));
  dots.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return; e.preventDefault();
    pick((sel + d + colors.length) % colors.length);
    requestAnimationFrame(() => dots.children[sel]?.focus());
  });
  $('.kl-shuffle').addEventListener('click', () => document.getElementById('go')?.click());

  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
  new MutationObserver(schedule).observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
  const modes = document.getElementById('modes');
  if (modes) new MutationObserver(schedule).observe(modes, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] });

  // 滑鼠微微推動色卡
  if (!reduce && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      chips.style.rotate = `${x * 4}deg`;
      chips.style.translate = `${x * 18}px ${y * 10}px`;
    });
  }

  if (!reduce) { hero.classList.add('boot'); setTimeout(() => hero.classList.remove('boot'), 2200); }
  // 第一次進頁挑一個中等亮度的顏色當主角，大字才看得清楚
  if (read()) {
    const mid = colors.map(h => Math.abs(rgbToOklch(hexToRgb(h)).l - 0.62));
    const best = mid.indexOf(Math.min(...mid));
    if (best !== sel) pick(best);
  }
  paint();
}
