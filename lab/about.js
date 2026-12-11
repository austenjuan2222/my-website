// 關於頁的動態：照 Maya Lind Profile prompt（一個時鐘驅動所有小動畫），內容換成阮孟杰自己的
import { works } from './works.js?v=20261211b';

const $ = s => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');
document.getElementById('year').textContent = new Date().getFullYear();

// 舞台縮放：1440×960 整塊塞進視窗，不裁切
const stage = $('#stage');
const narrow = () => innerWidth <= 820;
function fit() { stage.style.setProperty('--s', narrow() ? 1 : Math.min(innerWidth / 1440, innerHeight / 960)); }
fit(); addEventListener('resize', fit);

// 進場：依 DOM 順序錯開 80ms（下方區塊捲到才出現）
const rise = [...document.querySelectorAll('[data-rise]')];
const inStage = el => stage.contains(el);
rise.filter(inStage).forEach((el, i) => setTimeout(() => el.classList.add('risen'), reduced ? 0 : 120 + i * 80));
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('risen'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' }) : null;
rise.filter(el => !inStage(el)).forEach(el => io ? io.observe(el) : el.classList.add('risen'));

// 語音條：78 根固定亂數高度的波形，中間兩段大聲；點一下叫小鞭出來聊天
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const wave = $('#wave'), BARS = 78, bars = [];
for (let i = 0; i < BARS; i++) {
  const burst = Math.exp(-((i - 22) ** 2) / 30) + Math.exp(-((i - 55) ** 2) / 22);
  const h = 4 + rnd() * 9 + burst * 16;
  const b = document.createElement('i'); b.style.height = h.toFixed(1) + 'px'; wave.appendChild(b); bars.push(b);
}
const voice = $('#voice');
voice.addEventListener('click', () => {
  const hit = document.querySelector('.pet-hit');
  if (hit) hit.click();
});

// 正在玩：8 件作品輪流，前後切換、播放暫停
const pImg = $('#pImg'), pAlbum = $('#pAlbum'), pTitle = $('#pTitle'), pSub = $('#pSub'), pFill = $('#pFill'), pNow = $('#pNow'), pToggle = $('#pToggle');
const TRACK = 192;
let wi = 0, playing = !reduced, songT = 34;
function showWork(i) {
  wi = (i + works.length) % works.length;
  const w = works[wi];
  pImg.src = w.img; pImg.alt = w.title + ' 海報'; pAlbum.href = w.href;
  pTitle.textContent = w.title; pSub.textContent = w.code + ' · ' + String(wi + 1).padStart(2, '0') + '/' + works.length;
  songT = 0;
  syncPlayer();
}
// 播放器畫面：每幀與每次按鈕都同步（減少動態時沒有主迴圈，靠這裡更新）
function syncPlayer() {
  pFill.style.width = (songT / TRACK * 100).toFixed(2) + '%';
  pNow.textContent = mmss(songT);
  pToggle.classList.toggle('paused', !playing); pToggle.setAttribute('aria-label', playing ? '暫停' : '播放');
}
$('#pPrev').addEventListener('click', () => showWork(wi - 1));
$('#pNext').addEventListener('click', () => showWork(wi + 1));
pToggle.addEventListener('click', () => { playing = !playing; syncPlayer(); });
function mmss(t) { return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }

// 正在追：最新一則法說會新聞（也填下方清單）
fetch('news.json', { cache: 'no-store' })
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(items => {
    const list = $('#news-list'); list.innerHTML = '';
    if (!items.length) { list.innerHTML = '<p class="muted">目前沒有新聞</p>'; return; }
    const first = items[0];
    $('#rTitle').textContent = first.title.replace(/\s*-\s*[^-]+$/, '');
    $('#rSub').textContent = (first.date ? new Date(first.date).toLocaleDateString('zh-TW') + ' · ' : '') + '共 ' + items.length + ' 則法說會快訊';
    for (const n of items) {
      const a = document.createElement('a'); a.href = n.link; a.target = '_blank'; a.rel = 'noopener';
      const t = document.createElement('span'); t.textContent = n.title;
      const d = document.createElement('time'); d.textContent = n.date ? new Date(n.date).toLocaleDateString('zh-TW') : '';
      a.append(t, d); list.append(a);
    }
  })
  .catch(() => { $('#news-list').innerHTML = '<p class="muted">新聞還沒產生，機器人第一次跑完就會出現</p>'; });

// 台北地圖：程式畫的淡色街道＋淡水河、基隆河
(function drawMap() {
  const svg = $('#mapSvg'); let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ns = 'http://www.w3.org/2000/svg';
  const line = (d, w, c) => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); p.setAttribute('stroke', c); p.setAttribute('stroke-width', w); p.setAttribute('fill', 'none'); svg.appendChild(p); };
  for (let i = 0; i < 26; i++) { const y = r() * 236, a = (r() - .5) * 40; line(`M-10 ${y} L360 ${y + a}`, .6 + r() * .9, 'rgba(231,228,238,.09)'); }
  for (let i = 0; i < 30; i++) { const x = r() * 348, a = (r() - .5) * 50; line(`M${x} -10 L${x + a} 250`, .6 + r() * .9, 'rgba(231,228,238,.09)'); }
  line('M40 -10 C60 60 20 110 52 160 S80 230 70 250', 9, 'rgba(120,150,190,.16)');
  line('M52 160 C110 150 160 175 220 150 S320 120 360 135', 7, 'rgba(120,150,190,.14)');
  line('M-10 120 L360 96', 2.2, 'rgba(231,228,238,.16)');
  line('M190 -10 L172 250', 2.2, 'rgba(231,228,238,.16)');
  const dot = document.createElementNS(ns, 'circle'); dot.setAttribute('cx', 150); dot.setAttribute('cy', 82); dot.setAttribute('r', 4); dot.setAttribute('fill', '#EE6A1F'); svg.appendChild(dot);
})();

