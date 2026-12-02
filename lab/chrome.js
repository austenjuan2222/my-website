// 遊戲、工具頁的小動態：作品代號先跳亂碼再定格、海報 5×7 方塊揭露（同首頁）
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
for (const el of document.querySelectorAll('[data-code]')) {
  const final = el.dataset.code;
  el.textContent = final;
  if (reduced) continue;
  let n = 0;
  const id = setInterval(() => {
    n++;
    el.textContent = n > 14 ? final : final.replace(/[A-Z0-9]/g, () => CH[Math.floor(Math.random() * CH.length)]);
    if (n > 14) clearInterval(id);
  }, 50);
}
for (const box of document.querySelectorAll('.head-poster .blocks')) {
  for (let k = 0; k < 35; k++) { const i = document.createElement('i'); i.style.animationDelay = (200 + Math.random() * 700) + 'ms'; box.appendChild(i); }
}
