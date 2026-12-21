// 專注時鐘的動態外觀：像素圖示變成標題、紙飛機、海景卡片扇、流程句、天空視窗、黑色宣言。
// 只加裝飾，不碰 focus.js 的計時邏輯。參考 MotionSites Tidewell 風格。
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('tw-js');
const PRE = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/';
const img = (file, w) => `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(PRE + file)}&w=${w}&q=85`;
const GRID = {
  A: img('hf_20261118_061436_77e1a13d-60a0-4746-bf7b-53b2365609f5.png', 900),
  B: img('hf_20261118_061435_8a1828bc-a149-44ea-80fd-c4c33eef7407.png', 900),
  C: img('hf_20261118_061433_df51e37b-d8b8-40b1-9830-01ea6c20c83d.png', 900),
};
const SKY = img('hf_20261118_061434_a222c9d2-715b-44b7-873f-0548d1624211.png', 2400);
const SKY_VIDEO = PRE + 'hf_20261118_065029_a6ae2ebb-cd79-41fd-ae60-6b66fdda04ee.mp4';
const CAMERA = img('hf_20261118_061547_10365665-40d3-4390-944f-7bcb10dc6d4a.png', 1400);
const STICK = (w) => img('hf_20261118_061547_979f8673-f904-4102-90a0-6458bce33bc8.png', w);
const crop = (el, url, [x0, y0, x1, y1]) => {
  const dx = x1 - x0, dy = y1 - y0;
  el.style.backgroundImage = `url("${url}")`;
  el.style.backgroundSize = `${100 / dx}% ${100 / dy}%`;
  el.style.backgroundPosition = `${dx === 1 ? 0 : (x0 / (1 - dx)) * 100}% ${dy === 1 ? 0 : (y0 / (1 - dy)) * 100}%`;
};
const BOX = { plane: [0.594, 0.613, 0.891, 0.816], conch: [0.109, 0.121, 0.43, 0.422], pearl: [0.625, 0.152, 0.863, 0.395], capsule: [0.094, 0.656, 0.418, 0.793], camera: [0.148, 0.141, 0.879, 0.809] };
const quad = (el, g, cell) => { el.style.backgroundImage = `url("${GRID[g]}")`; el.style.backgroundPosition = `${cell[1] === 'R' ? 100 : 0}% ${cell[0] === 'B' ? 100 : 0}%`; };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const backOut = (t, s = 1.15 * 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mobile = () => innerWidth < 820 && innerWidth < innerHeight * 1.1;

/* ---------- 像素圖示 ---------- */
const PAL = { k: '#1F2430', b: '#7DA3BB', w: '#FFFFFF', p: '#DDAD95' };
const ICONS = [
  ['........k', '......kkb', '....kkwkb', '..kkwwkb.', 'kkwwwkbb.', '..kkkbb..', '....kb...', '....k....', '.........'],
  ['...kkk...', '..kbwbk..', '.kbwbwbk.', 'kbwbwbwbk', 'kwbwbwbwk', '.kbwbwbk.', '..kbbbk..', '...kkk...', '.........'],
  ['....k....', '....kb...', '....kbb..', '...wkbbb.', '..wwkbbb.', '....k....', 'kkkkkkkkk', '.kpppppk.', '..kkkkk..'],
  ['...kkk...', '..kbbbk..', '...kwk...', '...kbk...', '...kwk...', '...kbk...', '..kwwwk..', '..kbbbk..', '.kkkkkkk.'],
  ['.........', '...kkk..k', '..kbbbkkk', '.kbwbbbbk', 'kbbbbbkkk', '.kbbbbk.k', '..kkkk...', '.........', '.........'],
  ['.........', '...kkk...', '..kbbbk..', '.kbwwbbk.', 'kbw..kbbk', 'kb....kbk', 'bbbbbbbbb', 'kkkkkkkkk', '.........'],
  ['....p....', '.p..k..p.', '...kpk...', '..kpppk..', 'pkpppppkp', '..kpppk..', '...kpk...', '.p..k..p.', '....p....'],
];
const iconSVG = (rows) => {
  let r = '';
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PAL[c]}"/>`; }));
  return `<svg viewBox="0 0 9 9">${r}</svg>`;
};

