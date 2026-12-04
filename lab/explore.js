const $=id=>document.getElementById(id);
const featured=[
  {title:'國道車速預報',category:'AIoT / 技術與研究',text:'從交通資料到聯邦學習。看影片、研究結果，或親手調整教學實驗。',href:'about.html#aiot',poster:'lab/img/series-aiot.svg',preview:'lab/img/aiot-demo.jpg'},
  {title:'課表空堂助手',category:'生活 / 找回自己的時間',text:'從每週課表找到能出發的空檔，下一堂課之前，留點時間給自己。',href:'campus.html',poster:'lab/img/series-campus.svg',preview:'lab/img/preview-campus.webp'},
  {title:'穿搭試驗室',category:'互動 / 把靈感穿起來',text:'玻璃卡片環繞的試衣間，接上 WEAR 圖庫和自己的衣服，留下一套搭配。',href:'fitting.html',poster:'lab/img/series-fitting.svg',preview:'lab/img/preview-fitting.webp'}
];
for(const f of featured){const a=document.createElement('a');a.className='feature';a.href=f.href;const visual=document.createElement('div');visual.className='feature-visual';for(const [src,cls] of [[f.poster,''],[f.preview,'hover-preview']]){const img=document.createElement('img');img.src=src;img.alt='';img.loading='lazy';img.className=cls;visual.append(img);}a.append(visual);for(const [tag,text,cls] of [['p',f.category,'category'],['h3',f.title,''],['p',f.text,'']]){const n=document.createElement(tag);n.textContent=text;n.className=cls;a.append(n);}$('featured-grid').append(a);}
const steps=[
  {title:'先讓資料動起來',hint:'調整雜訊或離線機率，觀察車速曲線與誤差怎麼變化。',url:'privacy-lab.html'},
  {title:'讓生活留下一點空白',hint:'載入示範課表，或加入一堂課，看看下一堂課之前的時間。',url:'campus.html'},
  {title:'把靈感變成一套搭配',hint:'左右切換示範衣服，往下逛 WEAR 圖庫，選一件加入搭配板。',url:'fitting.html'}
];
let mode='tour',index=0,remaining=40,paused=false,timer=null;
function update(){const total=mode==='tour'?120:30,done=(mode==='tour'?index*40:0)+(mode==='tour'?40:30)-remaining;$('seconds').textContent=remaining;$('tour-progress').max=total;$('tour-progress').value=done;}
function load(){const step=steps[index];remaining=mode==='tour'?40:30;paused=false;$('pause').textContent='暫停倒數';$('pause').setAttribute('aria-pressed','false');$('experience').hidden=false;$('step-label').textContent=mode==='tour'?`第 ${index+1} 段 / 3 段`:'隨機體驗 / 30 秒';$('experience-title').textContent=step.title;$('experience-hint').textContent=step.hint;$('experience-frame').src=step.url;$('experience-frame').title=step.title+'互動體驗';$('open-full').href=step.url;$('next-step').textContent=mode==='random'?'再抽一個':index===2?'完成，認識作者':'下一段體驗';$('tour-status').textContent='倒數結束不會切走你的操作，可自行前往下一段。';clearInterval(timer);timer=setInterval(()=>{if(paused||document.hidden||remaining<=0)return;remaining--;update();if(remaining===0){$('tour-status').textContent='這一段時間到了。可以繼續玩，或按下方按鈕接著探索。';clearInterval(timer);}},1000);update();$('experience').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});}
function begin(nextMode){mode=nextMode;if(mode==='random'){const others=steps.map((_,i)=>i).filter(i=>i!==index);index=others[Math.floor(Math.random()*others.length)];}else index=0;const url=new URL(location.href);url.searchParams.set('mode',mode);history.replaceState(null,'',url);load();}
$('tour').onclick=()=>begin('tour');$('random').onclick=()=>begin('random');$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'繼續倒數':'暫停倒數';$('pause').setAttribute('aria-pressed',String(paused));};
$('next-step').onclick=()=>{if(mode==='random'){begin('random');return;}if(index===2){location.href='about.html#contact';return;}index++;load();};
$('compare').addEventListener('input',()=>{const value=$('compare').value;$('compare-old').style.clipPath=`inset(0 ${100-value}% 0 0)`;$('compare-line').style.left=value+'%';$('compare-value').textContent=value+'%';});
const initial=new URLSearchParams(location.search).get('mode');if(['tour','random'].includes(initial))begin(initial);
