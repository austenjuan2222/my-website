import { groupMatch } from './experiments-core.js?v=20261204b';
import { $,el,field,message,copy,mapsLink } from './experiments-ui.js?v=20261204b';
const samples=()=>[
  {name:'巷口便當（示範）',type:'便當、台式',cost:100,walk:4,demo:true},
  {name:'日式拉麵（示範）',type:'拉麵、日式',cost:220,walk:10,demo:true},
  {name:'蔬食小館（示範）',type:'蔬食、台式',cost:140,walk:7,demo:true},
  {name:'韓式烤肉（示範）',type:'烤肉、韓式',cost:350,walk:12,demo:true}
];
const AVATAR=['#e0492f','#2c7a55','#d48a12','#3b6fb6','#8a4fb8','#c2407a','#2b8a8a','#6b5a45'];
let members=[{name:'我',budget:180,walk:10,avoid:''},{name:'朋友',budget:150,walk:8,avoid:'拉麵'}],places=samples(),matches=[],selected=-1;
function validSnapshot(data){
  return data&&data.v===1&&Array.isArray(data.members)&&data.members.length>=1&&data.members.length<=8&&Array.isArray(data.places)&&data.places.length<=12
    &&data.members.every(m=>m&&typeof m.name==='string'&&m.name.trim().length>0&&m.name.length<=60&&typeof m.avoid==='string'&&m.avoid.length<=60&&Number.isInteger(m.budget)&&m.budget>=0&&m.budget<=10000&&Number.isInteger(m.walk)&&m.walk>=0&&m.walk<=120)
    &&data.places.every(p=>p&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=60&&typeof p.type==='string'&&p.type.length<=60&&Number.isInteger(p.cost)&&p.cost>=0&&p.cost<=10000&&Number.isInteger(p.walk)&&p.walk>=0&&p.walk<=120);
}
if(location.hash.startsWith('#plan=')){
  try{
    const payload=location.hash.slice(6);if(payload.length>16000)throw Error('large');
    const data=JSON.parse(decodeURIComponent(payload));if(!validSnapshot(data))throw Error('invalid');
    members=data.members.map(({name,budget,walk,avoid})=>({name,budget,walk,avoid}));
    places=data.places.map(({name,type,cost,walk,demo})=>({name,type,cost,walk,demo:demo===true}));
    message('已載入分享快照。修改只影響此頁，請重新複製連結分享新方案。');
  }catch{message('分享連結格式不正確，已改用示範。',true);}
}
function renderMembers(){
  $('members').replaceChildren(...members.map((member,index)=>{
    const row=el('div',undefined,'member-row');const avatar=el('span',(member.name.trim()[0]||'?').toUpperCase(),'ct-avatar');avatar.setAttribute('aria-hidden','true');avatar.style.setProperty('--av',AVATAR[index%AVATAR.length]);row.append(avatar);
    const name=field('暱稱',member.name,{type:'text'}),budget=field('預算／元',member.budget),walk=field('步行／分',member.walk,{max:120}),avoid=field('不吃的料理（逗號分隔）',member.avoid,{type:'text'});avoid.input.required=false;avoid.wrapper.classList.add('avoid');
    for(const [key,control] of Object.entries({name,budget,walk,avoid})){
      control.input.setAttribute('aria-label',`第 ${index+1} 位 ${key==='name'?'暱稱':key==='budget'?'預算':key==='walk'?'步行上限':'不吃的料理'}`);
      control.input.addEventListener('input',()=>{member[key]=control.input.type==='number'?Number(control.input.value):control.input.value;if(key==='name')avatar.textContent=(control.input.value.trim()[0]||'?').toUpperCase();selected=-1;renderResults();});row.append(control.wrapper);
    }
    const remove=el('button','×','ct-rm');remove.type='button';remove.title='移除';remove.disabled=members.length===1;remove.setAttribute('aria-label',`移除第 ${index+1} 位`);remove.addEventListener('click',()=>{members.splice(index,1);selected=-1;renderMembers();renderResults();$('add-member').focus();});row.append(remove);return row;
  }));
  $('add-member').disabled=members.length>=8;
}
function updateChosen(){
  const place=places[selected];
  if(place&&$('members-form').checkValidity()){
    $('chosen').textContent=`本次選定：${place.name}。${members.length} 人 × 每人估 ${place.cost} 元，總額估 ${place.cost*members.length} 元。`;
    $('split').href='#bill';
  }else{$('chosen').textContent='選定店家後，可將人數與估算帶到下方分帳，再依實際帳單修改。';$('split').href='#bill';}
}
function renderResults(){
  const valid=$('members-form').checkValidity();
  matches=valid?places.map(place=>groupMatch(place,members)):places.map(place=>({...place,feasible:false,reasons:['請先填完所有成員條件']}));
  const count=matches.filter(p=>p.feasible).length;$('match-count').textContent=count;$('pick').disabled=!count;
  $('table-orbit').replaceChildren(...matches.map((place,index)=>{
    const chip=el('div',place.name.replace('（示範）',''),`chip ${place.feasible?'':'out'} ${index===selected?'win':''}`);
    const angle=index/Math.max(1,places.length)*Math.PI*2;chip.style.setProperty('--x',`${50+Math.cos(angle)*35}%`);chip.style.setProperty('--y',`${50+Math.sin(angle)*35}%`);return chip;
  }));
  $('results').replaceChildren(...matches.map((place,index)=>{
    const card=el('article',undefined,`result ${place.feasible?'good':'out'} ${index===selected?'selected':''}`);
    card.append(el('span',place.feasible?'大家都可以':'還沒達成共識','badge'),el('h3',place.name),el('p',`${place.type} · 每人約 ${place.cost} 元 · 步行 ${place.walk} 分鐘`),el('p',place.feasible?'符合每個人的預算、步行上限與料理偏好。':place.reasons.join('；')));
    const buttons=el('div',undefined,'buttons');const choose=el('button',index===selected?'已選定':'選這家');choose.type='button';choose.disabled=!place.feasible;choose.setAttribute('aria-label',`${index===selected?'已選定':'選這家'}：${place.name}`);choose.addEventListener('click',()=>{selected=index;renderResults();message(`已選定 ${place.name}。`);$('chosen').scrollIntoView({block:'nearest',behavior:'auto'});});
    const remove=el('button','×','ct-rm');remove.type='button';remove.title='移除';remove.setAttribute('aria-label',`移除${place.name}`);remove.addEventListener('click',()=>{places.splice(index,1);selected=-1;renderResults();$('pick').focus();});buttons.append(choose,remove);if(!place.demo)buttons.append(mapsLink(place));card.append(buttons);return card;
  }));
  if(!count)$('results').prepend(el('p',places.length?'沒有共同選項。檢查排除原因，再討論預算、腳程或新增店家。':'先加入你們的口袋名單。','empty'));
  updateChosen();
}
$('members-form').addEventListener('submit',event=>{event.preventDefault();renderResults();message('已比對所有人的條件。');});
$('add-member').addEventListener('click',()=>{if(members.length>=8)return;members.push({name:`朋友 ${members.length+1}`,budget:150,walk:10,avoid:''});selected=-1;renderMembers();renderResults();$('members').lastElementChild.querySelector('input').focus();});
$('candidate-form').addEventListener('submit',event=>{
  event.preventDefault();if(places.length>=12){message('最多 12 家店，請先移除一些。',true);return;}
  const name=$('candidate-name').value.trim(),type=$('candidate-type').value.trim();if(!name||!type)return;
  places.push({name,type,cost:Number($('candidate-cost').value),walk:Number($('candidate-walk').value)});selected=-1;renderResults();$('candidate-name').value='';message('已加入新的口袋名單。');
});
let spinning=false;
$('pick').addEventListener('click',()=>{
  const options=matches.map((p,i)=>p.feasible?i:-1).filter(i=>i>=0);if(!options.length||spinning)return;
  const final=options[Math.floor(Math.random()*options.length)];
  const done=()=>{spinning=false;$('pick').disabled=false;selected=final;renderResults();message(`這次選 ${places[selected].name}，符合大家條件。`);};
  if(options.length<2||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return;}
  spinning=true;$('pick').disabled=true;const chips=[...$('table-orbit').children];let step=0;const total=options.length*3+options.indexOf(final);
  const tick=()=>{chips.forEach(c=>c.classList.remove('win','spin'));chips[options[step%options.length]]?.classList.add('spin');
    if(step>=total){done();return;}step++;setTimeout(tick,70+step*step*1.6);};
  tick();
});
$('share-plan').addEventListener('click',async()=>{
  if(!$('members-form').reportValidity())return;
  const data={v:1,members:members.map(m=>({...m,name:m.name.trim()})),places};
  const url=new URL(location.href);url.hash='plan='+encodeURIComponent(JSON.stringify(data));if(url.hash.length>16000){message('方案太長，請縮短名稱或減少店家。',true);return;}
  await copy(url.href,$('share-output'));
});
$('reset-table').addEventListener('click',()=>{members=[{name:'我',budget:180,walk:10,avoid:''},{name:'朋友',budget:150,walk:8,avoid:'拉麵'}];places=samples();selected=-1;history.replaceState(null,'',location.pathname);$('share-output').hidden=true;renderMembers();renderResults();message('已恢復示範條件，這些不是實際店家。');});
renderMembers();renderResults();

$('split').addEventListener('click',event=>{const place=places[selected];if(!place||!$('members-form').reportValidity()){event.preventDefault();message('先從共同選項選定一家店，再帶入分帳。',true);return;}window.dispatchEvent(new CustomEvent('dining-bill',{detail:{names:members.map(m=>m.name.trim()),total:place.cost*members.length}}));});
window.addEventListener('dining-candidate',event=>{const p=event.detail;$('candidate-name').value=p.name.slice(0,60);$('candidate-type').value=(p.cuisine?.join('、')||'餐飲').slice(0,60);$('candidate-walk').value=Math.min(120,Math.max(0,Math.round(p.walk)));$('candidate-cost').value='';message('店名與步行時間已帶入，請填每人預估花費再新增店家。');});
