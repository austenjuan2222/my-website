// 五十音練習的動態外觀：開場走廊影片、紅色首屏、花瓣、墨刷換題、金色漣漪、捲動浮現。
// 只加裝飾，不碰 kana.js 的出題邏輯。參考 MotionSites Chaverse 風格。
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const html = document.documentElement;
html.classList.add('cv-js');
const PRE = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/';
const img = (file, w) => `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(PRE + file)}&w=${w}&q=85`;
const WALK = PRE + 'hf_20261208_115443_f580f493-7fee-42ce-91e8-cfd200136740.mp4';
const POSTER = img('hf_20261208_115308_ac215374-b8b4-4d19-8079-322427461560.png', 1920);
const SCENE = img('hf_20261208_115323_13a1dac7-9035-4580-abb6-a770c958ba07.png', 2400);
const BOWL = img('hf_20261208_135932_9334e059-e226-46f9-b6df-240ce459e6b6.png', 1600);
const PLATE1 = img('hf_20261208_115617_0032bc3d-bd1c-4d83-aa64-6ba1b65f2b56.png', 1344);
const E = 'cubic-bezier(.22,.7,.25,1)';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const small = () => innerWidth < 760;

const hero = document.querySelector('.cv-hero');
const scene = hero.querySelector('.cv-scene');
const bgbox = hero.querySelector('.cv-bgbox');
const mark = hero.querySelector('.cv-mark');
const word = mark.querySelector('h1>span');
const tagline = mark.querySelector('.cv-tagline');

/* ---------- 首屏佈置 ---------- */
hero.querySelector('.cv-bg').src = SCENE;
const crop = (el, [x, y, w, h]) => {
  el.style.backgroundImage = `url("${BOWL}")`;
  el.style.backgroundSize = `${(2048 / w) * 100}% auto`;
  el.style.backgroundPosition = `${(x / (2048 - w)) * 100}% ${(y / (2048 - h)) * 100}%`;
  el.style.aspectRatio = `${w} / ${h}`;
};
crop(hero.querySelector('.cv-hbowl'), [305, 340, 1435, 1372]);
const fit = () => {
  const W = hero.clientWidth, H = hero.clientHeight, A = 2688 / 1520;
  let w = W, h = W / A;
  if (h < H) { h = H; w = H * A; }
  Object.assign(bgbox.style, { width: w + 'px', height: h + 'px', left: (W - w) / 2 + 'px', top: (H - h) * 0.7 + 'px' });
};
fit();
addEventListener('resize', fit);
word.innerHTML = [...word.textContent].map((c) => `<span>${c}</span>`).join('');
document.querySelectorAll('.cv-plum').forEach((p) => { p.style.backgroundImage = `url("${PLATE1}")`; });

/* ---------- 花瓣 ---------- */
function petals(canvas, count) {
  if (reduce || !canvas) return;
  const g = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, on = true, last = performance.now();
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; };
  size(); addEventListener('resize', size);
  const R = (a, b) => a + Math.random() * (b - a);
  const spawn = (p, first) => Object.assign(p, { x: R(-0.1, 1.1) * W, y: first ? R(0, 1) * H : -20 - R(0, 0.3) * H, s: R(6, 13), vy: R(26, 56), vx: R(14, 36), r: R(0, 6.28), vr: R(-1.1, 1.1), ph: R(0, 6.28), f: R(0.6, 1.5) });
  const list = Array.from({ length: count() }, () => spawn({}, true));
  const draw = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (const p of list) {
      p.ph += dt * p.f * 2; p.x += (p.vx + Math.sin(p.ph) * 18) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      if (p.y > H + 20 || p.x > W + 30) spawn(p, false);
      const s = p.s;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.ph)));
      const gr = g.createLinearGradient(-s, 0, s, 0); gr.addColorStop(0, 'rgba(250,214,218,.95)'); gr.addColorStop(1, 'rgba(236,160,172,.9)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(-0.2 * s, -0.75 * s, s, -0.12 * s); g.lineTo(0.72 * s, 0); g.lineTo(s, 0.12 * s); g.quadraticCurveTo(-0.2 * s, 0.75 * s, -s, 0); g.fill(); g.restore();
    }
    if (on) requestAnimationFrame(draw);
  };
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) { last = performance.now(); requestAnimationFrame(draw); } }).observe(canvas);
  requestAnimationFrame(draw);
}
petals(hero.querySelector('.cv-petals'), () => (innerWidth < 760 ? 12 : 22));