/* ---------- 首屏：標題、紙飛機、卡片 ---------- */
const WORD = 'Focus in Motion';
function hero() {
  const heroEl = document.querySelector('.tw-hero');
  const row = document.querySelector('.tw-row');
  const plane = document.querySelector('.tw-plane');
  const cardsEl = document.querySelector('.tw-cards');
  const head = document.querySelector('.tw-head');
  if (!heroEl || !row) return;
  crop(plane, STICK(1200), BOX.plane);

  // 卡片：0–5 是首屏那一扇
  const ART = [['B', 'BR'], ['A', 'TR'], ['A', 'BL'], ['A', 'BR'], ['B', 'TL'], ['B', 'TR']];
  const cards = ART.map(([g, c]) => { const d = document.createElement('div'); d.className = 'tw-card'; quad(d, g, c); cardsEl.appendChild(d); return d; });
  let W, H, cw;
  const measure = () => {
    W = heroEl.clientWidth; H = heroEl.clientHeight;
    cw = mobile() ? Math.min(W * 0.3, H * 0.2) : Math.min(W / 1440, H / 780) * 218;
    cardsEl.style.setProperty('--cw', cw);
    cards.forEach((c) => { c.style.width = cw + 'px'; c.style.height = cw * 1.32 + 'px'; c.style.marginLeft = -0.5 * cw + 'px'; c.style.marginTop = -0.66 * cw + 'px'; });
  };
  measure();
  const step = (R) => 2 * Math.asin(Math.min(1, (1.05 * cw) / (2 * R)));
  const fan = (i) => {
    if (mobile()) { const R = W * 1.35, th = (i - 2.5) * step(R); return [W * 0.5 + R * Math.sin(th), H * 0.86 + R - R * Math.cos(th) + cw * 0.2, th * 180 / Math.PI]; }
    const R = (1250 * W) / 1440, th = (i - 2.5) * step(R);
    return [W * 0.55 + R * Math.sin(th) - W * 0.02, H * 0.86 + R - R * Math.cos(th), th * 180 / Math.PI];
  };
  const SC_D = [[0.08, 0.46, -20], [0.2, 0.86, -12], [0.8, 0.84, 14], [0.38, 1.04, -8], [0.92, 0.42, 16], [0.62, 1.04, 9]];
  const SC_M = [[0.06, 0.6, -20], [0.45, 0.66, 12], [0.94, 0.6, 16], [0.22, 0.93, -14], [0.72, 0.96, 9], [0.5, 1.3, 0]];
  const scatter = (i) => { const s = (mobile() ? SC_M : SC_D)[i]; let y = s[1]; if (H < 500 && y < 0.1) y += 0.08; return [W * s[0], H * y, s[2]]; };
  const RISE = { 5: 0.53, 2: 0.6, 0: 0.63, 1: 0.7, 3: 0.8, 4: 0.86 };
  const shown = cards.map((_, i) => fan(i));
  const put = (c, [x, y, r], o = 1) => { c.style.transform = `translate(${x}px,${y}px) rotate(${r}deg)`; c.style.opacity = o; };

  // 標題列
  const chars = [...WORD];
  const letters = chars.map((ch) => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; return s; });
  const icons = ICONS.map((rows) => { const s = document.createElement('span'); s.className = 'ic'; s.innerHTML = iconSVG(rows); return s; });
  const flip = (mutate, dur = 220) => {
    const before = new Map([...row.children].map((el) => [el, el.getBoundingClientRect().left]));
    mutate();
    if (reduce) return;
    [...row.children].forEach((el) => {
      const b = before.get(el); if (b == null) return;
      const d = b - el.getBoundingClientRect().left;
      if (Math.abs(d) > 0.5) el.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: dur, easing: 'cubic-bezier(.25,.75,.2,1)', composite: 'add' });
    });
  };

  if (reduce) {
    letters.forEach((l) => row.appendChild(l));
    cards.forEach((c, i) => put(c, fan(i)));
  } else {
    icons.forEach((ic) => { ic.style.opacity = '0'; row.appendChild(ic); });
    cards.forEach((c) => put(c, [W * 0.5, H + cw * 1.2, 8], 0));
  }

  // 紙飛機的航線（時間、x% 寬、y% 高），Catmull-Rom 曲線
  const PTS = [[0.33, -3, 73], [0.45, 4, 71], [0.6, 13, 65], [0.7, 22, 55], [0.8, 31, 44], [0.87, 32.5, 47.5], [0.93, 26, 48], [1.0, 21.5, 45], [1.07, 22.5, 51.5], [1.15, 27, 52]];
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const planeAt = (t) => {
    const ic0 = icons[0].getBoundingClientRect(), hr = heroEl.getBoundingClientRect();
    const end = [((ic0.left + ic0.width / 2 - hr.left) / W) * 100, ((ic0.top + ic0.height / 2 - hr.top) / H) * 100];
    const pts = [...PTS, [1.27, ...end]];
    let k = pts.length - 2; for (let i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) { k = i; break; }
    const g = (j) => pts[clamp(j, 0, pts.length - 1)];
    const a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2);
    const u = clamp((t - b[0]) / (c[0] - b[0]), 0, 1);
    return [cr(a[1], b[1], c[1], d[1], u), cr(a[2], b[2], c[2], d[2], u)];
  };

  let t0 = performance.now(), last = t0, raf = 0, nextLetter = 0, lettersOn = 0;
  const pw = () => plane.getBoundingClientRect().width || 40;
  const consumed = new Set();
  const loop = (now) => {
    const t = (now - t0) / 1000, dt = now - last; last = now;
    // 卡片升起與捲動時散開
    const p = clamp(scrollY / (H * 0.9), 0, 1);
    const mix = inOut(clamp((p - 0.004) / 0.5, 0, 1));
    cards.forEach((c, i) => {
      const st = RISE[i];
      const f = fan(i), s = scatter(i);
      let target = [f[0] + (s[0] - f[0]) * mix, f[1] + (s[1] - f[1]) * mix, f[2] + (s[2] - f[2]) * mix];
      if (t < st + 0.7) {
        const e = t < st ? 0 : backOut(clamp((t - st) / 0.7, 0, 1));
        const from = [f[0], H + cw * 1.2, f[2] + 8];
        target = [from[0] + (f[0] - from[0]) * e, from[1] + (f[1] - from[1]) * e, from[2] + (f[2] - from[2]) * e];
        shown[i] = target; put(c, target, t < st ? 0 : 1); return;
      }
      const w = 0.055 + (i % 4) * 0.008, k = p < 0.001 ? 1 : 1 - Math.pow(1 - w, dt / 16.67);
      shown[i] = shown[i].map((v, j) => v + (target[j] - v) * k);
      put(c, shown[i], 1);
    });
    // 標題隨捲動淡出
    head.style.opacity = String(1 - clamp(scrollY / (H * 0.3), 0, 1));
    // 紙飛機
    if (t >= 0.33 && t < 1.33) {
      const s = plane.style; s.opacity = '1';
      if (t < 1.27) {
        const [x, y] = planeAt(t), [x2, y2] = planeAt(Math.min(1.27, t + 0.01));
        const ang = Math.atan2(((y2 - y) * H) / 100, ((x2 - x) * W) / 100) * 180 / Math.PI + 18;
        s.transform = `translate(${(x / 100) * W - pw() / 2}px,${(y / 100) * H - pw() / 2}px) rotate(${ang}deg)`;
      } else {
        const u = (t - 1.27) / 0.06, [x, y] = planeAt(1.27);
        s.transform = `translate(${(x / 100) * W - pw() / 2}px,${(y / 100) * H - pw() / 2}px) scale(${1 - 0.4 * u})`;
        s.opacity = String(1 - u);
        icons[0].style.opacity = '1';
      }
    } else if (t >= 1.33) plane.style.opacity = '0';
    // 其他圖示彈出
    icons.forEach((ic, j) => {
      if (j === 0 || ic.dataset.in) return;
      const st = 1.27 + 0.03 + (j - 1) * 0.07;
      if (t >= st) { ic.dataset.in = '1'; ic.animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'forwards' }); ic.style.opacity = '1'; }
    });
    // 圖示一個個變成字母
    while (t >= 1.9 + nextLetter * 0.22 && nextLetter < chars.length) {
      const k = nextLetter++;
      const L = letters[k];
      const left = chars.slice(k + 1).filter((c) => c !== ' ').length;
      const keep = Math.ceil((7 * left) / 13);
      const live = icons.filter((ic) => ic.isConnected && !consumed.has(ic));
      const eat = live.slice(0, Math.max(0, live.length - keep));
      eat.forEach((ic) => {
        consumed.add(ic);
        const a = ic.animate([
          { transform: 'none', filter: 'brightness(1)', opacity: 1 },
          { transform: 'scale(1.25,.16) rotate(-28deg)', filter: 'brightness(0)', opacity: 1, offset: 0.45 },
          { transform: 'scale(1.25,.16) rotate(-90deg)', filter: 'brightness(0)', opacity: 0 },
        ], { duration: 220, fill: 'forwards' });
        a.onfinish = () => flip(() => ic.remove());
      });
      flip(() => { const firstIcon = live.find((ic) => !eat.includes(ic)) || null; row.insertBefore(L, firstIcon && firstIcon.isConnected ? firstIcon : null); });
      L.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 100% 0 0)', offset: 0.32 }, { clipPath: 'inset(0 0 0 0)', offset: 0.9 }, { clipPath: 'inset(0 0 0 0)' }], { duration: 220, fill: 'backwards' });
      lettersOn++;
    }
    if (lettersOn === chars.length) icons.forEach((ic) => ic.isConnected && !consumed.has(ic) && ic.remove());
    raf = requestAnimationFrame(loop);
  };
  if (!reduce) {
    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } else if (!visible && raf && lettersOn === chars.length) { cancelAnimationFrame(raf); raf = 0; } }).observe(heroEl);
    raf = requestAnimationFrame(loop);
  }
  let lw = innerWidth;
  addEventListener('resize', () => { if (innerWidth === lw && !mobile()) return; lw = innerWidth; measure(); if (reduce) cards.forEach((c, i) => put(c, fan(i))); });
}

