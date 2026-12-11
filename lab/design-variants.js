// 兩種設計版本（Shelf / Digital Director）共用邏輯。
// 作品資料全部來自既有 lab/works.js 的八件作品；不新增、不捏造項目。
import { works as rawWorks } from './works.js?v=20261211c';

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
  designs: { accent: '#3D7A4E', group: 'design',      short: '兩種設計版本', label: '展示版型 · Shelf 與 Director' },
  table:   { accent: '#8C2F4A', group: 'tools',       short: '聚餐助手',     label: '生活工具 · 找餐廳與分帳' },
};

const works = rawWorks.map((w) => {
  const meta = META[w.id] || { accent: '#555', group: 'tools', short: w.code, label: w.code };
  // 作品標題、說明與連結直接採用 works.js 正規資料（設計版本項目已於 catalogue 更新）。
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

/* ================= 選擇器 ================= */
function initSelector() {
  const spinesEl = $('#selectorSpines');
  if (!spinesEl) return;
  spinesEl.innerHTML = works.map((w) => `
    <span class="mini-spine" style="--accent:${w.accent}" aria-hidden="true">
      <img src="${w.img}" alt="" loading="lazy">
      <span>${w.short}</span><em>MJ</em>
    </span>`).join('');

  const coverImg = $('#selectorCoverImg');
  const coverCap = $('#selectorCoverCap');
  const shelfTitle = $('#selectorShelfTitle');
  if (!coverImg) return;
  let i = 0;
  const show = () => {
    const w = works[i % works.length];
    coverImg.src = w.img;
    coverImg.alt = `${w.title} 海報`;
    if (coverCap) coverCap.textContent = `${w.code} · ${w.short}`;
    if (shelfTitle) shelfTitle.textContent = w.title;
  };
  show();
  if (reduced.matches) return;
  let timer = setInterval(() => { i += 1; show(); }, 3200);
  const card = $('#selectorShelfCard');
  const stop = () => { clearInterval(timer); timer = null; };
  card?.addEventListener('pointerenter', stop);
  card?.addEventListener('focusin', stop);
}

/* ================= Shelf 版 ================= */
const GROUPS = [
  { id: 'all', label: 'All / 全部' },
  { id: 'research', label: 'AIoT 研究' },
  { id: 'interactive', label: '互動作品' },
  { id: 'tools', label: '生活工具' },
  { id: 'design', label: '設計展示' },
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

  // 觸控 / 拖曳滑動書架
  let startX = null;
  track.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  track.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
  });
  track.addEventListener('pointercancel', () => { startX = null; });

  // 下方完整作品清單（同八件，皆為真實連結）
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
function initDirector() {
  const viewerImg = $('#dirViewerImg');
  if (!viewerImg) return;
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
if (variant === 'selector') initSelector();
else if (variant === 'shelf') initShelf();
else if (variant === 'director') initDirector();
