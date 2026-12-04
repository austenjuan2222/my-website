import {validClass,scheduleWindow,overlapping,calendarText,escapeHtml} from './upgrade-core.js?v=20261204c';
const $=id=>document.getElementById(id),days=['星期日','星期一','星期二','星期三','星期四','星期五','星期六'];
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let classes=[],editing=-1;
function message(text){$('status').textContent=text;}
try{const saved=JSON.parse(localStorage.getItem('mj-classes')||'[]');if(Array.isArray(saved))classes=saved.filter(validClass).slice(0,40);}catch{message('課表資料無法讀取，已開啟空白課表。');}
function save(){try{localStorage.setItem('mj-classes',JSON.stringify(classes));return true;}catch{message('瀏覽器無法儲存。請下載備份，避免關閉後遺失。');return false;}}
function download(content,type,name){const url=URL.createObjectURL(new Blob([content],{type}));const a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function clock(){
  const now=new Date(),window=scheduleWindow(classes,now);$('clock').textContent=now.toLocaleString('zh-TW',{weekday:'long',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
  $('active-class').textContent=window.active.length?`現在上課中：${window.active.map(c=>`${c.name}（至 ${c.end}）`).join('、')}`:'';
  $('go-escape').hidden=true;
  if(!classes.length){$('next-name').textContent='先建立你的課表';$('next-detail').textContent='加入第一堂課，開始安排空堂。';$('remaining').textContent='—';return;}
  if(!window.next){$('next-name').textContent='目前沒有下一堂課';$('remaining').textContent='—';return;}
  const sameDay=new Date(window.next.startAt).toDateString()===now.toDateString();
  $('next-name').textContent=window.next.name;$('next-detail').textContent=`${days[window.next.day]} ${window.next.start}–${window.next.end}${window.next.room?' · '+window.next.room:''}`;
  const m=window.minutes;$('remaining').textContent=m>=1440?`${Math.floor(m/1440)} 天 ${Math.floor(m%1440/60)} 時`:m>=60?`${Math.floor(m/60)} 時 ${m%60} 分`:`${m} 分`;
  $('remaining-label').textContent='距離下一堂課';
  if(!window.active.length&&sameDay&&m>=15){$('go-escape').hidden=false;$('go-escape').href=`escape.html?minutes=${Math.min(720,m)}&from=campus`;}
}
function reset(){editing=-1;$('class-form').reset();$('class-submit').textContent='加入課表';$('cancel-edit').hidden=true;}
function render(){
  $('week').replaceChildren(...[1,2,3,4,5,6,0].map(day=>{
    const section=node('section',undefined,'day'+(day===new Date().getDay()?' today':''));section.append(node('h3',days[day]));
    const today=classes.map((c,index)=>({...c,index})).filter(c=>c.day===day).sort((a,b)=>a.start.localeCompare(b.start));
    if(!today.length)section.append(node('p','留給自己','no-class'));
    for(const c of today){const card=node('article',undefined,'class-card');card.append(node('b',c.name),node('p',`${c.start}–${c.end}`),node('p',c.room||'未填教室'));const edit=node('button','修改');edit.type='button';edit.setAttribute('aria-label',`修改${c.name}`);edit.onclick=()=>{editing=c.index;$('class-name').value=c.name;$('class-day').value=c.day;$('class-start').value=c.start;$('class-end').value=c.end;$('class-room').value=c.room;$('class-submit').textContent='儲存修改';$('cancel-edit').hidden=false;$('class-name').focus();};const remove=node('button','移除');remove.type='button';remove.setAttribute('aria-label',`移除${c.name}`);remove.onclick=()=>{classes.splice(c.index,1);reset();save();render();$('class-name').focus();};card.append(edit,remove);section.append(card);}return section;
  }));clock();
}
$('class-form').addEventListener('submit',e=>{
  e.preventDefault();const c={name:$('class-name').value.trim(),day:Number($('class-day').value),start:$('class-start').value,end:$('class-end').value,room:$('class-room').value.trim()};
  if(!validClass(c)){message('請填課名，並確認結束時間晚於開始時間。');return;}
  if(overlapping(c,classes.filter((_,i)=>i!==editing))){message('這個時段和現有課程重疊，請先確認時間再加入。');return;}
  if(editing<0&&classes.length>=40){message('最多 40 堂課，請先移除一些。');return;}
  if(editing>=0)classes[editing]=c;else classes.push(c);reset();const saved=save();render();if(saved)message('已儲存課表。下堂課與空堂會自動更新。');
});
$('cancel-edit').onclick=reset;
$('load-demo').onclick=()=>{
  if(classes.length){message('為保留你的資料，已有課表時不覆蓋示範。可以先下載備份。');return;}
  classes=[{name:'資料結構（示範）',day:1,start:'09:00',end:'11:00',room:'尚志 301（示範）'},{name:'網頁程式設計（示範）',day:1,start:'14:00',end:'16:00',room:'電腦教室（示範）'},{name:'專題研究（示範）',day:3,start:'13:00',end:'15:00',room:'實驗室（示範）'},{name:'英文（示範）',day:5,start:'15:00',end:'17:00',room:'教學大樓（示範）'}];const saved=save();render();if(saved)message('已加入示範課表，請依自己的課程修改。');
};
$('export-calendar').onclick=()=>{if(!classes.length){message('先加入至少一堂課，再匯出。');return;}download(calendarText(classes),'text/calendar;charset=utf-8','my-classes.ics');message('已下載行事曆，使用裝置本地時間，每週重複 18 次。');};
$('backup').onclick=()=>download(JSON.stringify({version:1,classes},null,2),'application/json','my-classes.json');
$('restore').addEventListener('change',async()=>{
  const file=$('restore').files[0];if(!file)return;
  try{if(file.size>100000)throw Error();const data=JSON.parse(await file.text());if(data.version!==1||!Array.isArray(data.classes)||data.classes.length>40||!data.classes.every(validClass)||data.classes.some((c,i)=>overlapping(c,data.classes.slice(0,i))))throw Error();
    if(!confirm(`用備份中的 ${data.classes.length} 堂課取代目前課表？`))return;classes=data.classes;reset();const saved=save();render();if(saved)message('已還原備份。');
  }catch{message('備份格式不正確、課程時間重疊或檔案過大，原課表已保留。');}finally{$('restore').value='';}
});
$('export-schedule').onclick=()=>{
  if(!classes.length){message('先加入至少一堂課，再下載。');return;}
  const content=[1,2,3,4,5,6,0].map(day=>`<section><h2>${days[day]}</h2>${classes.filter(c=>c.day===day).sort((a,b)=>a.start.localeCompare(b.start)).map(c=>`<p><b>${escapeHtml(c.name)}</b><br>${c.start}–${c.end}<br>${escapeHtml(c.room)}</p>`).join('')||'<p>沒有排課</p>'}</section>`).join('');
  download(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我的一週課表</title><style>body{font:16px/1.8 system-ui;color:#20374a;background:#edf3f8;padding:30px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:16px}section{background:#fff;border-radius:12px;padding:16px}h2{font-size:18px}p{border-top:1px solid #ddd;padding-top:12px;overflow-wrap:anywhere}</style><h1>我的一週課表</h1><p>MJ 課表空堂助手 · 可列印儲存 PDF</p><main>${content}</main></html>`,'text/html;charset=utf-8','my-week.html');message('已下載課表頁，可開啟後列印成 PDF。');
};
render();setInterval(clock,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();}});
