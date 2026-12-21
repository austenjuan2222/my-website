import {extractGarment} from './garment-ai.js?v=20261206b';
import {safeImage} from './upgrade-core.js?v=20261221mc';
const labels={tops:'上衣',outerwear:'外套',bottoms:'褲子／裙子',shoes:'鞋子',accessories:'配件'};

export async function openAiGarment({image,images=[],category,onApply}){
  const focus=document.activeElement,dialog=document.createElement('dialog');dialog.className='ai-fit-dialog';
  dialog.innerHTML='<div class="ai-fit-header"><div><p class="eyebrow">只留下你要的衣服</p><h2>先選照片，再取衣服</h2></div><button type="button" data-close aria-label="關閉">×</button></div><p class="ai-fit-note">挑商品完整正面，避開標籤／材質特寫。照片在瀏覽器處理，不會上傳。</p><div class="ai-source-photos" aria-label="同商品原站照片"></div><label>照片類型<select data-type><option value="">請選擇</option><option value="product">單品照：移除背景</option><option value="person">真人照：只取衣物</option></select></label><label>要留下的衣物<select data-category></select></label><div class="ai-fit-compare"><figure><img alt="選中的原站照片"><figcaption>原圖</figcaption></figure><figure class="ai-fit-result"><img alt="AI 擷取的衣物" hidden><figcaption>只取衣物</figcaption></figure></div><p role="status" aria-live="polite">選好照片和類型後，按「開始擷取」。</p><div class="ai-fit-actions"><button type="button" data-run disabled>開始擷取</button><button type="button" data-stop hidden>停止處理</button><button type="button" data-apply disabled>放到全身人台</button><button type="button" data-close>取消</button></div><p class="ai-fit-note"><a href="docs/AI-MODELS.md" target="_blank" rel="noopener">模型授權與原始碼</a></p>';
  const $=s=>dialog.querySelector(s),select=$('[data-category]'),photoType=$('[data-type]'),status=$('[role=status]'),run=$('[data-run]'),stop=$('[data-stop]'),apply=$('[data-apply]'),imgs=dialog.querySelectorAll('.ai-fit-compare img');
  let currentImage=image,controller,result=null,closed=false;
  for(const [value,text]of Object.entries(labels)){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);}select.value=Object.hasOwn(labels,category)?category:'tops';imgs[0].src=image.src;
  const photoButtons=[];
  const clearResult=()=>{result=null;apply.disabled=true;imgs[1].hidden=true;};
  const busy=value=>{run.disabled=value||!photoType.value;select.disabled=value;photoType.disabled=value;stop.hidden=!value;for(const b of photoButtons)b.disabled=value;};
  const close=()=>{if(closed)return;closed=true;controller?.abort();dialog.close();dialog.remove();focus?.focus({preventScroll:true});};
  for(const b of dialog.querySelectorAll('[data-close]'))b.onclick=close;dialog.oncancel=e=>{e.preventDefault();close();};stop.onclick=()=>controller?.abort();
  const urls=[...new Set([image.src,...images.filter(url=>typeof url==='string'&&safeImage(url))])].slice(0,25);
  if(urls.length>1){
    const note=document.createElement('p');note.className='ai-fit-note';note.textContent='同商品原站相簿：可換角度或顏色。請選完整衣物，細節標籤也可能出現在相簿內。';$('.ai-source-photos').before(note);
    urls.forEach((url,index)=>{
      const button=document.createElement('button'),thumb=document.createElement('img');button.type='button';button.setAttribute('aria-label',`選擇第 ${index+1} 張原站照片`);button.setAttribute('aria-pressed',String(index===0));button.dataset.source=url;thumb.src=url.replace(/_500\.(jpg|png)$/i,'_215.$1');thumb.loading='lazy';thumb.alt=`原站照片 ${index+1}`;button.append(thumb);photoButtons.push(button);$('.ai-source-photos').append(button);
      thumb.onerror=()=>{button.hidden=true;};
      thumb.onload=async()=>{if(!thumb.src.startsWith('https://c.imgz.jp/'))return;try{const bytes=await(await fetch(thumb.src,{referrerPolicy:'no-referrer'})).arrayBuffer(),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');if(hash==='f7a901214c8655e28f3fb813aa225943bffbee57092b7884e5d6305e904d8c81')button.hidden=true;}catch{}};
      button.onclick=async()=>{
        clearResult();busy(true);stop.hidden=true;status.textContent='正在載入這張原站照片…';
        try{const next=await new Promise((resolve,reject)=>{const img=new Image();img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';const timer=setTimeout(()=>{img.src='';reject(Error('圖片讀取逾時'));},15000);img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);reject(Error('原站圖片無法讀取'));};img.src=url;});if(closed)return;currentImage=next;imgs[0].src=url;photoType.value='';for(const b of photoButtons)b.setAttribute('aria-pressed',String(b===button));status.textContent='照片已切換。請選擇這是單品照或真人照，再開始擷取。';}
        catch(error){if(!closed)status.textContent=`${error.message}，保留原本照片。`;}
        finally{if(!closed)busy(false);}
      };
    });
  }
  async function start(){
    if(!photoType.value){status.textContent='請先選擇照片類型。';return;}
    controller?.abort();controller=new AbortController();const active=controller;clearResult();busy(true);status.textContent='正在準備 AI 模型，首次下載可能需要一會兒…';
    try{const value=await extractGarment(currentImage,select.value,{photoType:photoType.value,signal:active.signal,onProgress:text=>{if(!closed&&controller===active)status.textContent=text;}});if(closed||controller!==active)return;result={...value,category:select.value,sourceImage:currentImage.src};imgs[1].src=result.dataURL;imgs[1].hidden=false;apply.disabled=false;status.textContent='先檢查右側結果，再放到人台。被人物遮住的衣料不會補出；不完整時可換照片或類型重試。';}
    catch(error){if(!closed&&controller===active)status.textContent=error?.name==='AbortError'?'已停止，可修改照片或類型後再試。':`擷取失敗：${error.message}。請換照片、類型或衣物類別後重試。`;}
    finally{if(!closed&&controller===active){busy(false);run.textContent='重新擷取';}}
  }
  run.onclick=start;
  photoType.onchange=()=>{clearResult();run.disabled=!photoType.value;const product=photoType.value==='product';$('h2').textContent=product?'單品 AI 去背':'AI 衣物擷取';$('.ai-fit-note').textContent=product?'單品照會保留商品並移除背景。首次下載約 44 MB 模型及執行檔，照片不會上傳。':'真人照只保留所選衣物，無法補出遮擋處。首次下載約 29 MB 模型及執行檔，非商用研究評估功能。';status.textContent='按「開始擷取」處理；先看預覽再決定是否使用。';};
  select.onchange=()=>{clearResult();status.textContent='衣物類別已更改，請重新擷取。';};
  apply.onclick=()=>{if(!result)return;try{onApply(result);close();}catch(error){status.textContent=`套用失敗：${error.message}`;}};
  document.body.append(dialog);dialog.showModal();
}