// 我怎麼做：每 1.9 秒換一步，點了停 6 秒
const STEPS = [
  ['01 找問題', '從生活裡的小麻煩出發：午餐吃什麼、聚餐分帳、穿搭靈感，先想清楚誰會用、在哪裡用。'],
  ['02 快速原型', '用 Vibe Coding 和 AI 協作，一天內先做出能動的版本，再慢慢補細節。'],
  ['03 實際測試', '拿給同學用自己的手機試，找出看不懂、按不到、會卡住的地方。'],
  ['04 上線改版', '放上 GitHub Pages 讓大家用，依回饋持續修，畫面和速度都要顧到。']
];
const howText = $('#howText'), segBtns = [...document.querySelectorAll('#seg button')], segPill = $('.segpill');
let step = 0, holdUntil = 0, nextStepAt = 1900;
function setStep(i, animate = true) {
  step = i;
  segBtns.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; });
  segPill.style.transform = `translateX(${i * 100}%)`;
  const swap = () => { howText.setAttribute('aria-labelledby', 'step-tab-' + i); howText.querySelector('h2').textContent = STEPS[i][0]; howText.querySelector('p').textContent = STEPS[i][1]; };
  if (!animate || reduced) { swap(); return; }
  howText.classList.add('out');
  setTimeout(() => {
    swap(); howText.classList.remove('out'); howText.classList.add('in');
    requestAnimationFrame(() => requestAnimationFrame(() => howText.classList.remove('in')));
  }, 420);
}
const howCard = howText.closest('section');
howText.setAttribute('role', 'tabpanel');
segBtns.forEach((b, k) => {
  b.id = 'step-tab-' + k; b.setAttribute('aria-controls', 'howText');
  b.addEventListener('click', () => { setStep(k); holdUntil = performance.now() + 6000; });
  // 左右鍵切換步驟（tab 元件的標準操作）
  b.addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (step + d + STEPS.length) % STEPS.length;
    setStep(n); segBtns[n].focus(); holdUntil = performance.now() + 6000;
  });
});
setStep(0, false);

// 一個時鐘驅動全部
const tl = $('#tl');
// 清單複製一份，無縫往上漂；複製的那份不給螢幕閱讀器、也不能 Tab 到
[...tl.children].forEach(li => {
  const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true');
  c.querySelectorAll('a,button').forEach(el => { el.tabIndex = -1; });
  tl.append(c);
});
const tlMask = tl.parentElement;
let t0 = performance.now(), last = t0, drift = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  const T = (now - t0) / 1000;
  // 語音條：1.3 秒開始，32 秒一輪
  const vp = Math.max(0, (T - 1.3) % 33) / 32;
  const head = vp * BARS;
  for (let i = 0; i < BARS; i++) {
    const on = i < head; bars[i].classList.toggle('on', on);
    const near = Math.max(0, 1 - Math.abs(i - head) / 4);
    bars[i].style.transform = `scaleY(${(1 + .55 * near * Math.abs(Math.sin(T * 9 + i))).toFixed(3)})`;
  }
  // 經歷清單漂移 9px/s
  if (!tlMask.matches(':hover, :focus-within')) drift += 9 * dt;
  const half = tl.scrollHeight / 2;
  if (half > 0) { drift %= half; tl.style.transform = `translateY(${-drift.toFixed(2)}px)`; }
  // 正在玩：時間前進，播完換下一件
  if (playing) { songT += dt; if (songT >= TRACK) showWork(wi + 1); }
  syncPlayer();
  // 步驟自動前進（滑鼠移入或鍵盤焦點在卡片上時暫停）
  if (howCard.matches(':hover, :focus-within')) holdUntil = Math.max(holdUntil, now + 1900);
  if (now - t0 > nextStepAt && now > holdUntil) { setStep((step + 1) % STEPS.length); nextStepAt = now - t0 + 1900; }
}
if (reduced) {
  bars.forEach(b => b.classList.add('on'));
  syncPlayer();
  // 沒有主迴圈：按播放後每秒走一格，不做其他動畫
  setInterval(() => { if (!playing) return; songT += 1; if (songT >= TRACK) showWork(wi + 1); syncPlayer(); }, 1000);
} else requestAnimationFrame(frame);
