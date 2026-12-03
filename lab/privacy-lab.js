import { simulate } from './experiments-core.js?v=20261204b';
import { $, el, copy, message } from './experiments-ui.js?v=20261204b';
const ns='http://www.w3.org/2000/svg';
const svg=(tag,attrs={})=>{const node=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));return node;};
const defaults={nodes:16,noise:8,dropout:20,seed:42};
const ranges={nodes:[4,32,4],noise:[0,20,1],dropout:[0,100,5],seed:[1,99999,1]};
const params=new URLSearchParams(location.search);
for(const [key,[min,max,step]] of Object.entries(ranges)){
  const value=Number(params.get(key));
  if(params.has(key)&&Number.isInteger(value)&&value>=min&&value<=max&&(value-min)%step===0)$(key).value=value;
}
let result,baseline,settings, timer=null;
function stop(){clearInterval(timer);timer=null;$('play').textContent='播放資料交換';$('play').setAttribute('aria-pressed','false');}
function path(values,min,max){return values.map((value,i)=>`${i?'L':'M'}${55+i/23*820},${280-(value-min)/(max-min)*245}`).join(' ');}
function renderRound(){
  const round=Number($('round').value)-1;
  document.querySelector('output[for="round"]').textContent=`${round+1} / 24`;
  $('active-count').textContent=`${result.active[round]} / ${settings.nodes}`;
  $('round-label').textContent=`節點參與第 ${round+1} 輪`;
  const view=$('nodes-view');view.replaceChildren();
  const connections=svg('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none'});
  const active=new Set(result.clients[round]);
  for(let i=0;i<settings.nodes;i++){
    const angle=i/settings.nodes*Math.PI*2-Math.PI/2,x=50+Math.cos(angle)*43,y=50+Math.sin(angle)*40;
    connections.append(svg('line',{x1:x,y1:y,x2:50,y2:50,class:`node-line ${active.has(i)?'':'off'}`}));
    const node=el('span',String(i+1),`node ${active.has(i)?'':'off'}`);node.style.left=x+'%';node.style.top=y+'%';view.append(node);
  }
  view.prepend(connections);view.append(el('span','平均更新','server'));
  const cursor=$('chart').querySelector('[data-cursor]');cursor.setAttribute('x1',55+round/23*820);cursor.setAttribute('x2',55+round/23*820);
  const caption=$('chart').querySelector('desc');caption.textContent=`第 ${round+1} 輪：真值 ${result.truth[round].toFixed(2)}，加雜訊 ${result.prediction[round].toFixed(2)}，對照 ${baseline.prediction[round].toFixed(2)} km/h。`;
}
function render(){
  if(!$('simulation-form').checkValidity())return;
  stop();settings=Object.fromEntries(Object.keys(defaults).map(key=>[key,Number($(key).value)]));
  for(const key of ['nodes','noise','dropout'])document.querySelector(`output[for="${key}"]`).textContent=$(key).value+($(key).dataset.unit||'');
  result=simulate(settings);baseline=simulate({...settings,noise:0});
  $('mae').textContent=result.mae.toFixed(2);$('baseline-mae').textContent=baseline.mae.toFixed(2);$('participation').textContent=result.participation.toFixed(1)+'%';
  const values=[...result.truth,...result.prediction,...baseline.prediction],min=Math.floor((Math.min(...values)-5)/10)*10,max=Math.ceil((Math.max(...values)+5)/10)*10;
  const chart=$('chart');chart.replaceChildren(svg('desc'));
  for(let i=0;i<=4;i++){
    const y=35+i*245/4,line=svg('line',{x1:55,y1:y,x2:875,y2:y,stroke:'#383543'}),label=svg('text',{x:45,y:y+5,fill:'#b0adbf','font-size':13,'text-anchor':'end'});label.textContent=(max-i*(max-min)/4).toFixed(0);chart.append(line,label);
  }
  const unit=svg('text',{x:55,y:18,fill:'#b0adbf','font-size':12});unit.textContent='km/h';chart.append(unit);
  for(const [data,color,dash] of [[result.truth,'#f4a2cf',''],[baseline.prediction,'#a8f0d1','5 6'],[result.prediction,'#bcb6ff','']])chart.append(svg('path',{d:path(data,min,max),fill:'none',stroke:color,'stroke-width':2.5,'stroke-dasharray':dash}));
  chart.append(svg('line',{'data-cursor':'',x1:875,x2:875,y1:30,y2:285,stroke:'#efedf7','stroke-dasharray':'2 4'}));
  for(const round of [1,6,12,18,24]){const label=svg('text',{x:55+(round-1)/23*820,y:310,fill:'#b0adbf','font-size':13,'text-anchor':'middle'});label.textContent=`第 ${round} 輪`;chart.append(label);}
  $('data-rows').replaceChildren(...result.truth.map((truth,index)=>{const tr=el('tr');for(const value of [index+1,truth.toFixed(2),result.prediction[index].toFixed(2),baseline.prediction[index].toFixed(2),result.active[index]])tr.append(el('td',String(value)));return tr;}));
  renderRound();message(settings.dropout===100?'全部節點離線：估計保留在初始值 60 km/h。':'已完成 24 輪模擬；可播放節點交換或下載數值。');
}
$('simulation-form').addEventListener('input',render);
$('simulation-form').addEventListener('submit',event=>{event.preventDefault();render();});
$('round').addEventListener('input',()=>{stop();renderRound();});
$('play').setAttribute('aria-pressed','false');
$('play').addEventListener('click',()=>{
  if(timer){stop();return;}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){message('已啟用減少動態，請用輪次滑桿逐輪觀察。');return;}
  $('round').value=1;renderRound();$('play').textContent='暫停播放';$('play').setAttribute('aria-pressed','true');
  timer=setInterval(()=>{if(Number($('round').value)>=24){stop();return;}$('round').value=Number($('round').value)+1;renderRound();},600);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
$('reset').addEventListener('click',()=>{for(const [key,value] of Object.entries(defaults))$(key).value=value;$('round').value=24;render();});
$('export').addEventListener('click',()=>{
  const lines=[`# Teaching simulation; nodes=${settings.nodes}; noise_sd=${settings.noise}; dropout_percent=${settings.dropout}; seed=${settings.seed}`,'round,synthetic_truth_kmh,noisy_estimate_kmh,baseline_estimate_kmh,active_nodes',...result.truth.map((truth,i)=>[i+1,truth.toFixed(4),result.prediction[i].toFixed(4),baseline.prediction[i].toFixed(4),result.active[i]].join(','))];
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='aiot-teaching-simulation.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('已產生實驗 CSV（合成資料）。');
});
$('share').addEventListener('click',()=>{const url=new URL(location.href);url.search='';for(const [key,value]of Object.entries(settings))url.searchParams.set(key,value);copy(url.href,$('share-output'));});
render();
