// 截圖工作台：載入畫面只在這次瀏覽第一次出現；動畫減量時不顯示
(function () {
  var d = document.documentElement;
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem('gz-seen')) return;
    sessionStorage.setItem('gz-seen', '1');
  } catch (e) { return; }
  d.classList.add('gz-loading', 'gz-hold');
  // 保險：主程式沒載入時 6.5 秒後自動收掉
  setTimeout(function () { d.classList.remove('gz-loading', 'gz-hold'); }, 6500);
})();
