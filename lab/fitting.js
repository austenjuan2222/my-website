const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const demos=[
  {id:'demo-0',title:'白色基本 Tee',g:[1.14,3.06],m:.37},
  {id:'demo-1',title:'寬版白色大學 Tee',g:[49.7,1.39],m:25},
  {id:'demo-2',title:'亞麻白襯衫',g:[98.2,3.33],m:49.86},
  {id:'demo-3',title:'灰色連帽上衣',g:[1.14,93.3],m:74.77},
  {id:'demo-4',title:'黑邊滾領 Tee',g:[49.7,95.3],m:99.35},
  {id:'demo-5',title:'靛藍牛仔外套',g:[0,0],m:0,sheet:'extra'},
  {id:'demo-6',title:'森林綠針織上衣',g:[50,0],m:50,sheet:'extra'},
  {id:'demo-7',title:'卡其工裝外套',g:[100,0],m:100,sheet:'extra'},
  {id:'demo-8',title:'海軍藍 Tee × 米白工裝褲',g:[0,0],m:0,sheet:'wardrobe'},
  {id:'demo-9',title:'淺藍牛仔褲 × 黑色斜背包',g:[50,0],m:50,sheet:'wardrobe'},
  {id:'demo-10',title:'炭灰打褶褲 × 橄欖綠棒球帽',g:[100,0],m:100,sheet:'wardrobe'},
  {id:'demo-11',title:'橄欖綠襯衫外套 × 米色直筒褲',g:[0,0],m:0,sheet:'lookbook'},
  {id:'demo-12',title:'酒紅條紋橄欖球衫 × 奶油色斜紋褲',g:[50,0],m:50,sheet:'lookbook'},
  {id:'demo-13',title:'黑色西裝外套 × 灰色西褲',g:[100,0],m:100,sheet:'lookbook'}
].map(d=>({...d,kind:'demo',category:'tops'}));
const outfitCount=demos.length, cardCount=outfitCount*2;
let pos=0,target=0,current=-1,drag=null,velocity=0,frame=0,last=performance.now(),intro=reduced?1:0;
let pointerX=0,pointerY=0,cursorX=0,cursorY=0,sx=0,sy=0;
const cursor=document.querySelector('.cur'),sceneBox=document.querySelector('.fitting-scene');
$('studio').addEventListener('pointerenter',()=>cursor.classList.add('visible'));
$('studio').addEventListener('pointerleave',()=>cursor.classList.remove('visible'));
$('studio').addEventListener('pointermove',e=>{pointerX=e.clientX;pointerY=e.clientY;cursor.querySelector('span').textContent=e.target.closest('.garment-card')?'預覽':'拖曳';});
const wrap=(n,size)=>((n%size)+size)%size;
function crop(n,item){n.dataset.sheet=item.sheet||'';n.style.backgroundPosition=`${item.g[0]}% ${item.g[1]}%`;}
function setFigure(n,item){n.dataset.sheet=item.sheet||'';n.style.backgroundPositionX=item.m+'%';}
function cardOffset(index,position){return wrap(index-position+outfitCount,cardCount)-outfitCount;}
const cards=Array.from({length:cardCount},(_,i)=>{
  const item=demos[i%outfitCount],button=node('button',undefined,'glass garment-card');button.type='button';button.setAttribute('aria-label',`${item.title}，預製穿搭預覽（點一下換上）`);
  const image=node('span',undefined,'garment');crop(image,item);button.append(image,node('strong',item.title),node('small','預製穿搭預覽'));
  button.addEventListener('click',()=>{if(drag?.moved)return;target+=cardOffset(i,Math.round(target));start();});$('arc').append(button);return button;
});
let animations=[];
function show(index){
  current=index;const item=demos[index];$('item-name').textContent=item.title;$('outfit-count').textContent=`${index+1} / ${outfitCount} · 示範服裝`;crop($('buy-thumb'),item);updateSaveButton();
  animations.forEach(a=>a.cancel());animations=[];
  setFigure($('m-next'),item);
  if(reduced){setFigure($('m-cur'),item);return;}
  const clip=$('m-next').animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0% 0)'}],{duration:950,easing:'cubic-bezier(.65,0,.35,1)',fill:'forwards'});
  animations=[clip,document.querySelector('.scan-grid').animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)',offset:.5},{clipPath:'inset(100% 0 0 0)'}],1092),document.querySelector('.scan').animate([{top:'0%',opacity:0,transform:'scaleX(.2)'},{top:'6%',opacity:1,transform:'scaleX(1)',offset:.08},{top:'94%',opacity:1,offset:.92},{top:'100%',opacity:0,transform:'scaleX(.2)'}],{duration:950,easing:'cubic-bezier(.65,0,.35,1)'})];
  clip.finished.then(()=>{setFigure($('m-cur'),item);animations.forEach(a=>a.cancel());animations=[];}).catch(()=>{});
}
function renderArc(time){
  const dt=Math.min(40,time-last);last=time;intro=Math.min(1,intro+dt/1300);const ie=1-(1-intro)**3;
  if(!drag)pos=reduced?target:pos+(target-pos)*(1-.89**(dt/16.67));
  const w=document.documentElement.clientWidth,h=document.querySelector('.fitting-scene').clientHeight,mobile=w<768;
  if(!reduced&&!mobile){cursorX+=(pointerX-cursorX)*.22;cursorY+=(pointerY-cursorY)*.22;cursor.style.transform=`translate(${cursorX-29}px,${cursorY-29}px)`;sx+=((pointerX/w-.5)-sx)*.06;sy+=((pointerY/h-.5)-sy)*.06;sceneBox.querySelector('.room').style.transform=`translate(${-sx*22}px,${-sy*14}px) scale(${1.08-.03*ie})`;}
  const cw=mobile?Math.min(w*.30,170):Math.min(w*.148,h*.33);document.documentElement.style.setProperty('--CW',cw+'px');
  const xs=(mobile?[0,.36,.5,.56,.6,.62]:[0,.215,.345,.432,.49,.52]).map(x=>x*w);
  cards.forEach((card,i)=>{
    const u=cardOffset(i,pos),a=Math.abs(u),sg=Math.sign(u),b=Math.min(4,Math.floor(a)),x=sg*(xs[b]+(xs[b+1]-xs[b])*Math.min(1,a-b))*ie;
    const s=a<1?.55+.45*a:1/(1+.3*(a-1)**1.15),z=a<1?-260*(1-a):-110*(a-1),ry=-sg*(a<1?16*a:16+9*Math.min(2,a-1));
    const opacity=Math.max(0,Math.min(a,1,a>3.4?1-(a-3.4)/.8:1))*ie;
    const y=(reduced?0:Math.sin(time/1000*1.1+i)*h*.006*Math.min(1,a))-(1-s)*h*.04;
    card.style.transform=`translate(${x}px,${y}px) perspective(1300px) translateZ(${z}px) rotateY(${ry}deg) scale(${s*(.6+.4*ie)})`;
    card.style.opacity=opacity;card.style.filter=`blur(${Math.max(0,a-1.6)*2.4}px)`;card.style.zIndex=a<1?1:Math.round(100-10*a);card.style.visibility=opacity<.01?'hidden':'visible';
    card.tabIndex=opacity<.2?-1:0;
  });
  const index=wrap(Math.round(target),outfitCount);if(!drag&&Math.abs(target-pos)<.02&&index!==current)show(index);
  if(!reduced&&!document.hidden&&document.querySelector('.fitting-scene').getBoundingClientRect().bottom>0)frame=requestAnimationFrame(renderArc);else frame=0;
}
function start(){if(!frame){last=performance.now();frame=requestAnimationFrame(renderArc);}}
addEventListener('scroll',start,{passive:true});addEventListener('resize',start);document.addEventListener('visibilitychange',start);
$('next').onclick=()=>{target++;start();};$('previous').onclick=()=>{target--;start();};
$('studio').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();target+=e.key==='ArrowRight'?1:-1;start();});
$('studio').addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,pos,lastX:e.clientX,time:e.timeStamp,moved:false};velocity=0;});
$('studio').addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(e.clientY-drag.y)){drag.moved=true;pos=drag.pos-dx/(innerWidth*(innerWidth<768?.36:.215));velocity=(e.clientX-drag.lastX)/Math.max(1,e.timeStamp-drag.time);drag.lastX=e.clientX;drag.time=e.timeStamp;start();}});
function release(){if(!drag)return;const moved=drag.moved;if(moved)target=Math.round(pos-velocity*1.8);setTimeout(()=>{drag=null;start();},0);}
addEventListener('pointerup',release);addEventListener('pointercancel',release);
let wheel=0,wheelTime=0;$('studio').addEventListener('wheel',e=>{if(!e.shiftKey&&Math.abs(e.deltaX)<Math.abs(e.deltaY))return;e.preventDefault();wheel+=e.deltaX||e.deltaY;if(Math.abs(wheel)>60&&performance.now()-wheelTime>260){target+=Math.sign(wheel);wheel=0;wheelTime=performance.now();start();}},{passive:false});
const SAVED_KEY='mj-fitting-saved-outfits-v1';
let saved=[];
function savedStatus(text){$('saved-status').textContent=text;}
function updateSaveButton(){
  const item=demos[Math.max(0,current)],button=$('save-demo'),active=saved.includes(item);
  button.setAttribute('aria-pressed',String(active));button.textContent=active?'已收藏':'收藏這套';
}
function persistSaved(){
  try{localStorage.setItem(SAVED_KEY,JSON.stringify(saved.map(item=>item.id)));return true;}
  catch{savedStatus('瀏覽器儲存空間不足，收藏沒有存下來。');return false;}
}
try{
  const raw=JSON.parse(localStorage.getItem(SAVED_KEY)||'[]');
  saved=(Array.isArray(raw)?raw:[]).filter(id=>typeof id==='string').map(id=>demos.find(d=>d.id===id)).filter(Boolean).filter((item,index,list)=>list.indexOf(item)===index);
}catch{savedStatus('收藏無法讀取，已開啟空白清單。');}
function renderSaved(){
  $('saved-count').textContent=`${saved.length} 套`;
  const list=$('saved-list');
  list.replaceChildren(...saved.map(item=>{
    const article=node('article');
    const image=node('div',undefined,'garment demo-crop');crop(image,item);image.setAttribute('role','img');image.setAttribute('aria-label',item.title);
    const view=node('button','查看');view.type='button';view.setAttribute('aria-label',`查看示範：${item.title}`);view.onclick=()=>goToDemo(item);
    const remove=node('button','移除');remove.type='button';remove.setAttribute('aria-label',`移除收藏：${item.title}`);remove.onclick=()=>toggleSaved(item);
    article.append(image,node('p',item.title),view,remove);return article;
  }));
  if(!saved.length)list.append(node('p','還沒有收藏。\n回到上方示範，看到喜歡的一套就按「收藏這套」。','board-empty'));
  updateSaveButton();
}
function goToDemo(item){
  const index=demos.indexOf(item);if(index<0)return;
  const half=Math.floor(outfitCount/2);
  target+=wrap(index-Math.round(target)+half,outfitCount)-half;start();
  document.querySelector('.fitting-scene').scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
}
function toggleSaved(item){
  const previousSaved=[...saved],had=saved.includes(item);
  saved=had?saved.filter(d=>d!==item):[...saved,item];
  if(!persistSaved()){saved=previousSaved;renderSaved();return;}
  renderSaved();savedStatus(had?`已移除「${item.title}」的收藏。`:`已收藏「${item.title}」。`);
}
$('save-demo').onclick=()=>toggleSaved(demos[Math.max(0,current)]);
show(0);start();renderSaved();
