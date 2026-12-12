// 首頁「最新消息」：讀 news.json，最多 3 則；任何失敗就維持隱藏
import { pickNews } from './lab-core.js?v=20261204a';
const box = document.getElementById('news');
try {
  const res = await fetch('news.json', { cache: 'no-cache' });
  if (!res.ok) throw Error('news');
  const items = pickNews(await res.json(), 3);
  if (items.length) {
    const list = box.querySelector('.ln-list');
    list.replaceChildren(...items.map(n => {
      const li = document.createElement('li'), a = document.createElement('a'), t = document.createElement('time');
      a.href = n.href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = n.title;
      t.textContent = n.date; li.append(t, a); return li;
    }));
    box.hidden = false;
  }
} catch { box.hidden = true; }
