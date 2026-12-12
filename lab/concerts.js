import { isNew } from './concert-core.js';

const KEY = 'concert-watch';
const LABEL = { kpop: 'K-pop', jpop: 'J-pop' };
const $ = s => document.querySelector(s);
const list = $('#list'), status = $('#status'), q = $('#q'), endedBox = $('#ended');
let events = [], updated = null, filter = 'all';
const watch = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } })());
const saveWatch = () => { try { localStorage.setItem(KEY, JSON.stringify([...watch])); } catch {} };

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids) if (k) n.append(k);
  return n;
}

function card(e, now) {
  const tags = el('div', { className: 'tags' });
  if (isNew(e, now)) tags.append(el('span', { className: 'tag new', textContent: '新' }));
  if (e.genre) tags.append(el('span', { className: `tag ${e.genre}`, textContent: LABEL[e.genre] }));
  if (e.artist) tags.append(el('span', { className: 'tag', textContent: e.artist }));
  if (e.ended) tags.append(el('span', { className: 'tag', textContent: '已下架' }));
  const watching = watch.has(e.id);
  const btn = el('button', { type: 'button', className: 'btn watch', textContent: watching ? '★ 追蹤中' : '☆ 追蹤' });
  btn.setAttribute('aria-pressed', String(watching));
  btn.addEventListener('click', () => {
    watch.has(e.id) ? watch.delete(e.id) : watch.add(e.id);
    saveWatch();
    render();
  });
  const img = e.image ? el('img', { src: e.image, alt: '', loading: 'lazy', decoding: 'async' }) : null;
  if (img) img.addEventListener('error', () => img.remove(), { once: true });
  return el('li', { className: `card${e.ended ? ' ended' : ''}` }, img,
    el('div', { className: 'body' }, tags, el('h3', { textContent: e.name }),
      el('div', { className: 'actions' },
        el('a', { className: 'btn', href: e.url, target: '_blank', rel: 'noopener', textContent: 'ibon 頁面' }),
        btn)));
}

function render() {
  const now = new Date().toISOString();
  const term = q.value.trim().toLowerCase();
  const shown = events.filter(e =>
    (endedBox.checked || !e.ended || watch.has(e.id)) &&
    (filter === 'all' || (filter === 'watch' ? watch.has(e.id) : e.genre === filter)) &&
    (!term || `${e.name} ${e.artist ?? ''}`.toLowerCase().includes(term)));
  list.replaceChildren(...shown.map(e => card(e, now)));
  if (!shown.length) list.append(el('li', { className: 'empty', textContent: filter === 'watch' ? '還沒有追蹤的場次。' : '沒有符合的活動。' }));
  const when = updated ? new Date(updated).toLocaleString('zh-TW', { hour12: false }) : '—';
  status.textContent = `共 ${shown.length} 檔・清單最後變動 ${when}`;
}

for (const chip of document.querySelectorAll('[data-filter]')) {
  chip.addEventListener('click', () => {
    filter = chip.dataset.filter;
    for (const c of document.querySelectorAll('[data-filter]')) c.setAttribute('aria-pressed', String(c === chip));
    render();
  });
}
q.addEventListener('input', render);
endedBox.addEventListener('change', render);

fetch('concerts.json', { cache: 'no-cache' })
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(d => { events = Array.isArray(d.events) ? d.events : []; updated = d.updated; render(); })
  .catch(() => { status.textContent = '資料載入失敗，請稍後再試。'; });
