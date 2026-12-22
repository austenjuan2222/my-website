// 聚餐助手首屏：三個分頁切換（找店／共識／分帳）、石鍋火焰與蒸氣。原本工具 JS 不動。
const IMG = 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_192252_2d6ff731-acad-4416-b734-e45e600957e6.png&q=85&w=';
const hero = document.querySelector('.ss-hero');
if (hero) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => hero.querySelector(s);
  const tabs = [...hero.querySelectorAll('.ss-tabs button')];
  const line = $('.ss-tabline'), copy = $('.ss-copy'), dish = $('.ss-dish');
  const title = $('.ss-title'), sub = $('.ss-line'), price = $('.ss-price'), go = $('.ss-go'), out = $('.ss-n');
  let people = 4;

  const SLIDES = [
    { t: '今晚，<br>吃哪裡？', l: '附近的店、口袋名單，一鍵幫你抽。', p: () => '<b>500</b><small>m 內</small>', go: '開始找店', href: '#nearby' },
    { t: '把條件<br>放上桌', l: '預算、腳程、不吃的料理，交集一眼看完。', p: () => `<b>${people}</b><small>人一起喬</small>`, go: '喬出共識', href: '#consensus' },
    { t: '吃完，<br>一起分帳', l: '平均分或各點各的，收據即時算好。', p: () => `<b>$${Math.round(1280 / people)}</b><small>/ 人（示範 $1,280）</small>`, go: '開始分帳', href: '#bill' },
  ];
  let cur = 0;

  // 圖片：依螢幕寬挑尺寸；載入完才淡入
  const img = new Image();
  img.onload = () => { $('.ss-bowl').style.setProperty('--ss-img', `url("${img.src}")`); requestAnimationFrame(() => hero.classList.add('ss-ready')); };
  img.onerror = () => hero.classList.add('ss-ready');
  img.src = IMG + (innerWidth * devicePixelRatio > 1400 ? 1920 : 1280);

  function placeLine() {
    const b = tabs[cur], box = b.parentElement.getBoundingClientRect(), r = b.getBoundingClientRect();
    line.style.width = r.width + 'px';
    line.style.transform = `translateX(${r.left - box.left}px)`;
  }
  function render() {
    const s = SLIDES[cur];
    title.innerHTML = s.t; sub.textContent = s.l; price.innerHTML = s.p();
    go.textContent = s.go; go.setAttribute('href', s.href);
  }
  function show(i, user) {
    if (i === cur && !user) return;
    cur = (i + SLIDES.length) % SLIDES.length;
    tabs.forEach((b, k) => b.setAttribute('aria-selected', String(k === cur)));
    placeLine();
    if (reduce) { render(); return; }
    copy.classList.add('swap');
    burst();
    setTimeout(() => { render(); copy.classList.remove('swap'); }, 260);
  }
  tabs.forEach((b, k) => b.addEventListener('click', () => { stopAuto(); show(k, true); }));
  hero.querySelector('.ss-tabs').addEventListener('keydown', e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return; e.preventDefault(); stopAuto(); show(cur + d, true); tabs[cur].focus();
  });

  // 人數：同步到下方分帳的人數欄
  const setPeople = n => {
    people = Math.max(1, Math.min(20, n)); out.value = out.textContent = people;
    if (cur) price.innerHTML = SLIDES[cur].p();
  };
  $('.ss-minus').addEventListener('click', () => setPeople(people - 1));
  $('.ss-plus').addEventListener('click', () => setPeople(people + 1));
  go.addEventListener('click', () => {
    stopAuto();
    const input = document.getElementById('people');
    if (input && cur === 2) { input.value = people; input.dispatchEvent(new Event('input', { bubbles: true })); }
  });

  // 自動輪播，有人操作就停
  let timer = reduce ? 0 : setInterval(() => show(cur + 1), 6500);
  function stopAuto() { if (timer) { clearInterval(timer); timer = 0; } }
  hero.addEventListener('pointerdown', stopAuto, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAuto(); });

  // 火焰：疊加混色的粒子，從鍋緣往上竄
  const cv = $('.ss-fire'), ctx = cv.getContext('2d');
  let parts = [], raf = 0;
  function size() {
    const r = cv.getBoundingClientRect(), k = Math.min(devicePixelRatio, 1.5);
    cv.width = Math.max(1, r.width * k); cv.height = Math.max(1, r.height * k);
  }
  function burst() {
    if (reduce) return;
    size();
    dish.classList.remove('pop'); void dish.offsetWidth; dish.classList.add('pop');
    const W = cv.width, H = cv.height;
    for (let i = 0; i < 170; i++) {
      const a = Math.random() * Math.PI * 2;
      const rx = W * 0.3, ry = H * 0.17;
      parts.push({
        x: W * 0.52 + Math.cos(a) * rx * (0.75 + Math.random() * 0.35),
        y: H * 0.56 + Math.sin(a) * ry,
        vx: Math.cos(a) * (0.6 + Math.random() * 1.6) * (W / 700),
        vy: -(1.4 + Math.random() * 3.2) * (H / 600),
        r: (18 + Math.random() * 46) * (W / 900),
        life: 0, max: 40 + Math.random() * 40,
      });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    parts = parts.filter(p => p.life < p.max);
    for (const p of parts) {
      p.life++; p.x += p.vx; p.y += p.vy; p.vy *= 0.985; p.vx *= 0.97;
      const t = p.life / p.max, r = p.r * (1 - t * 0.55);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      const a = (1 - t) * 0.55;
      g.addColorStop(0, `rgba(255,${220 - t * 120 | 0},${120 - t * 100 | 0},${a})`);
      g.addColorStop(0.45, `rgba(255,${120 - t * 60 | 0},20,${a * 0.6})`);
      g.addColorStop(1, 'rgba(120,20,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    raf = parts.length ? requestAnimationFrame(tick) : 0;
    if (!raf) ctx.clearRect(0, 0, W, H);
  }

  // 下方步驟卡捲到時浮現
  if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
    document.querySelectorAll('.ct-step-head, .ct-grid, .ct-section-top').forEach(el => { el.classList.add('ct-reveal'); io.observe(el); });
  }

  addEventListener('resize', placeLine);
  (document.fonts?.ready || Promise.resolve()).then(placeLine);
  placeLine();
  if (!reduce) setTimeout(burst, 650);
}
