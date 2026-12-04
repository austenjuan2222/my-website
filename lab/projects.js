import { works } from './works.js?v=20261204c';

const groups = { fighter: 'games', rps: 'games', lunch: 'tools', split: 'tools', sleep: 'tools', noise: 'tools', weather: 'tools', pet: 'projects', aiot: 'projects', designs: 'projects', escape:'tools', table:'tools', privacy:'projects', fitting:'tools', campus:'tools' };
const labels = { games: '互動遊戲', tools: '生活工具', projects: '專題與設計' };
const ids = new Set(works.map(work => work.id));
const $ = selector => document.querySelector(selector);
let persistent = true;
function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? [...new Set(value.filter(id => ids.has(id)))] : [];
  } catch { return []; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { persistent = false; $('#storage-status').textContent = '瀏覽器目前無法儲存，收藏與紀錄只保留到離開這個頁面。'; }
}
let saved = read('mj-saved-works'), recent = read('mj-recent-works').slice(0, 4);
let category = 'all';
const params = new URLSearchParams(location.search);
$('#query').value = params.get('q') || '';
if (['tools', 'games', 'projects'].includes(params.get('category'))) category = params.get('category');

function record(id) {
  recent = [id, ...recent.filter(value => value !== id)].slice(0, 4);
  write('mj-recent-works', recent);
  renderRecent();
}
function link(work, text, className) {
  const a = document.createElement('a');
  a.href = work.href; a.textContent = text;
  if (className) a.className = className;
  a.addEventListener('click', () => record(work.id));
  a.addEventListener('auxclick', event => { if (event.button === 1) record(work.id); });
  return a;
}
function renderRecent() {
  $('.recent').hidden = recent.length === 0;
  $('#recent-list').replaceChildren(...recent.map(id => {
    const li = document.createElement('li');
    const work = works.find(work => work.id === id);
    li.append(link(work, work.title)); return li;
  }));
}
function syncFilters() {
  document.querySelectorAll('[data-category]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category === category)));
  const url = new URL(location.href);
  const query = $('#query').value.trim();
  if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
  if (category !== 'all') url.searchParams.set('category', category); else url.searchParams.delete('category');
  history.replaceState(null, '', url);
}
function render() {
  syncFilters();
  const terms = $('#query').value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matched = works.filter(work => (category === 'all' || groups[work.id] === category)
    && (!$('#only-saved').checked || saved.includes(work.id))
    && terms.every(term => `${work.title} ${work.code} ${work.desc} ${labels[groups[work.id]]}`.toLocaleLowerCase().includes(term)));
  $('#saved-count').textContent = saved.length;
  $('#result-count').textContent = `${matched.length} / ${works.length} 件作品`;
  $('#results-title').textContent = $('#only-saved').checked ? '我的收藏' : category === 'all' ? '所有作品' : labels[category];
  $('#empty').hidden = matched.length > 0;
  $('#results').replaceChildren(...matched.map(work => {
    const article = document.createElement('article'); article.className = 'work';
    const img = document.createElement('img'); img.className = 'poster'; img.src = work.img; img.alt = ''; img.loading = 'lazy'; img.width = 116; img.height = 140;
    const info = document.createElement('div');
    const code = document.createElement('p'); code.className = 'work-code'; code.textContent = `${work.code} / ${labels[groups[work.id]]}`;
    const title = document.createElement('h3'); title.append(link(work, work.title));
    const desc = document.createElement('p'); desc.className = 'work-desc'; desc.textContent = work.desc;
    info.append(code, title, desc);
    const actions = document.createElement('div'); actions.className = 'work-actions';
    const save = document.createElement('button'); save.type = 'button'; save.className = 'save';
    function updateSave() {
      const selected = saved.includes(work.id);
      save.setAttribute('aria-pressed', String(selected));
      save.setAttribute('aria-label', `${selected ? '取消收藏' : '收藏'}${work.title}`);
      save.textContent = selected ? '★ 已收藏' : '☆ 收藏';
    }
    updateSave();
    save.addEventListener('click', () => {
      saved = saved.includes(work.id) ? saved.filter(id => id !== work.id) : [...saved, work.id];
      write('mj-saved-works', saved);
      if ($('#only-saved').checked) { render(); $('#only-saved').focus(); }
      else { updateSave(); $('#saved-count').textContent = saved.length; }
    });
    const open = link(work, '開啟作品', 'open'); open.setAttribute('aria-label', `開啟${work.title}`);
    actions.append(save, open); article.append(img, info, actions); return article;
  }));
}
$('#query').addEventListener('input', render);
$('#only-saved').addEventListener('change', render);
document.querySelectorAll('[data-category]').forEach(button => button.addEventListener('click', () => { category = button.dataset.category; render(); }));
$('#reset').addEventListener('click', () => { category = 'all'; $('#query').value = ''; $('#only-saved').checked = false; render(); $('#query').focus(); });
$('#clear-recent').addEventListener('click', () => { recent = []; write('mj-recent-works', recent); renderRecent(); $('#query').focus(); });
addEventListener('storage', event => {
  if (!persistent || !['mj-saved-works', 'mj-recent-works', null].includes(event.key)) return;
  saved = read('mj-saved-works'); recent = read('mj-recent-works').slice(0, 4); render(); renderRecent();
});
render(); renderRecent();
