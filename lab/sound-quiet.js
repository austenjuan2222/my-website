// 聲景混音台・Quietpress 風格的動態：Now Playing 小卡、上下一組、喜歡、往下捲的浮現（不動原本的混音邏輯）
(() => {
  const $ = (id) => document.getElementById(id);
  const presets = $('presets'), timer = $('timer');
  const title = $('qp-title'), prog = $('qp-prog'), el = $('qp-el'), rem = $('qp-rem'), like = $('qp-like');
  if (!presets || !title) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const current = () => presets.querySelector('button[aria-checked="true"]');
  const mins = () => { const b = timer && timer.querySelector('button[aria-checked="true"]'); return b ? Number(b.dataset.t) || 0 : 0; };
  const likes = (() => { try { return new Set(JSON.parse(localStorage.getItem('qp-likes') || '[]')); } catch { return new Set(); } })();

  let since = 0, acc = 0;
  const isPlaying = () => document.body.classList.contains('playing');
  const elapsed = () => acc + (since ? (Date.now() - since) / 1000 : 0);

  const paint = () => {
    const c = current();
    const name = c ? c.textContent.trim() : '自訂混音';
    title.textContent = name;
    like.setAttribute('aria-pressed', String(likes.has(name)));
    const t = elapsed(), m = mins();
    el.textContent = fmt(t);
    if (m) { rem.textContent = `-${fmt(m * 60 - t)}`; prog.style.width = `${Math.min(100, (t / (m * 60)) * 100)}%`; }
    else { rem.textContent = '不關'; prog.style.width = `${((t % 60) / 60) * 100}%`; }
  };

  new MutationObserver(() => {
    const p = isPlaying();
    if (p && !since) since = Date.now();
    if (!p && since) { acc = 0; since = 0; }
    paint();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(paint).observe(presets, { attributes: true, subtree: true, attributeFilter: ['aria-checked'], childList: true });
  if (timer) new MutationObserver(() => { if (since) { acc = 0; since = Date.now(); } paint(); }).observe(timer, { attributes: true, subtree: true, attributeFilter: ['aria-checked'] });
  setInterval(() => { if (since) paint(); }, 1000);

  const step = (d) => {
    const bs = [...presets.querySelectorAll('button[data-p]')];
    if (!bs.length) return;
    const i = bs.indexOf(current());
    const n = i < 0 ? (d > 0 ? 0 : bs.length - 1) : (i + d + bs.length) % bs.length;
    bs[n].click();
  };
  $('qp-prev').addEventListener('click', () => step(-1));
  $('qp-next').addEventListener('click', () => step(1));
  like.addEventListener('click', () => {
    const name = title.textContent;
    if (likes.has(name)) likes.delete(name); else likes.add(name);
    try { localStorage.setItem('qp-likes', JSON.stringify([...likes])); } catch { /* 無痕模式存不了就算了 */ }
    paint();
  });
  paint();

  // 往下捲：選項列和八張磁磚依序浮上來
  if (still.matches || !('IntersectionObserver' in window)) return;
  document.body.classList.add('qpjs');
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add('qp-in'); io.unobserve(e.target); }
  }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
  const watch = () => {
    const items = [document.querySelector('.presets'), ...document.querySelectorAll('#layers .tile')].filter(Boolean);
    items.forEach((n, i) => {
      if (n.classList.contains('qp-rv')) return;
      n.classList.add('qp-rv');
      n.style.setProperty('--d', `${(i % 4) * 0.08}s`);
      io.observe(n);
    });
  };
  watch();
  new MutationObserver(watch).observe($('layers'), { childList: true });
})();