/* ---------- 流程句 ---------- */
function processBlock() {
  const sec = document.querySelector('.tw-process');
  if (!sec) return;
  const chip = sec.querySelector('.tw-chip');
  chip.style.backgroundImage = `url("${img('hf_20261118_061433_df51e37b-d8b8-40b1-9830-01ea6c20c83d.png', 300)}")`;
  let i = 0;
  sec.querySelectorAll('.tw-ph .ln').forEach((ln) => {
    [...ln.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const parts = n.textContent.split(/(\s+)/).filter(Boolean);
        const frag = document.createDocumentFragment();
        parts.forEach((p) => { if (/^\s+$/.test(p)) frag.append(p); else { const s = document.createElement('span'); s.className = 'w'; s.textContent = p; frag.append(s); } });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) n.classList.add('w');
    });
  });
  sec.querySelectorAll('.tw-ph .w').forEach((w) => { w.style.animationDelay = `${(i++) * 0.11}s`; });
  if (reduce) { document.documentElement.classList.remove('tw-js'); return; }
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { sec.classList.add('in'); io.disconnect(); } }, { threshold: 0.35 });
  io.observe(sec);
}

/* ---------- 天空視窗 ---------- */
function sky() {
  const box = document.querySelector('.tw-sky');
  const stage = document.querySelector('.stage');
  if (!box || !stage) return;
  box.querySelector('.tw-skyimg').style.backgroundImage = `url("${SKY}")`;
  if (!reduce) {
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: SKY_VIDEO });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.addEventListener('playing', () => { v.playbackRate = 0.6; v.classList.add('on'); });
    box.appendChild(v);
    new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }).observe(box);
  }
  if (reduce) return;
  let shown = 0, last = performance.now(), raf = 0;
  const target = () => { const r = stage.getBoundingClientRect(); return clamp((innerHeight - r.top) / (innerHeight * 0.85), 0, 1); };
  const frame = (now) => {
    const dt = now - last; last = now;
    const k = 1 - Math.pow(1 - 0.09, dt / 16.67);
    shown += (target() - shown) * k;
    const e = easeOut(shown);
    box.style.setProperty('--ky', `${(1 - e) * 34}%`);
    box.style.setProperty('--kx', `${(1 - e) * 36}%`);
    box.style.setProperty('--kr', `${(1 - e) * 40 + 0}px`);
    raf = Math.abs(target() - shown) > 0.001 ? requestAnimationFrame(frame) : 0;
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('scroll', kick, { passive: true }); kick();
}

