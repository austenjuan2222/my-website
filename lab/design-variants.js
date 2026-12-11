// 兩種設計版本（Shelf / Digital Director）共用邏輯。
// 作品資料全部來自既有 lab/works.js 的七件作品；不新增、不捏造項目。
import { works as rawWorks } from './works.js?v=20261212a';

const base = document.documentElement.dataset.base || '';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const withBase = (p) => base + p;

// 色碼、上架分類與短標題：依作品 id 對應（順序與內容仍以 works.js 為準）。
const META = {
  aiot:    { accent: '#1F3FB0', group: 'research',    short: '國道車速預報', label: 'AIoT 研究 · 2024—現在' },
  fitting: { accent: '#B55242', group: 'interactive', short: '穿搭試驗室',   label: '互動體驗 · 玻璃試衣間' },
  fighter: { accent: '#141414', group: 'interactive', short: '極限街頭對決', label: '瀏覽器遊戲 · 鍵盤與觸控' },
  rps:     { accent: '#7A4FA3', group: 'interactive', short: '線上猜拳對決', label: '即時連線 · Firebase' },
  weather: { accent: '#2E7D8C', group: 'tools',       short: '台北天氣預報', label: '生活資訊 · Open-Meteo' },
  pet:     { accent: '#C77B29', group: 'interactive', short: '火柴人小鞭',   label: '網站寵物 · 住在關於頁' },
  table:   { accent: '#8C2F4A', group: 'tools',       short: '聚餐助手',     label: '生活工具 · 找餐廳與分帳' },
};

const works = rawWorks.map((w) => {
  const meta = META[w.id] || { accent: '#555', group: 'tools', short: w.code, label: w.code };
  // 作品標題、說明與連結直接採用 works.js 正規資料。
  return {
    ...w,
    ...meta,
    href: withBase(w.href),
    img: withBase(w.img),
  };
});

const $ = (s, r = document) => r.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');

document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

/* ================= Shelf 版 ================= */
const GROUPS = [
  { id: 'all', label: 'All / 全部' },
  { id: 'research', label: 'AIoT 研究' },
  { id: 'interactive', label: '互動作品' },
  { id: 'tools', label: '生活工具' },
];

