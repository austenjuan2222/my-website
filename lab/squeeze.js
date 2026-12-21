// 圖片壓縮（SQUEEZE）畫面：讀圖、用 canvas 重新編碼、前後對照、下載。照片不離開瀏覽器。
import { FORMATS, formatById, SIZES, fit, fmtBytes, saved, outName, q01, tooBig } from './squeeze-core.js?v=20261221a';

const $ = (id) => document.getElementById(id);
const KEY = 'squeeze-settings';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const s0 = load();
const st = { fmt: formatById(s0.fmt).id, q: Number.isFinite(s0.q) ? s0.q : 80, max: SIZES.includes(s0.max) ? s0.max : 2560 };
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* 私密模式 */ } };
const items = [];
let seq = 0;

// 瀏覽器不會編碼 WebP 時（舊 Safari），WebP 會被悄悄改成 PNG：先測一次
let webpOK = true;
(() => { try { const c = document.createElement('canvas'); c.width = c.height = 1; webpOK = c.toDataURL('image/webp').startsWith('data:image/webp'); } catch { webpOK = false; } })();

/* ───────── 設定列 ───────── */
$('fmt').innerHTML = FORMATS.map((f) => `<button type="button" role="radio" data-f="${f.id}" aria-checked="false">${f.name}</button>`).join('');
$('size').innerHTML = SIZES.map((v) => `<option value="${v}">${v ? `${v} px` : '原尺寸'}</option>`).join('');
function renderControls() {
  for (const b of $('fmt').querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.f === st.fmt));
  $('quality').value = st.q; $('q-out').textContent = st.q;
  $('size').value = String(st.max);
  document.querySelector('.ctl.q').classList.toggle('off', !formatById(st.fmt).lossy);
}
let redoT = 0;
const redoAll = () => { clearTimeout(redoT); redoT = setTimeout(() => { for (const it of items) queue(it); }, 220); };
$('fmt').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.f === 'webp' && !webpOK) { toast('這個瀏覽器不能輸出 WebP，請改用 JPEG'); return; }
  st.fmt = b.dataset.f; persist(); renderControls(); redoAll();
});
$('quality').addEventListener('input', (e) => { st.q = Number(e.target.value); $('q-out').textContent = st.q; persist(); redoAll(); });
$('size').addEventListener('change', (e) => { st.max = Number(e.target.value); persist(); redoAll(); });

/* ───────── 加入照片 ───────── */
const drop = $('drop');
function addFiles(files) {
  const imgs = [...files].filter((f) => f.type.startsWith('image/'));
  if (!imgs.length) { toast('這不是照片檔'); return; }
  for (const f of imgs) {
    const it = { id: ++seq, file: f, name: f.name || `貼上的圖片-${seq}.png`, before: f.size, srcURL: URL.createObjectURL(f), outURL: '', blob: null, w: 0, h: 0, ow: 0, oh: 0, el: null, job: 0 };
    items.push(it); mount(it); queue(it);
  }
  $('summary').hidden = false;
  renderSummary();
}
$('file').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } });
for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });
// 整頁都可以丟，不會讓瀏覽器直接開圖
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { if (!drop.contains(e.target)) { e.preventDefault(); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); } });
window.addEventListener('paste', (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) addFiles(fs); });

