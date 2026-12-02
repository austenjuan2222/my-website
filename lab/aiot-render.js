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

export function youtubeFrame(id, title, muted = false) {
  const frame = document.createElement('iframe');
  frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${muted ? '&mute=1' : ''}`;
  frame.title = title;
  frame.allow = 'autoplay; encrypted-media; picture-in-picture';
  frame.allowFullscreen = true;
  return frame;
}

function frameHTML(v) {
  const id = ytId(v.url);
  if (!id) return `<div class="aiot-soon">${ext(v.url, '觀看' + esc(v.title || '影片'))}</div>`;
  return `<button type="button" class="aiot-play" data-yt="${id}" aria-label="播放${esc(v.title || '專題影片')}">
    <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><span class="aiot-pbtn" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M3 1.5l7 4.5-7 4.5z"/></svg></span></button>`;
}

const videoCard = v => `<div class="bcard aiot-video"><div class="aiot-vhead"><span class="chip"><svg viewBox="0 0 16 16"><path d="M5 3.5l7 4.5-7 4.5z"/></svg>${esc(v.title || '專題影片')}</span>${v.note ? `<small>${esc(v.note)}</small>` : ''}</div><div class="aiot-frame">${frameHTML(v)}</div></div>`;

function posterHTML(d) {
  if (!d.poster && !d.posterPdf) return soon('專題海報');
  const href = d.posterPdf || d.poster;
  const inner = d.poster ? `<img src="${esc(d.poster)}" alt="智慧交通的可信任聯邦學習 專題海報" loading="lazy">` : `<span class="aiot-pdf">PDF</span>`;
  return `<a class="aiot-poster" href="${esc(href)}" target="_blank" rel="noopener">${inner}<span class="ppill"><i></i>看完整海報 ↗</span></a>`;
}

function demoHTML(d) {
  const btns = [d.demo && `<a class="btn dark" href="${esc(d.demo)}" target="_blank" rel="noopener">開啟預報網站 ↗</a>`, d.repo && ext(d.repo, 'GitHub 原始碼')].filter(Boolean).join('');
  if (!d.demo) return `<div class="bcard aiot-demo"><div class="aiot-dtext"><span class="chip">展示網站</span><p class="muted">即將上線</p><div class="actions">${btns}</div></div></div>`;
  return `<div class="bcard aiot-demo">
    ${d.demoImg ? `<a class="aiot-shot" href="${esc(d.demo)}" target="_blank" rel="noopener" tabindex="-1"><img src="${esc(d.demoImg)}" alt="國道 1 號北向車速預報網頁畫面" loading="lazy"></a>` : ''}
    <div class="aiot-dtext">
      <span class="chip"><i class="live"></i>展示網站 · LIVE</span>
      <h3>國道 1 號北向車速預報</h3>
      <p>抓高公局開放的即時 VD 資料，用專題訓練出的聯邦學習模型，預測 32 個路段接下來幾分鐘的車速，標出可能變慢的路段。</p>
      <ul class="aiot-legend"><li><i style="background:#1f7a4d"></i>順暢 80+</li><li><i style="background:#a8650c"></i>車多 40–80</li><li><i style="background:#b3261e"></i>壅塞 &lt;40</li></ul>
      <div class="actions">${btns}</div>
      <small class="aiot-url">${esc(d.demo.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</small>
    </div></div>`;
}

export function render(el, d = aiot) {
  const vids = (d.videos || []).filter(v => v && v.url);
  el.innerHTML = `
    <div class="aiot-videos">${vids.length ? vids.map(videoCard).join('') : `<div class="bcard aiot-video">${soon('專題影片')}</div>`}</div>
    ${demoHTML(d)}
    <div class="bcard aiot-side">${posterHTML(d)}</div>
    ${d.figures && d.figures.length ? `<div class="aiot-figs">${d.figures.map(f => `<figure class="bcard aiot-fig"><a href="${esc(f.src)}" target="_blank" rel="noopener"><img src="${esc(f.src)}" alt="${esc(f.caption)}" loading="lazy"></a><figcaption>${esc(f.caption)}</figcaption></figure>`).join('')}</div>` : ''}`;

  // 手動播放有聲；每支影片分別進入畫面後才自動靜音播放。
  const load = (frame, muted) => {
    const play = frame.querySelector('.aiot-play');
    if (!play) return;
    const f = youtubeFrame(play.dataset.yt, play.getAttribute('aria-label').replace(/^播放/, ''), muted);
    play.replaceWith(f);
  };
  const frames = [...el.querySelectorAll('.aiot-frame')];
  frames.forEach(fr => fr.addEventListener('click', e => { if (e.target.closest('.aiot-play')) load(fr, false); }));
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.5 || entry.target.contains(document.activeElement)) continue;
        io.unobserve(entry.target);
        load(entry.target, true);
      }
    }, { threshold: 0.5 });
    frames.filter(frame => frame.querySelector('.aiot-play')).forEach(frame => io.observe(frame));
  }
}

const target = document.getElementById('aiot-show');
if (target) render(target);
