(() => {
  const steps = [...document.querySelectorAll('.step')];
  const btn = document.getElementById('present');
  const bar = document.getElementById('pbar');
  const count = document.getElementById('pcount');
  let cur = 0;
  let presenting = false;

  function show(i, focus) {
    cur = Math.max(0, Math.min(steps.length - 1, i));
    steps.forEach((s, k) => s.classList.toggle('cur', k === cur));
    count.textContent = (cur + 1) + ' / ' + steps.length;
    if (presenting) steps[cur].focus({ preventScroll: true });
    else if (focus) steps[cur].focus({ preventScroll: false }), steps[cur].scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }

  async function setPresent(on) {
    presenting = on;
    document.body.classList.toggle('presenting', on);
    bar.hidden = !on;
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? '離開發表模式' : '發表模式';
    if (on) {
      show(cur);
      try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); } catch (e) {}
    } else {
      if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (e) {} }
      show(cur, true);
    }
  }

  btn.addEventListener('click', () => setPresent(!presenting));
  document.getElementById('exit').addEventListener('click', () => setPresent(false));
  document.getElementById('prev').addEventListener('click', () => show(cur - 1));
  document.getElementById('next').addEventListener('click', () => show(cur + 1));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && presenting) setPresent(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' && presenting || e.key === 'PageDown' && presenting) { e.preventDefault(); show(cur + 1, true); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' && presenting || e.key === 'PageUp' && presenting) { e.preventDefault(); show(cur - 1, true); }
    else if (e.key === 'Escape' && presenting) setPresent(false);
    else if ((e.key === 'p' || e.key === 'P') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) setPresent(!presenting);
  });

  // 捲動時標示目前卡片、淡入
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((en) => {
      if (en.isIntersecting) {
        en.target.classList.add('seen');
      }
    }), { threshold: 0.4 });
    steps.forEach((s) => io.observe(s));
  } else steps.forEach((s) => s.classList.add('seen'));
  steps[0].classList.add('cur');
  count.textContent = '1 / ' + steps.length;
})();
