// 極光琴首屏與引言段：地球弧、開始演奏鈕、聲音圈、彩虹隨捲動升起。原本 aurora.js 不動。
const IMG = 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260715_015443_a695a5b2-dfbf-461e-acc6-a3f5e5d87e86.png&q=85&w=';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = document.getElementById('stage');
const hero = document.getElementById('hero');

if (stage && hero) {
  // 地球圖：載入完才淡入；失敗就只留大氣光暈
  const img = new Image();
  img.onload = () => { stage.querySelector('.sr-globe')?.style.setProperty('--sr-img', `url("${img.src}")`); stage.classList.add('sr-ready'); };
  img.src = IMG + (innerWidth * devicePixelRatio > 1600 ? 1920 : 1280);

  if (!reduce) { document.body.classList.add('sr-boot'); setTimeout(() => document.body.classList.remove('sr-boot'), 2600); }

  // 開始演奏：用鍵盤快捷鍵彈一段上行琶音（原本的 A–L 彈音邏輯）
  const begin = hero.querySelector('.sr-begin');
  begin?.addEventListener('click', () => {
    const keys = ['a', 'd', 'g', 'j', 'l'];
    keys.forEach((k, i) => setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), reduce ? 0 : i * 140));
    begin.blur();
  });

  // 開始彈之後，地球變淡，讓光弦更清楚
  new MutationObserver(() => stage.classList.toggle('playing', hero.classList.contains('gone')))
    .observe(hero, { attributes: true, attributeFilter: ['class'] });

  // 左下聲音圈：鏡像原本的聲音鈕
  const listen = stage.querySelector('.sr-listen');
  const sound = document.getElementById('sound');
  if (listen && sound) {
    const sync = () => listen.setAttribute('aria-pressed', sound.getAttribute('aria-pressed') === 'true' && hero.classList.contains('gone') ? 'true' : 'false');
    listen.addEventListener('click', () => {
      if (!hero.classList.contains('gone')) { begin?.click(); setTimeout(sync, 50); return; }
      sound.click();
    });
    new MutationObserver(sync).observe(sound, { attributes: true, attributeFilter: ['aria-pressed'] });
    new MutationObserver(sync).observe(hero, { attributes: true, attributeFilter: ['class'] });
    sync();
  }
}

// 引言：逐字拆開，捲動時亮起；彩虹弧跟著捲動升起
const sky = document.querySelector('.sr-sky');
if (sky) {
  const p = sky.querySelector('.sr-quote p');
  const bow = sky.querySelector('.sr-rainbow');
  let words = [];
  if (p && !reduce) {
    const text = p.textContent;
    p.setAttribute('aria-label', text);
    p.innerHTML = [...text].map(ch => `<span class="w" aria-hidden="true">${ch}</span>`).join('');
    words = [...p.querySelectorAll('.w')];
  }
  let ticking = false;
  const update = () => {
    ticking = false;
    const r = sky.getBoundingClientRect(), vh = innerHeight;
    const t = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.95)));
    if (bow && !reduce) {
      bow.style.setProperty('--rise', `${(1 - t) * 34}%`);
      bow.style.setProperty('--grow', (0.86 + t * 0.14).toFixed(3));
      bow.style.setProperty('--o', Math.min(1, t * 1.4).toFixed(3));
    }
    if (words.length) {
      const lit = Math.round(Math.min(1, Math.max(0, (t - 0.35) / 0.5)) * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < lit));
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  update();
}