/* ---------- 開場：走廊影片拉遠成首屏 ---------- */
const markIn = (t0) => {
  [...word.children].forEach((s, i) => s.animate([{ opacity: 0, transform: 'translateY(.18em)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 700, delay: t0 + 700 + i * 70, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }));
  tagline.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 0.92, transform: 'none' }], { duration: 800, delay: t0 + 1500, easing: 'ease-out', fill: 'both' });
};
function intro() {
  const box = document.querySelector('.cv-intro');
  let seen = false;
  try { seen = !!sessionStorage.getItem('cv-walk'); sessionStorage.setItem('cv-walk', '1'); } catch { seen = true; }
  if (reduce || seen || scrollY > 10) {
    if (!reduce) scene.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 1100, easing: 'cubic-bezier(.22,.8,.3,1)' });
    markIn(reduce ? -700 : 0);
    if (reduce) { [...word.children].forEach((s) => (s.style.opacity = 1)); tagline.style.opacity = 0.92; }
    return;
  }
  history.scrollRestoration = 'manual'; scrollTo(0, 0);
  html.classList.add('cv-walk'); document.body.classList.add('cv-locked');
  const poster = box.querySelector('img'), video = box.querySelector('video');
  poster.src = POSTER;
  let ended = false, started = false;
  const endIntro = () => {
    if (ended) return; ended = true;
    box.classList.add('out');
    scene.animate([{ transform: 'scale(1.4)' }, { transform: 'scale(1)' }], { duration: 1100, easing: 'cubic-bezier(.22,.8,.3,1)' });
    video.animate([{ transform: 'scale(1)' }, { transform: 'scale(1)', offset: 0.15 }, { transform: `scale(${1 / 1.4})` }], { duration: 1100, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'forwards' });
    video.animate([{ '--vr': '240%' }, { '--vr': '60%' }], { duration: 300, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    const fade = box.animate([{ opacity: 1 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: 650, easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = () => { html.classList.remove('cv-walk'); video.pause(); video.removeAttribute('src'); video.load(); };
    markIn(0);
    setTimeout(() => document.body.classList.remove('cv-locked'), 1600);
  };
  const play = () => {
    if (started) return; started = true;
    video.playbackRate = 2.5;
    video.play().then(() => { video.playbackRate = 2.5; }).catch(() => setTimeout(endIntro, 600));
  };
  video.addEventListener('playing', () => box.classList.add('playing'));
  video.addEventListener('timeupdate', () => { if (video.duration && video.currentTime >= video.duration - 0.875) endIntro(); });
  video.addEventListener('ended', endIntro);
  video.addEventListener('error', () => setTimeout(endIntro, 400));
  video.addEventListener('canplaythrough', play, { once: true });
  video.src = WALK;
  setTimeout(play, 3500);
  setTimeout(endIntro, 12000);
  const skip = () => endIntro();
  box.addEventListener('click', skip);
  addEventListener('keydown', function k(e) { if (!ended && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); skip(); } if (ended) removeEventListener('keydown', k); });
}
intro();

/* ---------- 首屏和題目之間的吸附捲動 ---------- */
const main = document.getElementById('main');
let snapping = false, lastSnap = 0;
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const animScroll = (to, dur = 1000) => {
  if (reduce) { scrollTo(0, to); return; }
  snapping = true; const from = scrollY, t0 = performance.now();
  const step = (now) => { const p = clamp((now - t0) / dur, 0, 1); scrollTo(0, from + (to - from) * ease(p)); if (p < 1) requestAnimationFrame(step); else setTimeout(() => { snapping = false; lastSnap = performance.now(); }, 160); };
  requestAnimationFrame(step);
};
const mainTop = () => main.getBoundingClientRect().top + scrollY;
addEventListener('wheel', (e) => {
  if (document.body.classList.contains('cv-locked') || snapping) { e.preventDefault(); return; }
  const hH = hero.offsetHeight, y = scrollY;
  if (y >= hH - 2) return;
  const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (Math.abs(d) < 1) return;
  e.preventDefault();
  if (performance.now() - lastSnap < 500) return;
  animScroll(d > 0 ? mainTop() : 0, 1000);
}, { passive: false });
addEventListener('keydown', (e) => {
  if (scrollY > 10 || snapping || document.body.classList.contains('cv-locked')) return;
  if (e.target.closest && e.target.closest('input,textarea,button,a')) return;
  if (e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); animScroll(mainTop()); }
});
let sy0 = null;
hero.addEventListener('pointerdown', (e) => { sy0 = e.clientY; });
hero.addEventListener('pointerup', (e) => { if (sy0 != null && e.pointerType === 'mouse' && sy0 - e.clientY > 40) animScroll(mainTop()); sy0 = null; });

/* ---------- 題目區標頭：標題逐字打出 ---------- */
const title = document.querySelector('.cv-title');
const lede = document.querySelector('.intro .lede');
title.setAttribute('aria-label', title.textContent.trim());
title.innerHTML = title.textContent.split(/(\s+)/).map((w) => (/^\s+$/.test(w) ? w : `<b class="w">${[...w].map((c) => `<span>${c}</span>`).join('')}</b>`)).join('');
const titleLetters = [...title.querySelectorAll('.w>span')];
const enterHead = () => {
  const fade = (el, delay, dur, y) => el.animate([{ opacity: 0, translate: `0 ${y}px` }, { opacity: 1, translate: '0 0' }], { duration: dur, delay, easing: E, fill: 'both' });
  const eb = document.querySelector('.cv-eyebrow'), jp = document.querySelector('.cv-jp');
  fade(eb, 0, 560, 10); fade(jp, 70, 560, 10);
  titleLetters.forEach((s, k) => s.animate([{ opacity: 0, transform: 'translateY(.28em)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 120 + k * 38, easing: E, fill: 'both' }));
  fade(lede, 260 + titleLetters.length * 24, 700, 14);
};
if (reduce) { titleLetters.forEach((s) => (s.style.opacity = 1)); lede.style.opacity = 1; }
else { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); enterHead(); } }, { threshold: 0.3 }); io.observe(title); }

/* ---------- 題卡：墨刷、漣漪、選項彈出、花瓣 ---------- */
function smearTexture() {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1050;
  const g = c.getContext('2d'); const img = g.createImageData(900, 1050); const d = img.data;
  let rowA = 1;
  for (let y = 0; y < 1050; y++) {
    if (Math.random() < 0.18) rowA = 0.35 + Math.random() * 0.65;
    const gap = Math.random() < 0.06 ? 0.15 : 1;
    const shift = (Math.random() - 0.5) * 0.12;
    for (let x = 0; x < 900; x++) {
      const u = x / 900;
      const core = Math.exp(-Math.pow((u - 0.45 - shift) / 0.2, 2));
      const tail = u > 0.45 ? Math.max(0, 1 - (u - 0.45) / 0.5) * (Math.random() < 0.5 ? 1 : 0.4) : 1;
      let a = core * rowA * gap * tail;
      if (core < 0.5 && Math.random() < 0.35) a *= 0.3;
      const i = (y * 900 + x) * 4; d[i] = 18; d[i + 1] = 12; d[i + 2] = 10; d[i + 3] = clamp(a * 255, 0, 255);
    }
  }
  g.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'destination-in'; g.filter = 'blur(1.2px)'; g.drawImage(c, 0, 0);
  return c.toDataURL('image/png');
}
function card() {
  const cardEl = document.getElementById('card');
  const glyph = document.getElementById('glyph');
  const choices = document.getElementById('choices');
  if (!cardEl || !glyph) return;
  const rings = document.createElement('div'); rings.className = 'cv-rings'; rings.setAttribute('aria-hidden', 'true'); rings.innerHTML = '<i></i><i></i>';
  cardEl.appendChild(rings);
  const cp = document.createElement('canvas'); cp.className = 'cv-cpetals'; cp.setAttribute('aria-hidden', 'true'); cardEl.appendChild(cp);
  petals(cp, () => (innerWidth < 760 ? 5 : 8));
  if (reduce) return;
  const smear = document.createElement('img'); smear.className = 'cv-smear'; smear.alt = ''; smear.setAttribute('aria-hidden', 'true');
  smear.src = smearTexture();
  cardEl.appendChild(smear);
  const ripple = () => rings.querySelectorAll('i').forEach((r, k) => r.animate([{ transform: 'scale(.42)', opacity: 0 }, { opacity: 0.95, offset: 0.14 }, { transform: 'scale(1.32)', opacity: 0 }], { duration: 1400, delay: 120 + k * 260, easing: 'cubic-bezier(.2,.6,.3,1)' }));
  let prev = glyph.textContent, busy = null;
  const sweep = (oldText) => {
    if (busy) { busy.forEach((a) => a.finish()); }
    const old = document.createElement('div'); old.className = 'cv-old'; old.innerHTML = `<b lang="ja">${oldText}</b>`;
    cardEl.appendChild(old);
    const W = cardEl.clientWidth, sw = smear.offsetWidth || W * 0.72;
    const ez = 'cubic-bezier(.62,.04,.3,1)';
    const a1 = old.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: 900, easing: ez, fill: 'forwards' });
    const a2 = smear.animate([{ transform: `translateX(${-sw * 0.54}px)` }, { transform: `translateX(${W - sw * 0.54}px)` }], { duration: 900, easing: ez, fill: 'forwards' });
    const a3 = smear.animate([{ opacity: 0.92 }, { opacity: 0.92, offset: 0.8 }, { opacity: 0 }], { duration: 1200, easing: 'ease-in', fill: 'forwards' });
    busy = [a1, a2, a3];
    a1.onfinish = () => old.remove();
    a3.onfinish = () => { busy = null; };
    glyph.animate([{ opacity: 0, transform: 'translateY(.28em)' }, { opacity: 0, transform: 'translateY(.28em)', offset: 0.45 }, { opacity: 1, transform: 'none' }], { duration: 900, easing: E });
  };
  new MutationObserver(() => {
    const now = glyph.textContent;
    if (now === prev) return;
    const old = prev; prev = now;
    sweep(old); ripple();
  }).observe(glyph, { childList: true, characterData: true, subtree: true });
  new MutationObserver(() => {
    [...choices.children].forEach((b, k) => b.animate([{ transform: 'scale(.45)', opacity: 0 }, { transform: 'scale(1.07)', opacity: 1, offset: 0.62 }, { transform: 'scale(1)', opacity: 1 }], { duration: 620, delay: 240 + k * 150, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'backwards' }));
  }).observe(choices, { childList: true });
  ripple();
}
card();

/* ---------- 捲動浮現 ---------- */
const rvs = [document.querySelector('.cv-meyebrow'), document.querySelector('.chart-head'), document.querySelector('.legend'), document.querySelector('.chart'), document.querySelector('.setup')].filter(Boolean);
rvs.forEach((el) => el.classList.add('rv'));
if (!reduce) {
  const io = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const sib = [...e.target.parentElement.children].filter((c) => c.classList.contains('rv'));
    e.target.animate([{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: (sib.indexOf(e.target) % 2) * 140, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
  }), { threshold: 0.18 });
  rvs.forEach((el) => io.observe(el));
}
