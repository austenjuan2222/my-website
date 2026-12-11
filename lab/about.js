// Personal Showcase adaptation: the actual portfolio stays usable without animation.
document.getElementById('year').textContent=new Date().getFullYear();
document.getElementById('ask-pet').addEventListener('click',()=>document.querySelector('.pet-hit')?.click());
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(!reduced&&'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){entry.target.classList.add('seen');observer.unobserve(entry.target);}
  }),{threshold:.08});
  document.querySelectorAll('.block').forEach(section=>{section.classList.add('reveal');observer.observe(section);});
}
const list=document.getElementById('news-list');
try{
  const response=await fetch('news.json',{cache:'no-cache'});
  if(!response.ok)throw Error('news');
  const items=await response.json();if(!Array.isArray(items))throw Error('shape');
  const links=items.slice(0,12).flatMap(item=>{
    let url;try{url=new URL(item.link);}catch{return [];}
    if(!['https:','http:'].includes(url.protocol)||typeof item.title!=='string')return [];
    const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener';
    const title=document.createElement('span');title.textContent=item.title;
    const time=document.createElement('time'),date=new Date(item.date);time.textContent=Number.isNaN(+date)?'':date.toLocaleDateString('zh-TW');
    a.append(title,time);return [a];
  });
  list.replaceChildren(...links);if(!links.length)list.textContent='目前沒有最新消息。';
}catch{list.textContent='最新消息暫時無法載入，稍後再回來看看。';}
