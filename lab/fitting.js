import {categories,validWear,safeImage,escapeHtml} from './upgrade-core.js?v=20261204c';
import {initManualFit,addManualGarment,beginAiGarment} from './manual-fit.js?v=20261206b';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const demos=[
  {id:'demo-0',title:'白色基本 Tee',g:[1.14,3.06],m:.37},
  {id:'demo-1',title:'寬版白色大學 Tee',g:[49.7,1.39],m:25},
  {id:'demo-2',title:'亞麻白襯衫',g:[98.2,3.33],m:49.86},
  {id:'demo-3',title:'灰色連帽上衣',g:[1.14,93.3],m:74.77},
  {id:'demo-4',title:'黑邊滾領 Tee',g:[49.7,95.3],m:99.35}
].map(d=>({...d,kind:'demo',category:'tops'}));
let pos=0,target=0,current=-1,drag=null,velocity=0,frame=0,last=performance.now(),intro=reduced?1:0;
let pointerX=0,pointerY=0,cursorX=0,cursorY=0,sx=0,sy=0;
const cursor=document.querySelector('.cur'),sceneBox=document.querySelector('.fitting-scene');
$('studio').addEventListener('pointerenter',()=>cursor.classList.add('visible'));
$('studio').addEventListener('pointerleave',()=>cursor.classList.remove('visible'));
$('studio').addEventListener('pointermove',e=>{pointerX=e.clientX;pointerY=e.clientY;cursor.querySelector('span').textContent=e.target.closest('.garment-card')?'預覽':'拖曳';});
const wrap=(n,size)=>((n%size)+size)%size;
function crop(n,item){n.style.backgroundPosition=`${item.g[0]}% ${item.g[1]}%`;}
const cards=Array.from({length:10},(_,i)=>{
  const item=demos[i%5],button=node('button',undefined,'glass garment-card');button.type='button';button.setAttribute('aria-label',`示範換裝：${item.title}`);
  const image=node('span',undefined,'garment');crop(image,item);button.append(image,node('strong',item.title),node('small','預製穿搭預覽'));
  button.addEventListener('click',()=>{if(drag?.moved)return;target+=wrap(i-Math.round(target)+5,10)-5;});$('arc').append(button);return button;
});
let animations=[];
function show(index){
  current=index;const item=demos[index];$('item-name').textContent=item.title;$('outfit-count').textContent=`${index+1} / 5 · 示範服裝`;crop($('buy-thumb'),item);
  animations.forEach(a=>a.cancel());animations=[];
  $('m-next').style.backgroundPositionX=item.m+'%';
  if(reduced){$('m-cur').style.backgroundPositionX=item.m+'%';return;}
  const clip=$('m-next').animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0% 0)'}],{duration:950,easing:'cubic-bezier(.65,0,.35,1)',fill:'forwards'});
  animations=[clip,document.querySelector('.scan-grid').animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)',offset:.5},{clipPath:'inset(100% 0 0 0)'}],1092),document.querySelector('.scan').animate([{top:'0%',opacity:0,transform:'scaleX(.2)'},{top:'6%',opacity:1,transform:'scaleX(1)',offset:.08},{top:'94%',opacity:1,offset:.92},{top:'100%',opacity:0,transform:'scaleX(.2)'}],{duration:950,easing:'cubic-bezier(.65,0,.35,1)'})];
  clip.finished.then(()=>{$('m-cur').style.backgroundPositionX=item.m+'%';animations.forEach(a=>a.cancel());animations=[];}).catch(()=>{});
}
function renderArc(time){
  const dt=Math.min(40,time-last);last=time;intro=Math.min(1,intro+dt/1300);const ie=1-(1-intro)**3;
  if(!drag)pos=reduced?target:pos+(target-pos)*(1-.89**(dt/16.67));
  const w=document.documentElement.clientWidth,h=document.querySelector('.fitting-scene').clientHeight,mobile=w<768;
  if(!reduced&&!mobile){cursorX+=(pointerX-cursorX)*.22;cursorY+=(pointerY-cursorY)*.22;cursor.style.transform=`translate(${cursorX-29}px,${cursorY-29}px)`;sx+=((pointerX/w-.5)-sx)*.06;sy+=((pointerY/h-.5)-sy)*.06;sceneBox.querySelector('.room').style.transform=`translate(${-sx*22}px,${-sy*14}px) scale(${1.08-.03*ie})`;}
  const cw=mobile?Math.min(w*.30,170):Math.min(w*.148,h*.33);document.documentElement.style.setProperty('--CW',cw+'px');
  const xs=(mobile?[0,.36,.5,.56,.6,.62]:[0,.215,.345,.432,.49,.52]).map(x=>x*w);
  cards.forEach((card,i)=>{
    const u=wrap(i-pos+5,10)-5,a=Math.abs(u),sg=Math.sign(u),b=Math.min(4,Math.floor(a)),x=sg*(xs[b]+(xs[b+1]-xs[b])*(a-b))*ie;
    const s=a<1?.55+.45*a:1/(1+.3*(a-1)**1.15),z=a<1?-260*(1-a):-110*(a-1),ry=-sg*(a<1?16*a:16+9*Math.min(2,a-1));
    const opacity=Math.max(0,Math.min(a,1,a>3.4?1-(a-3.4)/.8:1))*ie;
    const y=(reduced?0:Math.sin(time/1000*1.1+i)*h*.006*Math.min(1,a))-(1-s)*h*.04;
    card.style.transform=`translate(${x}px,${y}px) perspective(1300px) translateZ(${z}px) rotateY(${ry}deg) scale(${s*(.6+.4*ie)})`;
    card.style.opacity=opacity;card.style.filter=`blur(${Math.max(0,a-1.6)*2.4}px)`;card.style.zIndex=a<1?1:Math.round(100-10*a);card.style.visibility=opacity<.01?'hidden':'visible';
    card.tabIndex=opacity<.2?-1:0;
  });
  const index=wrap(Math.round(target),5);if(!drag&&Math.abs(target-pos)<.02&&index!==current)show(index);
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
show(0);start();

let catalogue=[],own=[],board=[],kind='item',filter='all';
function status(text){$('board-status').textContent=text;}
function isOwn(item){return item&&item.kind==='own'&&typeof item.id==='string'&&item.id.startsWith('own-')&&typeof item.title==='string'&&item.title.length<=60&&Object.hasOwn(categories,item.category)&&safeImage(item.image,true);}
try{
  const state=JSON.parse(localStorage.getItem('mj-wardrobe')||'{}');
  own=Array.isArray(state.own)?state.own.filter(isOwn).slice(0,12):[];
  board=Array.isArray(state.board)?state.board.map(item=>demos.find(d=>d.id===item?.id)||own.find(o=>o.id===item?.id)||(validWear(item)?item:null)).filter(Boolean).slice(0,8):[];
  $('board-name').value=typeof state.name==='string'?state.name.slice(0,60):'';
}catch{status('儲存資料無法讀取，已開啟空白搭配板。');}
function save(){try{localStorage.setItem('mj-wardrobe',JSON.stringify({own,board,name:$('board-name').value}));status('已儲存在這個瀏覽器。');}catch{status('瀏覽器儲存空間不足。請先下載搭配頁，或移除幾張自己的照片。');}}
function imageNode(item){
  if(item.kind==='demo'){const image=node('div',undefined,'garment demo-crop');crop(image,item);image.setAttribute('role','img');image.setAttribute('aria-label',item.title);return image;}
  const image=node('img',undefined,'wear-image');image.src=item.image;image.alt=item.title;image.loading='lazy';image.referrerPolicy='no-referrer';
  image.onerror=()=>{const missing=node('div','圖片暫時無法載入，可查看原始來源。','wear-image missing');image.replaceWith(missing);};return image;
}
function add(item){if(board.some(i=>i.id===item.id)){status('這件已經在搭配板裡。');return;}if(board.length>=8){status('一套最多 8 件，請先移除一些。');return;}board.push(item);renderBoard();renderGrid();status(`已加入「${item.title.slice(0,35)}」，可往下查看搭配板。`);}
function renderBoard(){
  $('board-count').textContent=`${board.length} / 8 件`;
  $('board').replaceChildren(...board.map(item=>{
    const article=node('article');article.append(imageNode(item),node('p',item.title));const remove=node('button','移除');remove.type='button';remove.setAttribute('aria-label',`移除${item.title}`);remove.onclick=()=>{board=board.filter(i=>i.id!==item.id);renderBoard();renderGrid();$('board-name').focus();};article.append(remove);return article;
  }));
  if(!board.length)$('board').append(node('p','還沒有選衣服。\n從上方圖庫加入單品，或上傳自己的衣服照片。','board-empty'));
}
function renderGrid(){
  document.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
  document.querySelector('.filter-list').hidden=kind==='look';
  const query=$('wear-search').value.toLocaleLowerCase().trim();
  const items=(kind==='own'?own:catalogue.filter(i=>i.kind===kind)).filter(i=>(kind==='look'||filter==='all'||filter===i.category)&&`${i.title} ${categories[i.category]}`.toLocaleLowerCase().includes(query));
  $('empty').hidden=items.length>0;
  $('wear-grid').replaceChildren(...items.map(item=>{
    const article=node('article',undefined,'wear-card');article.dataset.kind=item.kind;article.append(imageNode(item),node('h3',item.title));const actions=node('div',undefined,'actions');const button=node('button',board.some(i=>i.id===item.id)?'已加入':'加入搭配');button.type='button';button.setAttribute('aria-pressed',String(board.some(i=>i.id===item.id)));button.onclick=()=>add(item);actions.append(button);
    if(item.source){const source=node('a','WEAR 原頁');source.href=item.source;source.target='_blank';source.rel='noopener';actions.append(source);}
    else{const remove=node('button','刪除照片');remove.type='button';remove.onclick=()=>{own=own.filter(i=>i.id!==item.id);board=board.filter(i=>i.id!==item.id);save();renderGrid();renderBoard();$('wear-search').focus();};actions.append(remove);}
    if(item.kind==='item'||item.kind==='own'){const place=node('button','AI 取衣服搭配');place.type='button';place.className='manual-place';place.setAttribute('aria-label',`放上模特兒：${item.title}`);place.onclick=async()=>{place.disabled=true;place.textContent='正在載入照片…';const opened=await beginAiGarment(item);place.disabled=false;place.textContent=opened?'AI 取衣服搭配':$('mf-status').textContent;};actions.append(place);}
    article.append(actions);return article;
  }));
}
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind;renderGrid();});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderGrid();});
$('wear-search').addEventListener('input',renderGrid);$('save-demo').onclick=()=>add(demos[Math.max(0,current)]);$('save-board').onclick=save;
$('clear-board').onclick=()=>{board=[];renderBoard();renderGrid();save();};
$('upload-form').addEventListener('submit',async e=>{
  e.preventDefault();const file=$('upload').files[0];if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){status('請選擇不超過 8 MB 的 JPEG、PNG 或 WebP 圖片。');return;}
  if(own.length>=12){status('最多保留 12 張自己的衣服，請先刪除一些照片。');return;}
  let bitmap;
  try{bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas'),scale=Math.min(1,800/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);const image=canvas.toDataURL('image/webp',.85);if(!safeImage(image,true))throw Error('large');const item={id:'own-'+crypto.randomUUID(),kind:'own',title:$('upload-name').value.trim()||'我的衣服',category:$('upload-category').value,image};own.push(item);kind='own';filter='all';document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.filter==='all')));$('wear-search').value='';save();renderGrid();$('upload-form').reset();}
  catch{status('這張圖片無法處理，請換一張較小的 JPEG、PNG 或 WebP。');}finally{bitmap?.close();}
});
$('export-board').onclick=()=>{
  if(!board.length){status('先加入至少一件衣服，再下載搭配。');return;}
  const title=escapeHtml($('board-name').value.trim()||'我的穿搭靈感');
  const entries=board.map(item=>{
    let visual;
    if(item.kind==='demo'){const url=new URL('lab/img/fitting/garments.webp',location.href).href;visual=`<div style="height:260px;background:url('${escapeHtml(url)}') ${item.g[0]}% ${item.g[1]}% / 320% 212.5% no-repeat"></div>`;}
    else visual=`<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" referrerpolicy="no-referrer">`;
    return `<article>${visual}<p>${escapeHtml(item.title)}</p>${item.source?`<a href="${escapeHtml(item.source)}" target="_blank" rel="noopener">查看 WEAR 原頁</a>`:'<p>個人衣服／示範</p>'}</article>`;
  }).join('');
  const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font:16px/1.7 system-ui;background:#f5f3ee;color:#242923;max-width:1000px;margin:40px auto;padding:20px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:24px}img{width:100%;height:260px;object-fit:contain;background:white}article{min-width:0;overflow-wrap:anywhere}a{color:inherit}@media print{body{margin:0}}</style><h1>${title}</h1><p>我的穿搭靈感 · ${new Date().toLocaleDateString('zh-TW')} · MJ 穿搭試驗室</p><main>${entries}</main><p>外部圖片需連網，權利屬原作者與品牌。可使用瀏覽器列印儲存 PDF。</p></html>`;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=node('a');a.href=url;a.download='my-outfit.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('已下載搭配頁，開啟後也可列印成 PDF；WEAR 圖片需連網。');
};
renderBoard();renderGrid();
initManualFit();
$('export-png').onclick=async()=>{
  if(!board.length){status('先加入至少一件衣服，再下載搭配圖。');return;}
  const button=$('export-png');button.disabled=true;const snapshot=[...board],title=$('board-name').value.trim()||'我的穿搭靈感';
  const load=src=>new Promise((resolve,reject)=>{const image=new Image();image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';const timeout=setTimeout(()=>{image.src='';reject(Error('timeout'));},15000);image.onload=()=>{clearTimeout(timeout);resolve(image);};image.onerror=()=>{clearTimeout(timeout);reject(Error('image'));};image.src=src;});
  try{
    status('正在製作搭配圖…');const images=await Promise.all(snapshot.map(item=>load(item.kind==='demo'?'lab/img/fitting/garments.webp':item.image)));
    const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=210+Math.ceil(snapshot.length/3)*430;const ctx=canvas.getContext('2d');ctx.fillStyle='#f5f3ee';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#242923';ctx.font='500 38px system-ui';ctx.fillText(title,50,70,1100);ctx.font='18px system-ui';ctx.fillText(`MJ 穿搭試驗室 / ${new Date().toLocaleDateString('zh-TW')} / 圖片權利屬原作者與品牌`,50,115);
    snapshot.forEach((item,i)=>{const image=images[i],x=50+i%3*380,y=155+Math.floor(i/3)*430;ctx.fillStyle='#ffffff';ctx.fillRect(x,y,340,300);
      if(item.kind==='demo'){const cropSize=image.naturalWidth/3.2;ctx.drawImage(image,(image.naturalWidth-cropSize)*item.g[0]/100,(image.naturalHeight-cropSize)*item.g[1]/100,cropSize,cropSize,x+20,y,300,300);}
      else{const scale=Math.min(340/image.width,300/image.height),w=image.width*scale,h=image.height*scale;ctx.drawImage(image,x+(340-w)/2,y+(300-h)/2,w,h);}
      ctx.fillStyle='#242923';ctx.font='17px system-ui';const chars=[...item.title],lines=[];let line='';for(const char of chars){if(ctx.measureText(line+char).width>330){lines.push(line);line='';}line+=char;}if(line)lines.push(line);lines.slice(0,3).forEach((text,row)=>ctx.fillText(text,x,y+330+row*24));ctx.font='13px system-ui';ctx.fillStyle='#62665e';ctx.fillText(item.source?item.source.replace('https://',''):'個人衣服 / 示範',x,y+410,340);
    });
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('canvas');const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='my-outfit.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('已下載搭配圖，原頁連結也標在圖上。');
  }catch{status('部分來源不允許圖片匯出或暫時連不上。請改用「下載搭配頁」，會保留原圖與來源連結。');}finally{button.disabled=false;}
};
try{
  const response=await fetch('lab/wear-catalogue.json?v=20261206b',{cache:'no-cache',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('catalogue');const data=await response.json();if(!Array.isArray(data.items))throw Error('shape');catalogue=data.items.filter(validWear);if(!catalogue.length)throw Error('empty');
  const date=new Date(data.updatedAt);$('catalogue-status').textContent=`${catalogue.filter(i=>i.kind==='item').length} 件單品、${catalogue.filter(i=>i.kind==='look').length} 張穿搭 · 圖庫更新：${Number.isNaN(+date)?'時間未知':date.toLocaleString('zh-TW')} · 原圖預覽`;
  renderGrid();
}catch{$('catalogue-status').textContent='WEAR 圖庫暫時無法讀取。可重新整理，或展開下方「加入自己的衣服照片」繼續搭配。';}
