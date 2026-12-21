// 聚餐助手：吸頂步驟列跟著捲動標示目前步驟
const links = [...document.querySelectorAll('.ct-steps a[data-step]')];
const sections = links.map(a => document.getElementById(a.dataset.step)).filter(Boolean);
function update() {
    const y = window.scrollY + window.innerHeight * 0.35;
    let current = null;
    for (const s of sections) if (s.offsetTop <= y) current = s.id;
    links.forEach(a => { const on = a.dataset.step === current; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
}
let ticking = false;
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; update(); }); } }, { passive: true });
addEventListener('resize', update);
update();
