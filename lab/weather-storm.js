// 天氣頁：逐時溫度波浪圖（先描線、再由左到右填色）。只讀畫面上的數字，不改原本的天氣程式。
(() => {
  const list = document.getElementById('hourly');
  if (!list) return;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  let wave, played = false, raf = 0, lastKey = '';

  // Catmull-Rom 轉三次貝茲，讓折線變成柔順波浪
  function smooth(pts) {
    let d = 'M' + pts[0][0].toFixed(1) + ',' + pts[0][1].toFixed(1);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += 'C' + c1.map(v => v.toFixed(1)) + ' ' + c2.map(v => v.toFixed(1)) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  function build() {
    raf = 0;
    const items = [...list.querySelectorAll(':scope > li.hr:not(.sk)')];
    if (!items.length) { wave?.remove(); wave = null; return; }
    const temps = items.map(li => parseFloat(li.querySelector('.d')?.textContent));
    const ok = temps.filter(Number.isFinite);
    if (ok.length < 2) { wave?.remove(); wave = null; return; }
    if (!wave) { wave = document.createElement('li'); wave.className = 'wx-wave'; wave.setAttribute('aria-hidden', 'true'); }
    if (wave.parentNode !== list) list.append(wave);
    const W = list.scrollWidth, H = wave.offsetHeight || 170;
    const key = temps.join(',') + '|' + W + 'x' + H;
    if (key === lastKey) return;
    // 第一次畫或資料換了才播動畫；只是視窗大小變了就直接畫好
    const fresh = lastKey.split('|')[0] !== temps.join(',');
    lastKey = key;
    const lo = Math.min(...ok), hi = Math.max(...ok), span = Math.max(hi - lo, 2);
    const top = H * .16, bot = H * .7;
    let prev = ok[0];
    const pts = items.map((li, i) => {
      const t = Number.isFinite(temps[i]) ? (prev = temps[i]) : prev;
      return [li.offsetLeft + li.offsetWidth / 2, bot - (t - lo) / span * (bot - top)];
    });
    pts.unshift([0, pts[0][1]]); pts.push([W, pts[pts.length - 1][1]]);
    const line = smooth(pts);
    const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', width: W, height: H });
    const defs = mk('defs', {});
    const wg = mk('linearGradient', { id: 'wx-wg', x1: '0', x2: '1', y1: '0', y2: '0' });
    [[0, .25], [.45, 1], [1, .35]].forEach(([o, a]) => wg.append(mk('stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a })));
    const wf = mk('linearGradient', { id: 'wx-wf', x1: '0', x2: '0', y1: '0', y2: '1' });
    [[0, .32], [.55, .1], [1, 0]].forEach(([o, a]) => wf.append(mk('stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a })));
    const clip = mk('clipPath', { id: 'wx-wclip' });
    clip.append(mk('rect', { class: 'wclip', x: 0, y: 0, width: W, height: H }));
    defs.append(wg, wf, clip);
    svg.append(defs, mk('path', { d: line + `L${W},${H}L0,${H}Z`, fill: 'url(#wx-wf)', 'clip-path': 'url(#wx-wclip)' }));
    [[6.2, .17], [4.6, .26], [3.4, 1]].forEach(([w, a]) => svg.append(mk('path', {
      class: 'wline', d: line, fill: 'none', stroke: 'url(#wx-wg)', 'stroke-width': w, 'stroke-opacity': a,
      'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', pathLength: 1
    })));
    const now = pts[1];
    svg.append(mk('circle', { class: 'wdot wring', cx: now[0], cy: now[1], r: 5, fill: 'none', stroke: '#fff', 'stroke-width': 1.5 }),
      mk('circle', { class: 'wdot', cx: now[0], cy: now[1], r: 5, fill: '#fff' }));
    wave.classList.toggle('still', played && !fresh);
    wave.style.width = W + 'px';
    wave.replaceChildren(svg);
    played = true;
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(build); };
  new MutationObserver(muts => {
    if (muts.some(m => [...m.addedNodes, ...m.removedNodes].some(n => n !== wave))) { lastKey = lastKey.replace(/^[^|]*/, ''); queue(); }
  }).observe(list, { childList: true });
  if ('ResizeObserver' in window) new ResizeObserver(queue).observe(list);
  document.fonts?.ready.then(queue);
  queue();
})();
