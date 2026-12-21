// 圖片壓縮・老相機店風格的動態：頂欄捲動變毛玻璃、壓縮完成時閃一下閃光燈、新卡片落下
(() => {
  const bar = document.querySelector('.bar');
  const onScroll = () => bar && bar.classList.toggle('scrolled', window.scrollY > 40);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const list = document.getElementById('list');
  if (!list || !('MutationObserver' in window)) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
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
