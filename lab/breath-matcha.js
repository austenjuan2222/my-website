// 呼吸練習・抹茶風格的動態：說明區進場、捲到頂欄下方的字模糊淡出（不動原本的呼吸邏輯）
(() => {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const how = document.querySelector('.how');
  if (!still.matches) document.body.classList.add('mtjs');

  // 說明區：捲到一半以上就播進場，退回去時收起（有遲滯，避免來回閃）
  if (how) {
    if (still.matches || !('IntersectionObserver' in window)) how.classList.add('in');
    else {
      new IntersectionObserver((es) => {
        for (const e of es) {
          if (e.intersectionRatio > 0.35) how.classList.add('in');
          else if (e.intersectionRatio < 0.08) how.classList.remove('in');
        }
      }, { threshold: [0, 0.08, 0.35, 0.6] }).observe(how);
    }
  }

  if (still.matches) return;
  const bar = document.querySelector('.bar');
  const sel = '.stage>.kicker,.mt-crumb,.mt-big,.mt-copy,.mt-slide,.flower-wrap,.mt-cta,.today,.how .mt-crumb2,.mt-head,.mt-swoosh,.how h2';
  const els = [...document.querySelectorAll(sel)];
  els.forEach((el) => { el.dataset.bo = ''; });
  const seg = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  let ready = false, queued = false;
  const tick = () => {
    queued = false;
    if (!ready) return;
    const H = window.innerHeight;
    const nav = bar ? bar.getBoundingClientRect().height : 70;
    const phone = window.innerWidth <= 600;
    const a = phone ? 22 : nav * 0.9 - Math.max(70, H * 0.13) * 0.35;
    const b = phone ? 74 : nav * 0.9 + Math.max(70, H * 0.13);
    const sy = window.scrollY;
    for (const el of els) {
      const top = el.getBoundingClientRect().top;
      // 一開始就在頂欄附近的元素（例如花）當作從 b 開始算，所以不捲動時一定清楚
      const o = seg(top + Math.max(0, b - (top + sy)), a, b);
      if (o >= 1) el.style.removeProperty('--bo');
      else el.style.setProperty('--bo', o.toFixed(3));
    }
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask);
  setTimeout(() => { ready = true; ask(); }, 2300);
})();
