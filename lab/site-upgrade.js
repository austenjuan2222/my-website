if(window.top===window.self){
  if(['projects.html','explore.html','campus.html','escape.html','table.html','privacy-lab.html'].includes(location.pathname.split('/').pop()))document.body.dataset.upgradeTheme='true';
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href=new URL('./site-upgrade.css?v=20261204c',import.meta.url);document.head.append(sheet);
  let setting='auto';try{setting=localStorage.getItem('mj-scene')||'auto';}catch{}
  if(!['day','night','auto'].includes(setting))setting='auto';
  function scene(value){setting=value;const hour=new Date().getHours(),actual=value==='auto'?(hour>=7&&hour<18?'day':'night'):value;document.documentElement.dataset.scene=actual;window.dispatchEvent(new CustomEvent('mj-scene',{detail:actual}));try{localStorage.setItem('mj-scene',value);}catch{}document.querySelectorAll('[data-scene-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sceneChoice===value)));}
  const launcher=document.createElement('button');launcher.type='button';launcher.className='hub-launcher';launcher.textContent='MJ / 探索';launcher.setAttribute('aria-haspopup','dialog');document.body.append(launcher);
  const dialog=document.createElement('dialog');dialog.className='hub-dialog';dialog.setAttribute('aria-labelledby','hub-title');
  dialog.innerHTML='<div class="hub-heading"><h2 id="hub-title">接著，想探索什麼？</h2><button type="button" class="hub-close" aria-label="關閉探索選單">關閉</button></div><nav aria-label="探索作品"><a href="explore.html?mode=random"><b>給我 30 秒</b><span>隨機打開一個能動手玩的體驗</span></a><a href="explore.html?mode=tour"><b>兩分鐘認識我</b><span>從生活工具，到 AIoT 專題</span></a><a href="fitting.html"><b>穿搭試驗室</b><span>逛 WEAR 圖庫，留下一套靈感</span></a><a href="campus.html"><b>課表空堂助手</b><span>看看下一堂課前，還有多少時間</span></a><a href="projects.html"><b>全部作品</b><span>搜尋與收藏常用工具</span></a></nav><fieldset><legend>工作室光線</legend><div class="hub-scene"><button type="button" data-scene-choice="day">白天</button><button type="button" data-scene-choice="night">夜晚</button><button type="button" data-scene-choice="auto">隨時間</button></div></fieldset><p class="hub-note" role="status">場景選擇只存在這個瀏覽器。</p>';
  document.body.append(dialog);launcher.onclick=()=>dialog.showModal();dialog.querySelector('.hub-close').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.querySelectorAll('[data-scene-choice]').forEach(b=>b.onclick=()=>scene(b.dataset.sceneChoice));scene(setting);
  const resultSelector={'escape.html':'#results','table.html':'#results','privacy-lab.html':'.metrics'}[location.pathname.split('/').pop()];
  if(resultSelector){
    const box=document.createElement('section');box.className='hub-result';const button=document.createElement('button');button.type='button';button.textContent='下載結果摘要圖';const message=document.createElement('p');message.setAttribute('role','status');message.textContent='把目前的文字結果保存成圖片；完整方案請使用工具原有的分享或下載。';box.append(button,message);document.querySelector('main')?.append(box);
    button.onclick=()=>{
      const text=document.querySelector(resultSelector)?.innerText.trim();if(!text){message.textContent='先產生結果，再下載摘要圖。';return;}
      const canvas=document.createElement('canvas');canvas.width=1000;const ctx=canvas.getContext('2d');ctx.font='24px system-ui';const lines=[];
      for(const paragraph of text.split('\n').filter(t=>t.trim()&&!['移除','查看地圖','帶入分帳'].includes(t.trim()))){let line='';for(const char of paragraph){if(ctx.measureText(line+char).width>880){lines.push(line);line='';}line+=char;}if(line)lines.push(line);}
      const shown=lines.slice(0,32);canvas.height=220+shown.length*40;ctx.fillStyle='#132119';ctx.fillRect(0,0,1000,canvas.height);ctx.fillStyle='#edf3e7';ctx.font='500 34px system-ui';ctx.fillText(document.querySelector('h1')?.innerText.replace(/\n/g,' ')||'我的結果',60,70,880);ctx.font='18px system-ui';ctx.fillStyle='#b1c9a7';ctx.fillText(new Date().toLocaleString('zh-TW'),60,112);ctx.font='24px system-ui';ctx.fillStyle='#edf3e7';shown.forEach((line,i)=>ctx.fillText(line,60,172+i*40));ctx.font='16px system-ui';ctx.fillStyle='#b1c9a7';ctx.fillText(`${lines.length>32?'摘要已截取前 32 行 · ':''}MJ 作品實驗室 / ${location.pathname.split('/').pop()}`,60,canvas.height-28);
      canvas.toBlob(blob=>{if(!blob){message.textContent='無法產生圖片，請稍後重試。';return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='mj-result.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message.textContent='已下載目前的結果摘要圖。';},'image/png');
    };
  }
  setInterval(()=>{if(setting==='auto')scene('auto');},60000);
  addEventListener('storage',e=>{if(e.key==='mj-scene'&&['day','night','auto',null].includes(e.newValue))scene(e.newValue||'auto');});
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&document.startViewTransition){
    document.addEventListener('click',e=>{const a=e.target.closest('a');if(!a||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target||a.hasAttribute('download'))return;const url=new URL(a.href,location.href);if(url.origin!==location.origin||url.pathname===location.pathname)return;document.documentElement.classList.add('departing');});
  }
}