function initShelf() {
  const track = $('#shelfTrack');
  const tabsEl = $('#shelfTabs');
  if (!track) return;

  let filter = 'all';
  let visible = [...works];
  let selectedId = works[0].id;

  // 頁籤
  tabsEl.querySelector('nav')?.insertAdjacentHTML('afterbegin', '<span class="tab-ind" aria-hidden="true"></span>');
  tabsEl.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      tabsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      filter = btn.dataset.group;
      visible = filter === 'all' ? [...works] : works.filter((w) => w.group === filter);
      if (!visible.some((w) => w.id === selectedId)) selectedId = visible[0].id;
      renderSpines();
      select(selectedId, 0);
      moveIndicator(btn);
    });
  });
  const moveIndicator = (btn) => {
    const ind = tabsEl.querySelector('.tab-ind');
    if (!ind || !btn) return;
    ind.style.width = `${btn.offsetWidth}px`;
    ind.style.transform = `translateX(${btn.offsetLeft}px)`;
  };

  function renderSpines() {
    track.innerHTML = visible.map((w) => `
      <button type="button" class="spine" data-id="${w.id}" style="--accent:${w.accent}"
        aria-label="${w.title}（${w.label}）">
        <span class="spine-view" aria-hidden="true">
          <img src="${w.img}" alt="" loading="lazy">
          <span class="spine-title">${w.short}</span>
          <span class="spine-code">${w.code}</span>
          <span class="spine-badge">MJ</span>
        </span>
        <span class="cover-view" aria-hidden="true">
          <img src="${w.img}" alt="">
          <span class="cv-top"><small>MENG-JIE · ${w.code}</small></span>
          <span class="cv-badge">VHS</span>
        </span>
      </button>`).join('');
    track.querySelectorAll('.spine').forEach((el) => {
      el.addEventListener('click', () => select(el.dataset.id, 0));
      el.addEventListener('pointerenter', () => { el.style.borderColor = 'var(--ink)'; });
    });
  }

  function slideLine(el, text) {
    if (!el) return;
    el.textContent = text;
    if (reduced.matches) return;
    el.classList.remove('slide');
    void el.offsetWidth; // 重啟動畫
    el.classList.add('slide');
  }

  function select(id, dir = 0) {
    selectedId = id;
    const idx = visible.findIndex((w) => w.id === id);
    const w = visible[idx] || works[0];
    // 書脊狀態與扇形排列（依與選中作的距離微傾）
    track.querySelectorAll('.spine').forEach((el, i) => {
      const d = i - idx;
      const active = el.dataset.id === id;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-current', active ? 'true' : 'false');
      if (reduced.matches) { el.style.transform = ''; return; }
      el.style.transform = active
        ? 'translateY(-16px) rotate(-1.5deg)'
        : `translateY(${Math.min(Math.abs(d) * 3, 10)}px) rotate(${Math.max(-6, Math.min(6, d * -2.2))}deg)`;
    });
    // caption 與資訊
    slideLine($('#capTitle'), w.title);
    slideLine($('#capSub'), `${w.code} / ${w.short}`);
    const yearEl = $('#capYear');
    if (yearEl) slideLine(yearEl, `${w.label} · ${pad(idx + 1)} / ${pad(visible.length)}`);
    const descEl = $('#infoDesc');
    if (descEl) descEl.textContent = w.desc;
    const metaEl = $('#infoMeta');
    if (metaEl) metaEl.textContent = w.label;
    const openEl = $('#infoOpen');
    if (openEl) { openEl.href = w.href; }
    const activeSpine = track.querySelector(`[data-id="${id}"]`);
    activeSpine?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduced.matches ? 'auto' : 'smooth' });
  }

  const step = (n) => {
    const idx = visible.findIndex((w) => w.id === selectedId);
    const next = visible[(idx + n + visible.length) % visible.length];
    select(next.id, n);
  };

  $('#shelfPrev')?.addEventListener('click', () => step(-1));
  $('#shelfNext')?.addEventListener('click', () => step(1));

  // 鍵盤方向鍵（輸入控件除外）
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); select(visible[0].id, -1); }
    else if (e.key === 'End') { e.preventDefault(); select(visible[visible.length - 1].id, 1); }
  });

  // 指標光影與舞台微傾：只在桌機指標移動時更新 CSS 變數（rAF 節流），減少動態時不啟動。
  const wrapEl = track.closest('.shelf-wrap');
  let dragPx = null;
  let suppressClick = false;
  if (wrapEl && !reduced.matches && window.matchMedia('(pointer:fine)').matches) {
    let raf = 0, tx = 0, ty = 0;
    wrapEl.addEventListener('pointermove', (e) => {
      if (dragPx?.moved) return;
      const r = wrapEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        wrapEl.style.setProperty('--plx', tx.toFixed(3));
        wrapEl.style.setProperty('--ply', ty.toFixed(3));
        wrapEl.style.setProperty('--mx', `${((tx + 0.5) * 100).toFixed(1)}%`);
        wrapEl.style.setProperty('--my', `${((ty + 0.5) * 100).toFixed(1)}%`);
      });
    });
    wrapEl.addEventListener('pointerleave', () => {
      wrapEl.style.setProperty('--plx', '0');
      wrapEl.style.setProperty('--ply', '0');
    });
  }

  // 拖曳滑動書架：拖曳時直接捲動書架，放開依速度投影步數並吸附到選中作（select 會捲到置中）。
  const spinePitch = () => {
    const sp = track.querySelectorAll('.spine');
    return sp.length > 1 ? Math.max(40, Math.abs(sp[1].offsetLeft - sp[0].offsetLeft)) : 64;
  };
  track.addEventListener('pointerdown', (e) => {
    dragPx = { x: e.clientX, t: performance.now(), scroll: track.scrollLeft, moved: false, vx: 0, lastX: e.clientX, lastT: performance.now() };
  });
  track.addEventListener('pointermove', (e) => {
    if (!dragPx || e.pointerType !== 'mouse') return;
    const dx = e.clientX - dragPx.x;
    if (Math.abs(dx) > 6) dragPx.moved = true;
    if (!dragPx.moved) return;
    track.scrollLeft = dragPx.scroll - dx;
    const now = performance.now(), dt = now - dragPx.lastT;
    if (dt > 0) { dragPx.vx = (e.clientX - dragPx.lastX) / dt; dragPx.lastX = e.clientX; dragPx.lastT = now; }
  });
  const endDrag = (e, cancelled) => {
    if (!dragPx) return;
    const d = dragPx;
    dragPx = null;
    if (!d.moved) return;
    suppressClick = true;
    const dx = e.clientX - d.x;
    const projected = reduced.matches ? dx : dx + d.vx * 160;
    const steps = Math.max(-3, Math.min(3, Math.round(-projected / spinePitch())));
    if (!cancelled && steps !== 0) step(steps);
    else select(selectedId, 0); // 取消或力道不足：吸附回目前選中作
  };
  track.addEventListener('pointerup', (e) => endDrag(e, false));
  track.addEventListener('pointercancel', (e) => endDrag(e, true));
  track.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); }
  }, true);

  // 觸控板橫向滾輪：累積水平位移過門檻切一件，冷卻避免連跳。
  let wheelAcc = 0, wheelCool = 0;
  track.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) < 4) return;
    wheelAcc += e.deltaX;
    const now = performance.now();
    if (Math.abs(wheelAcc) > 60 && now > wheelCool) {
      step(wheelAcc > 0 ? 1 : -1);
      wheelAcc = 0;
      wheelCool = now + 280;
    }
  }, { passive: true });

  // 下方完整作品清單（同七件，皆為真實連結）
  const grid = $('#shelfWorksGrid');
  if (grid) {
    grid.innerHTML = works.map((w) => `
      <a class="shelf-work" href="${w.href}">
        <img src="${w.img}" alt="${w.title} 海報" loading="lazy">
        <span class="wtx"><span class="lbl" style="color:${w.accent}">${w.code} · ${w.label}</span>
        <h3>${w.title}</h3><p>${w.desc}</p></span>
      </a>`).join('');
  }

  renderSpines();
  select(selectedId, 0);
  requestAnimationFrame(() => moveIndicator(tabsEl.querySelector('button[aria-pressed="true"]')));
  window.addEventListener('resize', () => moveIndicator(tabsEl.querySelector('button[aria-pressed="true"]')));
}