/* ---------- 相機 ---------- */
function camera() {
  const cam = document.querySelector('.tw-cam');
  if (!cam) return;
  crop(cam, CAMERA, BOX.camera);
  if (reduce) return;
  let raf = 0;
  const loop = (now) => {
    const r = cam.parentElement.getBoundingClientRect();
    const p = clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1);
    const yaw = -10 + 20 * p, bob = Math.sin((now / 1000) * 1.6) * 6;
    cam.style.transform = `perspective(900px) translateY(${bob}px) rotateY(${yaw}deg)`;
    raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !raf) raf = requestAnimationFrame(loop); else if (!e.isIntersecting && raf) { cancelAnimationFrame(raf); raf = 0; } }).observe(cam);
}

/* ---------- 黑色宣言 ---------- */
function manifesto() {
  const sec = document.querySelector('.tw-mani');
  const track = sec?.querySelector('.tw-track');
  if (!track) return;
  const wd = (text, grey) => `<span class="wd item${grey ? ' g' : ''}">${[...text].map((c) => `<span>${c}</span>`).join('')}</span>`;
  const lab = (text, color, rot, extra = '', cls = 'big') => `<span class="tw-lab ${cls} pop item" style="background:${color};--r:${rot}deg;transform:rotate(${rot}deg)${extra ? ';' + extra : ''}">${text}</span>`;
  const obj = (name, w, rot) => `<span class="tw-obj pop item" data-obj="${name}" style="width:${w}em;aspect-ratio:${name === 'capsule' ? 1.4 : 1};--r:${rot}deg;transform:rotate(${rot}deg)"></span>`;
  const spark = '<svg class="tw-spark pop item" viewBox="0 0 20 20" style="--r:0deg"><path d="M10 0c.8 5.6 3.6 8.6 10 10-6.4 1.4-9.2 4.4-10 10-.8-5.6-3.6-8.6-10-10 6.4-1.4 9.2-4.4 10-10z"/></svg>';
  track.innerHTML = [
    `<div class="tw-intro item"><div>${wd('設計', true)}${wd('一段')}</div><div>${wd('會呼吸的')}${wd('專注。', true)}</div>`
      + lab('focus tide', '#EFCEBE', -6, 'top:-.95em;left:0', '') + lab('25 分鐘一潮', '#EBC9AE', -4, 'top:-1.1em;left:3.4em', '') + lab('雨聲・海浪', '#BAD9E6', 4, 'bottom:-1em;left:.6em', '') + '</div>',
    obj('conch', 1.25, -12),
    wd('漲潮', true), wd('的時候'),
    `<span class="tw-stack item">${lab('專注', '#DDAD95', -8, 'position:relative').replace('</span>', '<i class="tw-dot"></i></span>')}${lab('不分心', '#B0AEC6', 6, '', '')}</span>`,
    wd('手機'), wd('放遠一點，', true),
    spark, obj('pearl', 0.8, 0),
    wd('退潮', true), wd('就'), wd('起來走走。'),
    lab('短休', '#EFCEBE', -8), obj('conch', 1.05, 10), obj('pearl', 0.5, 0), spark, lab('長休', '#B0AEC6', 3),
    wd('四次', true), wd('之後，', true), lab('慢慢來', '#BAD9E6', -10), obj('capsule', 1.05, -8),
    wd('給自己'), wd('一段', true), wd('長一點的', true), wd('海。'),
    '<span class="tw-spacer"></span>',
  ].join('');
  track.querySelectorAll('.tw-obj').forEach((o) => crop(o, STICK(700), BOX[o.dataset.obj]));
  if (reduce) { document.documentElement.classList.remove('tw-js'); return; }
  const items = [...track.querySelectorAll('.item')];
  const revealed = new Set();
  const reveal = (el) => {
    if (revealed.has(el)) return; revealed.add(el);
    const spans = el.classList.contains('wd') || el.classList.contains('tw-intro') ? el.querySelectorAll('.wd span') : [];
    spans.forEach((s, i) => s.animate([{ opacity: 0, transform: 'translateY(.55em) rotate(14deg)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: i * 35, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'forwards' }));
    const pops = el.classList.contains('pop') ? [el] : [...el.querySelectorAll('.pop')];
    pops.forEach((p) => { const r = p.style.getPropertyValue('--r') || '0deg'; p.animate([{ opacity: 0, transform: 'scale(0) rotate(-14deg)' }, { opacity: 1, transform: `scale(1) rotate(${r})` }], { duration: 500, delay: 120, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'forwards' }); });
  };
  let raf = 0;
  const frame = () => {
    raf = 0;
    const r = sec.getBoundingClientRect();
    const span = r.height - innerHeight;
    const mp = clamp(-r.top / span, 0, 1);
    const W = innerWidth, tw = track.scrollWidth;
    const x0 = W * (mobile() ? 0.08 : 0.06), x1 = -(tw - W * 0.9);
    track.style.transform = `translate(${x0 + (x1 - x0) * mp}px,-50%)`;
    if (r.top < innerHeight * 0.2) {
      const edge = W * (mobile() ? 0.92 : 0.86);
      items.forEach((el) => { if (el.getBoundingClientRect().left < edge) reveal(el); });
    }
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
  addEventListener('resize', () => { if (!raf) raf = requestAnimationFrame(frame); });
  frame();
}

hero();
processBlock();
sky();
camera();
manifesto();
