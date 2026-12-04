import { escapePlan } from './experiments-core.js?v=20261204b';
import { $, el, field, message, mapsLink } from './experiments-ui.js?v=20261204b';
const demo = () => [
  {name:'校門口便當（示範）',walk:5,cost:95,demo:true},
  {name:'巷內咖啡（示範）',walk:8,cost:140,demo:true},
  {name:'河邊散步（示範）',walk:12,cost:0,demo:true},
  {name:'遠方拉麵（示範）',walk:18,cost:220,demo:true}
];
let places=demo(), plans=[], calculatedAt=Date.now(), requestNumber=0;
function render() {
  const form=$('plan-form'); if(!form.checkValidity())return;
  const options={minutes:Number($('minutes').value),maxWalk:Number($('max-walk').value),stay:Number($('stay').value),buffer:Number($('buffer').value)+($('rain-buffer').checked?5:0),budget:$('budget').value===''?null:Number($('budget').value),now:calculatedAt};
  plans=places.map(place=>escapePlan(place,options));
  $('feasible-count').textContent=plans.filter(p=>p.feasible).length;
  const radar=$('radar'); radar.querySelectorAll('.dot').forEach(node=>node.remove());
  plans.forEach((place,index)=>{
    const dot=el('i',undefined,`dot ${place.feasible?'':'out'}`), angle=index/Math.max(1,plans.length)*Math.PI*2;
    const radius=Math.min(43,place.walk/25*43+8);
    dot.style.left=`${50+Math.cos(angle)*radius}%`;dot.style.top=`${50+Math.sin(angle)*radius}%`;
    dot.append(el('span',String(index+1).padStart(2,'0')));radar.append(dot);
  });
  $('results').replaceChildren(...plans.map((place,index)=>{
    const card=el('article',undefined,`result ${place.feasible?'good':'out'}`);
    card.append(el('span',`${String(index+1).padStart(2,'0')} / ${place.feasible?'時間與預算內':place.reasons.join(' · ')}`,'badge'),el('h3',place.name));
    const big=el('p',`${place.total} `,'big');big.append(el('small','分鐘 / 預估總行程'));card.append(big);
    const time=el('div',undefined,'timeline');
    const segments=[place.walk,options.stay,place.walk,options.buffer];
    segments.forEach(value=>{const part=el('i');part.style.width=`${value/place.total*100}%`;time.append(part);});
    card.append(time,el('div',`去程 ${place.walk} · 停留 ${options.stay} · 回程 ${place.walk} · 緩衝 ${options.buffer}`,'timeline-key'));
    if(place.feasible)card.append(el('p',`最晚離店 ${new Date(place.leaveAt).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'})} · 尚餘 ${place.slack} 分鐘彈性`));
    else card.append(el('p',place.reasons.join('；')));
    if(place.cost===null){
      const cost=field('補上預估花費後才能核對預算（元）','');cost.input.required=false;
      cost.input.addEventListener('change',()=>{if(!cost.input.checkValidity())return;places[index].cost=cost.input.value===''?null:Number(cost.input.value);render();});card.append(cost.wrapper);
    }else card.append(el('p',`預估花費 ${place.cost} 元${place.demo?' · 示範資料':''}`));
    const buttons=el('div',undefined,'buttons');if(!place.demo)buttons.append(mapsLink(place));
    const remove=el('button','移除');remove.type='button';remove.setAttribute('aria-label',`移除${place.name}`);remove.addEventListener('click',()=>{places.splice(index,1);render();$('demo').focus();});buttons.append(remove);card.append(buttons);return card;
  }));
  if(!places.length)$('results').append(el('p','尚無地點，新增自己的選項或載入示範。','empty'));
}
function recalculate(){calculatedAt=Date.now();render();}
// 其他頁面（例如 campus.html）可用 ?minutes=N 在初始化帶入剩餘時間：15..720 的整數分鐘
function readMinutesParam(search){
  const raw=new URLSearchParams(search).get('minutes');
  if(raw===null)return null;
  const text=raw.trim();
  if(!/^\d+$/.test(text))return null;
  const n=Number(text);
  return Number.isInteger(n)&&n>=15&&n<=720?n:null;
}
function syncMinutesOutput(){
  const input=$('minutes');
  const output=document.querySelector(`output[for="${input.id}"]`);
  if(output)output.textContent=input.value+(input.dataset.unit||'');
}
const initialMinutes=readMinutesParam(location.search);
if(initialMinutes!==null)$('minutes').value=String(initialMinutes);
syncMinutesOutput();
$('plan-form').addEventListener('submit',event=>{event.preventDefault();recalculate();message('已依目前時間重新計算。');});
$('plan-form').addEventListener('input',recalculate);
$('demo').addEventListener('click',()=>{requestNumber++;places=demo();$('locate').disabled=false;recalculate();message('已載入示範，這些不是實際搜尋結果。');});
$('place-form').addEventListener('submit',event=>{
  event.preventDefault();if(places.length>=12){message('最多保留 12 個地點，請先移除一些。',true);return;}
  const name=$('place-name').value.trim();if(!name)return;
  places.push({name,walk:Number($('place-walk').value),cost:Number($('place-cost').value)});
  $('place-name').value='';recalculate();message('已加入你的地點。');
});
async function fetchJson(url,options={}){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),15000);
  try{const response=await fetch(url,{...options,signal:ctrl.signal});if(!response.ok)throw new Error('HTTP '+response.status);return await response.json();}finally{clearTimeout(timer);}
}
function distance(a,b){const rad=Math.PI/180,dLat=(b.lat-a.lat)*rad,dLon=(b.lon-a.lon)*rad;const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2;return 6371000*2*Math.asin(Math.min(1,Math.sqrt(h)));}
$('locate').addEventListener('click',()=>{
  if(!navigator.geolocation){message('此瀏覽器不支援定位，請新增自己的地點。',true);return;}
  const request=++requestNumber;$('locate').disabled=true;message('正在取得位置…');
  navigator.geolocation.getCurrentPosition(async position=>{
    if(request!==requestNumber)return;
    const lat=position.coords.latitude,lon=position.coords.longitude;
    message('搜尋附近餐飲，含備援最長約 30 秒…');
    const query=`[out:json][timeout:12];nwr(around:1200,${lat},${lon})["amenity"~"^(restaurant|fast_food|cafe)$"]["name"];out center 80;`;
    const nearby=fetchJson('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(query)})
      .catch(async()=>{
        const tags=['restaurant','fast_food','cafe'].map(tag=>'&osm_tag=amenity:'+tag).join('');
        const data=await fetchJson(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&radius=1.2&limit=30${tags}`);
        return {elements:(data.features||[]).filter(feature=>Array.isArray(feature.geometry?.coordinates)&&feature.geometry.coordinates.length>=2).map(feature=>({type:'node',lat:feature.geometry.coordinates[1],lon:feature.geometry.coordinates[0],tags:{name:feature.properties?.name}}))};
      });
    const weather=fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=precipitation_probability&forecast_hours=2&timezone=GMT`);
    const [result,forecast]=await Promise.allSettled([nearby,weather]);
    if(request!==requestNumber)return;
    if(result.status==='fulfilled'){
      const seen=new Set();places=(result.value.elements||[]).map(item=>{
        const p=item.type==='node'?item:item.center,name=item.tags?.['name:zh']||item.tags?.name;
        if(!p||!name||!Number.isFinite(p.lat)||!Number.isFinite(p.lon))return null;
        const key=name+'|'+p.lat.toFixed(4)+'|'+p.lon.toFixed(4);if(seen.has(key))return null;seen.add(key);
        return {name,lat:p.lat,lon:p.lon,walk:Math.max(1,Math.ceil(distance({lat,lon},p)*1.3/75)),cost:null};
      }).filter(Boolean).sort((a,b)=>a.walk-b.walk).slice(0,8);
      recalculate();message(places.length?'已找到附近店家；價格未知，請先補上預估花費。':'附近查不到具名餐飲，請新增自己的地點。');
    }else message('店家服務暫時無法連線，已保留原清單；可手動新增地點。',true);
    if(forecast.status==='fulfilled'){
      const probabilities=forecast.value.hourly?.precipitation_probability?.filter(n=>typeof n==='number'&&Number.isFinite(n))||[];
      $('weather').textContent=probabilities.length?`本次定位附近，未來約一小時最高降雨機率 ${Math.max(...probabilities)}%（Open-Meteo）。可勾選雨天緩衝。`:'暫無降雨預報，仍可手動勾選雨天緩衝。';
    }else $('weather').textContent='天氣服務暫時無法連線；是否多留緩衝由你決定。';
    $('locate').disabled=false;
  },()=>{if(request!==requestNumber)return;message('無法定位或未授權，請用示範或手動新增地點。',true);$('locate').disabled=false;},{timeout:12000,maximumAge:60000});
});
render();
