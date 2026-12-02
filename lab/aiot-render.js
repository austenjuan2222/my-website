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

function frameHTML(v) {
  const id = ytId(v.url);
  if (!id) return `<div class="aiot-soon">${ext(v.url, '觀看' + esc(v.title || '影片'))}</div>`;
  return `<button type="button" class="aiot-play" data-yt="${id}" aria-label="播放${esc(v.title || '專題影片')}">
    <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><span class="aiot-pbtn" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M3 1.5l7 4.5-7 4.5z"/></svg></span></button>`;
}

function videoHTML(vs) {
  if (!vs.length) return soon('專題影片');
  const tabs = vs.length > 1 ? `<div class="aiot-tabs" role="tablist" aria-label="選擇影片">${vs.map((v, i) =>
    `<button type="button" role="tab" aria-selected="${i === 0}" data-v="${i}">${esc(v.title || '影片 ' + (i + 1))}${v.note ? `<small>${esc(v.note)}</small>` : ''}</button>`).join('')}</div>` : `<span class="chip">${esc(vs[0].title || '專題影片')}</span>`;
  return `<div class="aiot-vhead">${tabs}</div><div class="aiot-frame">${frameHTML(vs[0])}</div>`;
}

function posterHTML(d) {
  if (!d.poster && !d.posterPdf) return soon('專題海報');
  const href = d.posterPdf || d.poster;
  const inner = d.poster ? `<img src="${esc(d.poster)}" alt="AIoT 畢業專題海報" loading="lazy">` : `<span class="aiot-pdf">PDF</span>`;
  return `<a class="aiot-poster" href="${esc(href)}" target="_blank" rel="noopener">${inner}<span class="ppill"><i></i>看完整海報 ↗</span></a>`;
}

export function render(el, d = aiot) {
  const vids = (d.videos || []).filter(v => v && v.url);
  const links = [d.demo && ext(d.demo, '展示網站：即時車速預報'), d.repo && ext(d.repo, 'GitHub 原始碼')].filter(Boolean);
  el.innerHTML = `
    <div class="bcard aiot-media">${videoHTML(vids)}</div>
    <div class="bcard aiot-side">${posterHTML(d)}</div>
    <div class="bcard aiot-links"><span class="chip">連結</span>
      <div class="actions">${links.length ? links.join('') : '<span class="muted">展示網站與 GitHub 即將上線</span>'}</div></div>
    ${d.figures && d.figures.length ? `<div class="aiot-figs">${d.figures.map(f => `<figure class="bcard aiot-fig"><a href="${esc(f.src)}" target="_blank" rel="noopener"><img src="${esc(f.src)}" alt="${esc(f.caption)}" loading="lazy"></a><figcaption>${esc(f.caption)}</figcaption></figure>`).join('')}</div>` : ''}`;
  const frame = el.querySelector('.aiot-frame');
  if (!frame) return;
  // muted=true：捲到畫面時自動播放（瀏覽器只允許靜音自動播放）；使用者點擊則有聲播放
  const load = muted => {
    const play = frame.querySelector('.aiot-play');
    if (!play) return;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${play.dataset.yt}?autoplay=1&rel=0&playsinline=1${muted ? '&mute=1' : ''}`;
    f.title = play.getAttribute('aria-label').replace(/^播放/, '');
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    play.replaceWith(f);
  };
  frame.addEventListener('click', e => { if (e.target.closest('.aiot-play')) load(false); });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      if (es.some(x => x.isIntersecting)) { io.disconnect(); load(true); }
    }, { threshold: 0.5 });
    io.observe(frame);
  }
  el.querySelectorAll('.aiot-tabs [data-v]').forEach(b => b.addEventListener('click', () => {
    if (b.getAttribute('aria-selected') === 'true') return;
    el.querySelectorAll('.aiot-tabs [data-v]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    frame.innerHTML = frameHTML(vids[+b.dataset.v]);
    load(false);
  }));
}

const target = document.getElementById('aiot-show');
if (target) render(target);
