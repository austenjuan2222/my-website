export const categories = {tops:'上衣',bottoms:'下身',outerwear:'外套',shoes:'鞋子',accessories:'其他',looks:'穿搭靈感'};
export function safeImage(value, own = false) {
  if (own) return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length < 2_000_000;
  try { const u=new URL(value); return u.protocol==='https:' && ['images.wear2.jp','cdn.wimg.jp','c.imgz.jp'].includes(u.hostname) && !u.username && !u.password; } catch { return false; }
}
export function safeSource(value) {
  try { const u=new URL(value); return u.protocol==='https:' && u.hostname==='wear.jp' && !u.username && !u.password && /^\/(item\/\d+|[\w-]+\/\d+)\/$/.test(u.pathname); } catch { return false; }
}
export function validWear(item) {
  return Boolean(item && typeof item.id==='string' && item.id.length<80 && ['item','look'].includes(item.kind) && typeof item.title==='string' && item.title.length<=220 && Object.hasOwn(categories,item.category) && safeImage(item.image) && safeSource(item.source));
}
export const escapeHtml = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function timeMinutes(value) {
  if(!/^\d{2}:\d{2}$/.test(value)) return NaN;
  const [h,m]=value.split(':').map(Number); return h<24 && m<60 ? h*60+m : NaN;
}
export function validClass(c) {
  return Boolean(c && typeof c.name==='string' && c.name.trim().length>0 && c.name.length<=60 && Number.isInteger(c.day) && c.day>=0 && c.day<=6 && Number.isFinite(timeMinutes(c.start)) && timeMinutes(c.start)<timeMinutes(c.end) && typeof c.room==='string' && c.room.length<=60);
}
export function scheduleWindow(classes, now = new Date()) {
  const startOfDay=new Date(now); startOfDay.setHours(0,0,0,0);
  const events=[];
  for(let offset=0;offset<=7;offset++) {
    const date=new Date(startOfDay); date.setDate(date.getDate()+offset);
    for(const c of classes.filter(validClass).filter(c=>c.day===date.getDay())) {
      const start=new Date(date),end=new Date(date);
      start.setMinutes(timeMinutes(c.start));end.setMinutes(timeMinutes(c.end));
      if(end>now)events.push({...c,startAt:start.getTime(),endAt:end.getTime()});
    }
  }
  events.sort((a,b)=>a.startAt-b.startAt);
  const active=events.filter(c=>c.startAt<=now.getTime());
  const next=events.find(c=>c.startAt>now.getTime())||null;
  return {active,next,minutes:next?Math.max(0,Math.floor((next.startAt-now.getTime())/60000)):null};
}
export function overlapping(c, classes) {
  return classes.some(other=>other.day===c.day && timeMinutes(c.start)<timeMinutes(other.end) && timeMinutes(c.end)>timeMinutes(other.start));
}
export function calendarText(classes, now = new Date()) {
  const safe=value=>value.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  const dateString=date=>`${date.getFullYear()}${String(date.getMonth()+1).padStart(2,'0')}${String(date.getDate()).padStart(2,'0')}`;
  const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const events=classes.filter(validClass).map((c,i)=>{
    const date=new Date(now);date.setDate(date.getDate()+(c.day-date.getDay()+7)%7);date.setHours(0,0,0,0);date.setMinutes(timeMinutes(c.start));if(date<=now)date.setDate(date.getDate()+7);
    return ['BEGIN:VEVENT',`UID:mj-class-${i}-${stamp}@mengjie`, `DTSTAMP:${stamp}`,`DTSTART:${dateString(date)}T${c.start.replace(':','')}00`,`DTEND:${dateString(date)}T${c.end.replace(':','')}00`,'RRULE:FREQ=WEEKLY;COUNT=18',`SUMMARY:${safe(c.name)}`,`LOCATION:${safe(c.room)}`,'END:VEVENT'].join('\r\n');
  });
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MJ//Campus//ZH','CALSCALE:GREGORIAN',...events.flatMap(e=>e.split('\r\n')),'END:VCALENDAR',''];
  return lines.map(line=>{let result='',bytes=0;for(const char of line){const size=new TextEncoder().encode(char).length;if(bytes+size>73){result+='\r\n ';bytes=1;}result+=char;bytes+=size;}return result;}).join('\r\n');
}