/* ================= Director 版 ================= */
// Hero 資料節點網：程序化節點＋連線＋沿線脈衝（呼應 AIoT 感測網路），單一 rAF 時鐘；
// 離屏、分頁隱藏或減少動態時停止（減少動態只畫一幀靜態）。節點上限桌機 60、手機 30，DPR 上限 2。
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function initDirectorNet(hero, canvas) {
  if (!hero || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const rand = mulberry32(20261212);
  const mobileMq = window.matchMedia('(max-width: 760px)');
  let nodes = [], edges = [], pulses = [], W = 0, H = 0, raf = 0, running = false, inView = true, lastT = 0;

  function build() {
    const limit = mobileMq.matches ? 30 : 60;
    const count = Math.min(limit, Math.max(14, Math.round(W * H / 26000)));
    nodes = Array.from({ length: count }, () => ({
      x: rand(), y: rand(), r: 1.4 + rand() * 1.6,
      accent: rand() < 0.22, ph: rand() * Math.PI * 2, sp: 0.4 + rand() * 0.8,
    }));
    edges = [];
    const thresh = Math.min(W, H) * 0.24 || 180;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const dx = (nodes[i].x - nodes[j].x) * W, dy = (nodes[i].y - nodes[j].y) * H;
      if (dx * dx + dy * dy < thresh * thresh) edges.push([i, j]);
    }
    pulses = [];
  }

  function pos(n, t) {
    const drift = reduced.matches ? 0 : 1;
    return {
      x: n.x * W + Math.sin(t * 0.001 * n.sp + n.ph) * 4 * drift,
      y: n.y * H + Math.cos(t * 0.001 * n.sp * 0.8 + n.ph) * 4 * drift,
    };
  }

  function draw(t) {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    const pts = nodes.map((n) => pos(n, t));
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    for (const [i, j] of edges) { ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); }
    ctx.stroke();
    for (let i = 0; i < nodes.length; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, nodes[i].r, 0, 6.2832);
      ctx.fillStyle = nodes[i].accent ? 'rgba(248,113,113,0.95)' : 'rgba(255,255,255,0.8)';
      ctx.fill();
    }
    for (const pu of pulses) {
      const a = pts[pu.a], b = pts[pu.b];
      const x = a.x + (b.x - a.x) * pu.t, y = a.y + (b.y - a.y) * pu.t;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.2832);
      ctx.fillStyle = pu.accent ? 'rgba(248,113,113,0.25)' : 'rgba(255,255,255,0.18)'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 2, 0, 6.2832);
      ctx.fillStyle = pu.accent ? '#f87171' : '#fff'; ctx.fill();
    }
  }

  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    if (edges.length && pulses.length < 9 && Math.random() < 0.06) {
      const e = edges[(Math.random() * edges.length) | 0];
      pulses.push({ a: e[0], b: e[1], t: 0, sp: 0.35 + Math.random() * 0.5, accent: Math.random() < 0.3 });
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i].t += dt * pulses[i].sp;
      if (pulses[i].t >= 1) pulses.splice(i, 1);
    }
    draw(t);
  }

  function start() {
    if (running || reduced.matches || document.hidden || !inView) return;
    running = true;
    lastT = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function resize() {
    const r = hero.getBoundingClientRect();
    W = r.width; H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    if (reduced.matches) draw(performance.now());
  }

  resize();
  if (reduced.matches) draw(performance.now());
  else if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => {
      inView = es[0].isIntersecting;
      if (inView) start(); else stop();
    }, { threshold: 0.04 }).observe(hero);
  } else start();
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); if (!reduced.matches) start(); }, 140);
  });
  reduced.addEventListener?.('change', () => {
    if (reduced.matches) { stop(); draw(performance.now()); } else start();
  });
}

