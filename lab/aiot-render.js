import { aiot } from './aiot.js';

// 從 YouTube 網址取出影片 id；不是 YouTube 就回傳 null
export function ytId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/) || [])[1];
    }
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  } catch { return null; }
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const soon = label => `<div class="aiot-soon"><span class="chip">${label}</span><p>即將上線</p></div>`;
const ext = (href, text) => `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${text} ↗</a>`;

function videoHTML(v) {
  if (!v) return soon('專題影片');
  const id = ytId(v);
  if (!id) return `<div class="aiot-soon"><span class="chip">專題影片</span>${ext(v, '觀看影片')}</div>`;
  return `<button type="button" class="aiot-play" data-yt="${id}" aria-label="播放專題影片">
    <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><span class="aiot-pbtn" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M3 1.5l7 4.5-7 4.5z"/></svg></span></button>`;
}

function posterHTML(d) {
  if (!d.poster && !d.posterPdf) return soon('專題海報');
  const href = d.posterPdf || d.poster;
  const inner = d.poster ? `<img src="${esc(d.poster)}" alt="AIoT 畢業專題海報" loading="lazy">` : `<span class="aiot-pdf">PDF</span>`;
  return `<a class="aiot-poster" href="${esc(href)}" target="_blank" rel="noopener">${inner}<span class="ppill"><i></i>看完整海報 ↗</span></a>`;
}

export function render(el, d = aiot) {
  const links = [d.demo && ext(d.demo, '展示網站'), d.repo && ext(d.repo, 'GitHub 原始碼')].filter(Boolean);
  el.innerHTML = `
    <div class="bcard aiot-media">${videoHTML(d.video)}</div>
    <div class="bcard aiot-side">${posterHTML(d)}</div>
    <div class="bcard aiot-links"><span class="chip">連結</span>
      <div class="actions">${links.length ? links.join('') : '<span class="muted">展示網站與 GitHub 即將上線</span>'}</div></div>
    ${d.figures && d.figures.length ? `<div class="aiot-figs">${d.figures.map(f => `<figure class="bcard aiot-fig"><a href="${esc(f.src)}" target="_blank" rel="noopener"><img src="${esc(f.src)}" alt="${esc(f.caption)}" loading="lazy"></a><figcaption>${esc(f.caption)}</figcaption></figure>`).join('')}</div>` : ''}`;
  const play = el.querySelector('.aiot-play');
  if (play) play.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${play.dataset.yt}?autoplay=1&rel=0`;
    f.title = 'AIoT 畢業專題影片';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    play.replaceWith(f);
  });
}

const target = document.getElementById('aiot-show');
if (target) render(target);