/* ───────── 壓縮 ───────── */
let chain = Promise.resolve();
function queue(it) {
  const job = ++it.job;
  it.el?.querySelector('.cmp').classList.add('busy');
  chain = chain.then(() => (job === it.job && items.includes(it) ? encode(it, job) : null)).catch((err) => { console.warn(err); fail(it); });
}
async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* 改用 img */ }
  }
  return await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
}
async function encode(it, job) {
  const bmp = it.bmp || (it.bmp = await decode(it.file));
  it.w = bmp.width || bmp.naturalWidth; it.h = bmp.height || bmp.naturalHeight;
  if (tooBig(it.before, it.w, it.h)) toast(`${it.name} 很大，處理會比較久`);
  const { w, h } = fit(it.w, it.h, st.max);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const f = formatById(st.fmt);
  if (f.id === 'jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise((res) => c.toBlob(res, f.mime, f.lossy ? q01(st.q) : undefined));
  if (!blob) throw new Error('encode failed');
  if (job !== it.job) return;
  if (it.outURL) URL.revokeObjectURL(it.outURL);
  it.blob = blob; it.outURL = URL.createObjectURL(blob); it.ow = w; it.oh = h; it.fmt = f.id;
  update(it); renderSummary();
}
function fail(it) { if (it.el) { it.el.querySelector('.cmp').classList.remove('busy'); it.el.querySelector('.sizes').textContent = '這張讀不出來，可能是不支援的格式'; } }

/* ───────── 結果卡 ───────── */
function mount(it) {
  const li = document.createElement('li'); li.className = 'item';
  li.innerHTML = `
    <div class="cmp busy">
      <img class="before" alt="">
      <img class="after" alt="">
      <span class="line"></span><span class="knob" aria-hidden="true">⇆</span>
      <span class="tagL">原圖</span><span class="tagR">壓縮後</span>
      <input type="range" min="0" max="100" value="50" aria-label="左右拖曳比較原圖和壓縮後">
    </div>
    <div class="meta">
      <span class="name"></span>
      <div class="acts">
        <button type="button" class="icon rm" aria-label="移除這張"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <button type="button" class="icon dl" aria-label="下載這張" disabled><svg viewBox="0 0 24 24"><path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg></button>
      </div>
      <span class="sizes">壓縮中…</span>
    </div>`;
  li.querySelector('.before').src = it.srcURL;
  li.querySelector('.before').alt = `${it.name} 原圖`;
  li.querySelector('.name').textContent = it.name;
  li.querySelector('.name').title = it.name;
  li.querySelector('input').addEventListener('input', (e) => li.querySelector('.cmp').style.setProperty('--x', `${e.target.value}%`));
  li.querySelector('.rm').addEventListener('click', () => remove(it));
  li.querySelector('.dl').addEventListener('click', () => download(it));
  it.el = li; $('list').prepend(li);
}
function update(it) {
  const li = it.el; if (!li) return;
  li.querySelector('.cmp').classList.remove('busy');
  const after = li.querySelector('.after'); after.src = it.outURL; after.alt = `${it.name} 壓縮後`;
  const pct = saved(it.before, it.blob.size);
  li.querySelector('.sizes').innerHTML = `${fmtBytes(it.before)} → <b>${fmtBytes(it.blob.size)}</b>　<span class="badge${pct < 0 ? ' worse' : ''}">${pct >= 0 ? `省 ${pct}%` : `大 ${-pct}%`}</span>　<span class="dims">${it.ow}×${it.oh}</span>`;
  li.querySelector('.dl').disabled = false;
}
function remove(it) {
  const i = items.indexOf(it); if (i < 0) return;
  items.splice(i, 1); it.job++;
  URL.revokeObjectURL(it.srcURL); if (it.outURL) URL.revokeObjectURL(it.outURL);
  it.bmp?.close?.(); it.el?.remove();
  if (!items.length) $('summary').hidden = true;
  renderSummary();
}
function download(it) {
  if (!it.blob) return;
  const a = document.createElement('a'); a.href = it.outURL; a.download = outName(it.name, it.fmt);
  document.body.append(a); a.click(); a.remove();
}
function renderSummary() {
  const done = items.filter((i) => i.blob);
  const b = done.reduce((s, i) => s + i.before, 0), a = done.reduce((s, i) => s + i.blob.size, 0);
  $('sum-count').textContent = items.length;
  $('sum-before').textContent = done.length ? fmtBytes(b) : '—';
  $('sum-after').textContent = done.length ? fmtBytes(a) : '—';
  const pct = saved(b, a), badge = $('sum-saved');
  badge.textContent = done.length ? (pct >= 0 ? `共省 ${pct}%` : `變大 ${-pct}%`) : '壓縮中';
  badge.classList.toggle('worse', pct < 0);
}
$('all').addEventListener('click', async () => {
  const ready = items.filter((i) => i.blob);
  if (!ready.length) return;
  toast(`開始下載 ${ready.length} 張`);
  for (const it of ready) { download(it); await new Promise((r) => setTimeout(r, 350)); }
});
$('clear').addEventListener('click', () => { for (const it of [...items]) remove(it); });

let toastT = 0;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

if (!webpOK && st.fmt === 'webp') st.fmt = 'jpeg';
renderControls();