// Hero 指標視差：巨大姓名與技術圖反向／同向小幅位移（有界 ±16px），減少動態或觸控時不啟動。
function initDirectorParallax(hero) {
  if (!hero || reduced.matches || !window.matchMedia('(pointer:fine)').matches) return;
  const giant = hero.querySelector('.dir-giant'), ident = hero.querySelector('.dir-identity');
  if (!giant && !ident) return;
  let raf = 0, px = 0, py = 0;
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    if (!r.width || !r.height) return;
    px = (e.clientX - r.left) / r.width - 0.5;
    py = (e.clientY - r.top) / r.height - 0.5;
    if (!raf) raf = requestAnimationFrame(() => {
      raf = 0;
      if (giant) giant.style.transform = `translate(calc(-50% + ${(-px * 16).toFixed(1)}px), calc(-50% + ${(-py * 10).toFixed(1)}px))`;
      if (ident) ident.style.transform = `translate(${(px * 12).toFixed(1)}px, ${(py * 8).toFixed(1)}px)`;
    });
  });
  hero.addEventListener('pointerleave', () => {
    if (giant) giant.style.transform = '';
    if (ident) ident.style.transform = '';
  });
}

function initDirector() {
  const viewerImg = $('#dirViewerImg');
  if (!viewerImg) return;
  const hero = $('#dirHero');
  initDirectorNet(hero, $('#dirNet'));
  initDirectorParallax(hero);
  viewerImg.addEventListener('animationend', () => viewerImg.classList.remove('reveal'));
  let idx = 0;
  let inView = false;

  const thumbsEl = $('#dirThumbs');
  const segsEl = $('#dirSegs');
  const grid = $('#dirWorksGrid');

  if (thumbsEl) {
    thumbsEl.innerHTML = works.map((w, i) => `
      <button type="button" data-i="${i}" aria-label="查看 ${w.title}">
        <img src="${w.img}" alt="" loading="lazy"><span>${w.code}</span>
      </button>`).join('');
    thumbsEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => select(Number(b.dataset.i))));
  }
  if (segsEl) {
    segsEl.innerHTML = works.map((w, i) =>
      `<button type="button" data-i="${i}" aria-label="第 ${i + 1} 件：${w.short}">${pad(i + 1)}</button>`).join('');
    segsEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => select(Number(b.dataset.i))));
  }
  if (grid) {
    grid.innerHTML = works.map((w, i) => `
      <a class="dir-work" href="${w.href}">
        <img src="${w.img}" alt="${w.title} 海報" loading="lazy">
        <span class="wtx"><span class="lbl" style="color:#f87171">${pad(i + 1)} · ${w.code}</span>
        <h3>${w.title}</h3><p>${w.desc}</p></span>
      </a>`).join('');
  }

  function select(i) {
    idx = (i + works.length) % works.length;
    const w = works[idx];
    viewerImg.src = w.img;
    viewerImg.alt = `${w.title} 海報`;
    // 切換作品時的短掃描與圖片揭示（減少動態時 CSS 停用動畫、JS 不啟動）
    const scan = $('#dirScan');
    if (scan && !reduced.matches) {
      scan.classList.remove('run');
      void scan.offsetWidth;
      scan.classList.add('run');
    }
    viewerImg.classList.remove('reveal');
    void viewerImg.offsetWidth;
    if (!reduced.matches) viewerImg.classList.add('reveal');
    const t = $('#dirViewerTitle'); if (t) t.textContent = w.title;
    const d = $('#dirViewerDesc'); if (d) d.textContent = w.desc;
    const m = $('#dirViewerMeta'); if (m) m.textContent = `${w.code} · ${w.label}`;
    const open = $('#dirViewerOpen'); if (open) open.href = w.href;
    const idxEl = $('#dirIndex'); if (idxEl) idxEl.textContent = `${pad(idx + 1)} / ${pad(works.length)}`;
    const heroOpen = $('#dirHeroOpen');
    if (heroOpen) { heroOpen.href = w.href; }
    const heroLabel = $('#dirHeroOpenLabel');
    if (heroLabel) heroLabel.textContent = `開啟選中作品 · ${w.short}`;
    thumbsEl?.querySelectorAll('button').forEach((b, bi) => b.setAttribute('aria-current', bi === idx ? 'true' : 'false'));
    segsEl?.querySelectorAll('button').forEach((b, bi) => b.setAttribute('aria-current', bi === idx ? 'true' : 'false'));
  }

  $('#dirPrev')?.addEventListener('click', () => select(idx - 1));
  $('#dirNext')?.addEventListener('click', () => select(idx + 1));

  // 方向鍵：聚焦於檢視器，或作品區進入視窗時才介入（不劫持全頁捲動）
  const viewer = $('#dirViewer');
  const onKeys = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); select(idx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); select(idx - 1); }
  };
  viewer?.addEventListener('keydown', onKeys);
  const projects = $('#projects');
  if (projects && 'IntersectionObserver' in window) {
    new IntersectionObserver((es) => { inView = es[0].isIntersecting; }, { threshold: 0.25 }).observe(projects);
  }
  document.addEventListener('keydown', (e) => {
    if (!inView) return;
    const t = e.target;
    if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
    if (viewer?.contains(t)) return; // 已由檢視器處理，避免重複
    onKeys(e);
  });

  // 手機選單
  const menu = $('#dirMenu');
  const burger = $('#dirBurger');
  const closeBtn = $('#dirMenuClose');
  if (menu) menu.inert = true;
  const setMenu = (open) => {
    if (!menu) return;
    menu.classList.toggle('open', open);
    menu.inert = !open;
    menu.setAttribute('aria-modal', String(open));
    for (const section of document.body.children) {
      if (section !== menu && section.tagName !== 'SCRIPT') section.inert = open;
    }
    menu.setAttribute('aria-hidden', String(!open));
    burger?.setAttribute('aria-expanded', String(open));
    if (open) closeBtn?.focus(); else burger?.focus();
  };
  burger?.addEventListener('click', () => setMenu(true));
  closeBtn?.addEventListener('click', () => setMenu(false));
  menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  menu?.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...menu.querySelectorAll('a[href],button:not([disabled])')];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu?.classList.contains('open')) setMenu(false); });

  select(0);
}

/* ================= 依頁面分派 ================= */
const variant = document.body.dataset.variant;
if (variant === 'shelf') initShelf();
else if (variant === 'director') initDirector();
