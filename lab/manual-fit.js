import {WIDTH,HEIGHT,MAX_LAYERS,X_MIN,X_MAX,Y_MIN,Y_MAX,MIN_SCALE,MAX_SCALE,MIN_OPACITY,MAX_OPACITY,validGarment,createLayer,defaultTransform,normalizeTransform,setCrop,normalizeState} from './manual-fit-core.js?v=20261206b';
import {safeImage} from './upgrade-core.js?v=20261221mc';
import {openGarmentCutout} from './garment-cutout.js?v=20261206a';
import {openAiGarment} from './garment-ai-ui.js?v=20261206b';

const KEY='mj-manual-fit';
let state={version:1,layers:[],selected:-1},root,canvas,ctx,model,modelReady=false,drag=null,saveTimer,editing=false;
const pictures=new Map();
const $=id=>root.querySelector(`#mf-${id}`);
const fields={x:['左右',X_MIN,X_MAX,1],y:['上下',Y_MIN,Y_MAX,1],scale:['大小',MIN_SCALE,MAX_SCALE,.01],rotation:['角度',-180,180,1],opacity:['透明度',MIN_OPACITY,MAX_OPACITY,.01]};
const cropNames={top:'裁掉上方',bottom:'裁掉下方',left:'裁掉左方',right:'裁掉右方'};
const selected=()=>state.layers[state.selected];
const layerImage=layer=>layer.cutout||layer.item.image;
function announce(message){$('status').textContent=message;}
function save(){
  clearTimeout(saveTimer);
  try{localStorage.setItem(KEY,JSON.stringify(state));}
  catch{announce('瀏覽器儲存空間不足或無法使用。畫布仍保留，請下載 JSON 備份。');}
}
function changed(){draw();syncControls();clearTimeout(saveTimer);saveTimer=setTimeout(save,300);}
function imageFor(src){
  if(pictures.has(src))return pictures.get(src);
  let complete;const loaded=new Promise(resolve=>{complete=resolve;});
  const entry={image:new Image(),ready:false,error:false,loaded};pictures.set(src,entry);
  const image=entry.image;image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
  const timer=setTimeout(()=>{image.src='';failed();},15000);
  function failed(){if(entry.error||entry.ready)return;clearTimeout(timer);entry.error=true;complete(false);if(!state.layers.some(layer=>layerImage(layer)===src))return;draw();renderLayers();announce('有圖片無法載入或來源不允許跨域使用。請移除該件，或上傳自己的衣服照片。');}
  image.onload=()=>{clearTimeout(timer);if(entry.error)return;entry.ready=true;complete(true);draw();renderLayers();};
  image.onerror=failed;image.src=src;return entry;
}
function geometry(layer,image){
  const c=layer.crop,sw=image.naturalWidth*(1-(c.left+c.right)/100),sh=image.naturalHeight*(1-(c.top+c.bottom)/100);
  const fit=Math.min(280/sw,480/sh)*layer.transform.scale;
  return {sx:image.naturalWidth*c.left/100,sy:image.naturalHeight*c.top/100,sw,sh,w:sw*fit,h:sh*fit};
}
function draw(selection=true){
  if(!ctx)return;
  const dpr=Math.min(devicePixelRatio||1,2);ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#eeeae2';ctx.fillRect(0,0,WIDTH,HEIGHT);
  if(modelReady){
    ctx.drawImage(model,0,0,WIDTH,HEIGHT);
  }
  state.layers.forEach((layer,index)=>{
    const entry=pictures.get(layerImage(layer));if(!entry?.ready)return;
    const g=geometry(layer,entry.image),t=layer.transform;
    ctx.save();ctx.translate(t.x,t.y);ctx.rotate(t.rotation*Math.PI/180);ctx.globalAlpha=t.opacity;
    ctx.drawImage(entry.image,g.sx,g.sy,g.sw,g.sh,-g.w/2,-g.h/2,g.w,g.h);
    if(selection&&index===state.selected){ctx.globalAlpha=1;ctx.strokeStyle='#345b40';ctx.lineWidth=2;ctx.setLineDash([8,5]);ctx.strokeRect(-g.w/2,-g.h/2,g.w,g.h);}
    ctx.restore();
  });
}
function renderLayers(){
  for(const src of pictures.keys())if(!state.layers.some(layer=>layerImage(layer)===src||layer.item.image===src))pictures.delete(src);
  $('layers').replaceChildren();
  [...state.layers].reverse().forEach((layer,reverseIndex)=>{
    const index=state.layers.length-1-reverseIndex,li=document.createElement('li'),button=document.createElement('button');
    const entry=pictures.get(layerImage(layer));
    button.type='button';button.textContent=`${index+1}. ${layer.item.title}${entry?.error?'（圖片無法載入）':!entry?.ready?'（載入中）':layer.cutout?'（已去背）':''}`;
    button.setAttribute('aria-pressed',String(state.selected===index));button.onclick=()=>{state.selected=index;changed();renderLayers();};li.append(button);$('layers').append(li);
  });
  $('empty').hidden=Boolean(state.layers.length);syncControls();
}
function syncControls(){
  const layer=selected();$('controls').disabled=!layer;
  for(const key of Object.keys(fields)){const input=$(key);input.value=layer?.transform[key]??fields[key][1];$(key+'-value').value=input.value;}
  for(const key of Object.keys(cropNames)){const input=$('crop-'+key);input.value=layer?.crop[key]??0;$('crop-'+key+'-value').value=input.value+'%';}
  $('back').disabled=!layer||state.selected===0;$('front').disabled=!layer||state.selected===state.layers.length-1;
}
function position(event){const r=canvas.getBoundingClientRect();return {x:(event.clientX-r.left)*WIDTH/r.width,y:(event.clientY-r.top)*HEIGHT/r.height};}
function hit(point){
  for(let i=state.layers.length-1;i>=0;i--){const layer=state.layers[i],entry=pictures.get(layerImage(layer));if(!entry?.ready)continue;
    const g=geometry(layer,entry.image),t=layer.transform,a=-t.rotation*Math.PI/180,dx=point.x-t.x,dy=point.y-t.y;
    if(Math.abs(dx*Math.cos(a)-dy*Math.sin(a))<=g.w/2&&Math.abs(dx*Math.sin(a)+dy*Math.cos(a))<=g.h/2)return i;
  }return -1;
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function originalImage(item){
  const url=new URL(item.image,location.href);
  if(item.kind==='item'&&url.hostname==='c.imgz.jp'&&/_215\.(jpg|png)$/i.test(url.pathname)){
    const clearer=imageFor(url.href.replace(/_215\.(jpg|png)$/i,'_500.$1'));
    if(clearer.ready||await clearer.loaded)return clearer.image;
  }
  const entry=imageFor(item.image);if(!entry.ready&&!await entry.loaded)throw Error('原圖無法載入');return entry.image;
}
function applyAi(layer,result){
  const item={...layer.item,image:result.sourceImage||layer.item.image,category:result.category};
  if(!state.layers.includes(layer)||!safeImage(result.dataURL,true)||!validGarment(item))throw Error('擷取圖片無法儲存');
  layer.cutout=result.dataURL;layer.item=item;layer.crop={top:0,bottom:0,left:0,right:0};layer.transform=defaultTransform(result.category);
  imageFor(layer.cutout);renderLayers();changed();announce('已將 AI 擷取的衣物放到全身人台，可拖曳調整或手動修邊。');
}
export async function beginAiGarment(item){
  if(!root||editing||!validGarment(item))return false;
  if(state.layers.length>=MAX_LAYERS){announce('最多 8 件衣物，請先移除一件。');return false;}
  editing=true;
  try{const original=await originalImage(item);
    await openAiGarment({image:original,images:item.images||[],category:item.category,onApply:result=>{
      if(!addManualGarment(item))throw Error('無法加入衣物');applyAi(selected(),result);
      root.scrollIntoView({behavior:'instant',block:'start'});
    }});
    return true;
  }catch(error){announce(`AI 衣物擷取無法開啟：${error.message}`);return false;}finally{editing=false;}
}
export function addManualGarment(item){
  if(!root||!validGarment(item))return false;
  if(state.layers.length>=MAX_LAYERS){announce(`最多 ${MAX_LAYERS} 件衣服，請先移除一件。`);return false;}
  const layer=createLayer(item);if(!layer)return false;
  state.layers.push(layer);state.selected=state.layers.length-1;imageFor(item.image);renderLayers();changed();announce(`已放上「${item.title}」。拖曳圖片或用下方控制調整。`);return true;
}
export function initManualFit(){
  root=document.getElementById('manual-fit');if(!root||canvas)return;
  root.className='manual-fit';
  root.innerHTML=`<div class="section-heading"><div><p class="eyebrow">自己搭，才是你的風格</p><h2>把靈感，<br>穿在畫布上。</h2></div><p class="intro-copy">從下方 WEAR 圖庫點「放上模特兒」，或加入自己的照片。<br>先用 AI 留下衣物，再放到全身人台搭配。這是平面預覽，不模擬真實合身。</p></div>
    <div class="mf-workspace"><div class="mf-preview"><canvas id="mf-canvas" tabindex="0" role="img" aria-label="手動穿搭畫布，點選衣服後拖曳，或以方向鍵移動；Shift 加快移動"></canvas><p>拖曳調位置 · 方向鍵微調 · Shift 加快</p></div>
    <div class="mf-panel"><h3>你的搭配圖層</h3><p id="mf-empty">畫布還沒有衣服。<a href="#catalogue">前往圖庫挑一件 →</a></p><ol id="mf-layers" aria-label="衣服圖層，由前至後"></ol>
    <fieldset id="mf-controls"><legend>調整選中的衣服</legend><div id="mf-fields"></div><details><summary>手動裁切圖片</summary><p>裁掉圖片四邊；要留下衣服輪廓，請使用「去背／修邊」。</p><div id="mf-crops"></div></details><div class="mf-actions"><button id="mf-ai" type="button">AI 只取衣服</button><button id="mf-cutout" type="button">手動修邊</button><button id="mf-original" type="button">恢復原圖</button><button id="mf-back" type="button">往後一層</button><button id="mf-front" type="button">往前一層</button><button id="mf-reset" type="button">重設這件</button><button id="mf-remove" type="button">移除這件</button></div></fieldset>
    <div class="mf-actions mf-exports"><button type="button" id="mf-png">下載搭配 PNG</button><button type="button" id="mf-json">備份 JSON</button><label class="mf-import">匯入 JSON<input type="file" id="mf-import" accept=".json,application/json"></label></div><p class="mf-note">搭配自動存在這台裝置。WEAR 圖片需連網，圖片權利屬原作者與品牌。</p><p id="mf-status" role="status" aria-live="polite">挑選第一件衣服開始搭配。</p></div></div>`;
  canvas=$('canvas');const dpr=Math.min(devicePixelRatio||1,2);canvas.width=WIDTH*dpr;canvas.height=HEIGHT*dpr;ctx=canvas.getContext('2d');
  if(!ctx){announce('這個瀏覽器無法使用畫布，請換個瀏覽器再試。');return;}
  for(const [key,[name,min,max,step]] of Object.entries(fields)){
    const label=document.createElement('label');label.htmlFor='mf-'+key;label.textContent=name;
    const output=document.createElement('output');output.id='mf-'+key+'-value';output.htmlFor='mf-'+key;
    const input=document.createElement('input');input.type='range';input.id='mf-'+key;input.min=min;input.max=max;input.step=step;label.append(output,input);$('fields').append(label);
    input.oninput=()=>{const layer=selected();if(!layer)return;layer.transform=normalizeTransform({...layer.transform,[key]:Number(input.value)});changed();};
  }
  for(const [key,name] of Object.entries(cropNames)){
    const label=document.createElement('label');label.htmlFor='mf-crop-'+key;label.textContent=name;
    const output=document.createElement('output');output.id='mf-crop-'+key+'-value';output.htmlFor='mf-crop-'+key;
    const input=document.createElement('input');input.type='range';input.id='mf-crop-'+key;input.min=0;input.max=90;input.step=1;label.append(output,input);$('crops').append(label);
    input.oninput=()=>{const layer=selected();if(!layer)return;layer.crop=setCrop(layer.crop,key,Number(input.value));changed();};
  }
  $('remove').onclick=()=>{if(!selected())return;state.layers.splice(state.selected,1);state.selected=Math.min(state.selected,state.layers.length-1);renderLayers();changed();announce('已移除選中的衣服。');};
  $('reset').onclick=()=>{const layer=selected();if(!layer)return;const reset=createLayer(layer.item);if(layer.cutout)reset.cutout=layer.cutout;state.layers[state.selected]=reset;renderLayers();changed();announce('已重設這件的位置與裁切，保留去背結果。');};
  $('cutout').onclick=async()=>{
    const layer=selected();if(!layer||editing)return;editing=true;
    try{
      announce('正在讀取原圖，準備去背…');
      const base=layer.cutout||null,original=imageFor(layerImage(layer));if(!original.ready&&!await original.loaded)throw Error('image');
      if(!state.layers.includes(layer))return;
      await openGarmentCutout({image:original.image,cutout:null,onApply:cutout=>{
        if(!state.layers.includes(layer))return;
        if(cutout!==null&&(typeof cutout!=='string'||!safeImage(cutout,true))){announce('去背圖片格式或大小無法儲存，原搭配保持不變。');return;}
        if(cutout===null){if(base)layer.cutout=base;else delete layer.cutout;}else layer.cutout=cutout;
        imageFor(layerImage(layer));renderLayers();changed();announce(cutout?'已套用去背，可繼續調整衣服位置。':'已還原衣服原圖。');
      }});
      announce('去背視窗已開啟；只有按「套用」才會改變搭配。');
    }catch{announce('原圖無法讀取或不允許去背處理。請稍後重試，或上傳自己的衣服照片。');}
    finally{editing=false;}
  };
  $('ai').onclick=async()=>{
    const layer=selected();if(!layer||editing)return;editing=true;
    try{const original=await originalImage(layer.item);if(!state.layers.includes(layer))return;
      await openAiGarment({image:original,images:layer.item.images||[],category:layer.item.category,onApply:result=>{
        applyAi(layer,result);
      }});
    }catch(error){announce(`AI 衣物擷取無法開啟：${error.message}`);}finally{editing=false;}
  };
  $('original').onclick=()=>{const layer=selected();if(!layer)return;delete layer.cutout;imageFor(layer.item.image);renderLayers();changed();announce('已恢復來源原圖。');};
  const move=delta=>{const next=state.selected+delta;if(!selected()||next<0||next>=state.layers.length)return;[state.layers[state.selected],state.layers[next]]=[state.layers[next],state.layers[state.selected]];state.selected=next;renderLayers();changed();};
  $('back').onclick=()=>move(-1);$('front').onclick=()=>move(1);
  canvas.onpointerdown=e=>{if(e.button!==0)return;const p=position(e),index=hit(p);if(index<0)return;state.selected=index;const t=selected().transform;drag={id:e.pointerId,x:p.x,y:p.y,startX:t.x,startY:t.y};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});renderLayers();draw();};
  canvas.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const p=position(e);selected().transform=normalizeTransform({...selected().transform,x:drag.startX+p.x-drag.x,y:drag.startY+p.y-drag.y});draw();syncControls();};
  const endDrag=()=>{if(!drag)return;drag=null;save();};canvas.onpointerup=endDrag;canvas.onpointercancel=endDrag;canvas.onlostpointercapture=endDrag;
  canvas.onkeydown=e=>{const layer=selected();if(!layer||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const amount=e.shiftKey?10:1,t=layer.transform;layer.transform=normalizeTransform({...t,x:t.x+(e.key==='ArrowRight'?amount:e.key==='ArrowLeft'?-amount:0),y:t.y+(e.key==='ArrowDown'?amount:e.key==='ArrowUp'?-amount:0)});changed();};
  $('json').onclick=()=>{save();download(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),'my-manual-outfit.json');announce('已下載 JSON 備份。');};
  $('import').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;
    try{if(file.size>32_500_000)throw Error('size');const next=normalizeState(JSON.parse(await file.text()));if(!next)throw Error('invalid');if(!confirm('匯入會取代目前的手動搭配，確定繼續？'))return;state=next;for(const layer of state.layers)imageFor(layerImage(layer));renderLayers();changed();announce('已匯入搭配。圖片正在載入。');}
    catch{announce('無法匯入：請選擇有效的搭配 JSON（最多 8 件，來源須為 WEAR 單品或自己的照片）。');}
  };
  $('png').onclick=async()=>{
    if(!modelReady){announce('模特兒圖片尚未載入，請稍後再試。');return;}
    if(state.layers.some(layer=>!pictures.get(layerImage(layer))?.ready)){announce('部分衣服尚未載入或來源不允許跨域使用。請先移除失敗的圖片，或改用自己的照片。');return;}
    $('png').disabled=true;
    try{draw(false);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('export');download(blob,'my-manual-outfit.png');announce('已下載手動搭配 PNG。');}
    catch{announce('圖片來源不允許匯出，請改用自己的照片。也可以下載 JSON 保留編輯內容。');}
    finally{draw();$('png').disabled=false;}
  };
  model=new Image();model.onload=()=>{modelReady=true;draw();};model.onerror=()=>announce('人台圖片無法載入，請重新整理再試。');model.src=new URL('./img/fitting/mannequin.svg',import.meta.url).href;
  try{const stored=localStorage.getItem(KEY);if(stored){const restored=normalizeState(JSON.parse(stored));if(restored){state=restored;announce('已還原這台裝置的手動搭配。');}else announce('舊搭配資料無法讀取。你可以重新搭配或匯入備份。');}}
  catch{announce('無法讀取瀏覽器儲存資料。仍可搭配並下載 JSON 備份。');}
  for(const layer of state.layers)imageFor(layerImage(layer));renderLayers();draw();
}
