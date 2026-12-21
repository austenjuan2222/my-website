// 圖片壓縮・老相機店風格的動態：頂欄捲動變毛玻璃、鏡頭環跟著捲動與畫質轉動、光圈值讀數、取景框游標膠囊、壓縮完成閃光燈
(() => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const bar = document.querySelector('.bar');
  const q = document.getElementById('quality');
  const fOut = document.getElementById('ap-f');
  const drop = document.getElementById('drop');

  // 畫質 30–100 對應光圈 f/16 – f/1.4（畫質越高，光圈開越大）
  const STOPS = ['16', '11', '8', '5.6', '4', '2.8', '2', '1.4'];
  const fOf = (v) => STOPS[Math.round(((Math.min(100, Math.max(30, v)) - 30) / 70) * (STOPS.length - 1))];
  let shown = '';
  const scramble = (target) => {
    if (!fOut || target === shown) return;
    shown = target;
    if (still.matches) { fOut.textContent = `f/${target}`; return; }
    const chars = '0123456789./';
    const t0 = performance.now();
    const run = (t) => {
      if (shown !== target) return;
      if (t - t0 >= 300) { fOut.textContent = `f/${target}`; return; }
      fOut.textContent = 'f/' + [...target].map(() => chars[Math.floor(Math.random() * chars.length)]).join('');
      requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  };

  // 鏡頭環角度：捲動帶著轉，調畫質時像在轉對焦環
  let goal = 0, cur = 0, raf = 0, last = 0;
  const target = () => -window.scrollY * 0.06 + (q ? (Number(q.value) - 80) * 1.4 : 0);
  const loop = (t) => {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    cur += (goal - cur) * (1 - Math.exp(-dt * 9));
    root.style.setProperty('--rot', `${cur.toFixed(2)}deg`);
    if (Math.abs(goal - cur) > 0.02) raf = requestAnimationFrame(loop); else { raf = 0; last = 0; }
  };
  const turn = () => {
    goal = target();
    if (still.matches) { cur = goal; root.style.setProperty('--rot', `${cur}deg`); return; }
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const onScroll = () => { if (bar) bar.classList.toggle('scrolled', window.scrollY > 40); turn(); };
  window.addEventListener('scroll', onScroll, { passive: true });
  if (q) {
    q.addEventListener('input', () => { scramble(fOf(Number(q.value))); turn(); });
    scramble(fOf(Number(q.value)));
    setTimeout(() => scramble(fOf(Number(q.value))), 400); // 原本的腳本會從記憶讀回畫質
  }
  onScroll();

  // 上傳區：跟著游標的「選照片」膠囊
  if (drop && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    drop.addEventListener('pointermove', (e) => {
      const r = drop.getBoundingClientRect();
      drop.style.setProperty('--mx', `${e.clientX - r.left + 14}px`);
      drop.style.setProperty('--my', `${e.clientY - r.top + 14}px`);
      drop.classList.add('ap-hov');
    });
    drop.addEventListener('pointerleave', () => drop.classList.remove('ap-hov'));
  }

  // 往下捲：結果區、頁尾字標浮上來
  if (!still.matches && 'IntersectionObserver' in window) {
    document.body.classList.add('apjs');
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }, { threshold: 0.12 });
    document.querySelectorAll('.ap-mark').forEach((n) => { n.classList.add('ap-rv'); io.observe(n); });
  }

  // 壓縮完成：閃一下閃光燈，新卡片像沖洗出來的照片一樣落下
  const list = document.getElementById('list');
  if (!list || !('MutationObserver' in window)) return;
  let flashT = 0;
  const flash = () => {
    if (still.matches || Date.now() - flashT < 800) return;
    flashT = Date.now();
    const f = document.createElement('div');
    f.className = 'ap-flash';
    document.body.appendChild(f);
    const a = f.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.25 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    a.onfinish = () => f.remove();
  };
  new MutationObserver((recs) => {
    let added = false;
    for (const r of recs) for (const n of r.addedNodes) {
      if (n.nodeType === 1 && n.classList.contains('item')) {
        n.classList.add('fresh');
        n.addEventListener('animationend', () => n.classList.remove('fresh'), { once: true });
        added = true;
      }
    }
    if (added) flash();
  }).observe(list, { childList: true });
})();
