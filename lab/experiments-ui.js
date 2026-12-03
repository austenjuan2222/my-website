export const $ = id => document.getElementById(id);
export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function message(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error',error); }
export async function copy(text, output) {
  output.value = text; output.hidden = false;
  try { await navigator.clipboard.writeText(text); message('已複製，可以貼給朋友。'); }
  catch { output.focus(); output.select(); message('無法自動複製，請複製已選取的文字。'); }
}
export function field(label, value, { type='number', min=0, max=10000, step=1 }={}) {
  const wrapper = el('label', undefined, 'field'); wrapper.append(el('span',label));
  const input = document.createElement('input'); input.type=type; input.value=value;
  if(type==='number') { input.min=min; input.max=max; input.step=step; input.required=true; }
  else { input.maxLength=60; input.required=true; }
  wrapper.append(input); return {wrapper,input};
}
export function mapsLink(place) {
  const a=el('a','查看地圖','action'); a.target='_blank'; a.rel='noopener';
  a.href=place.lat !== undefined ? `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${place.lat},${place.lon}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}`;
  return a;
}
document.querySelectorAll('input[type=range]').forEach(input=>{
  const output=document.querySelector(`output[for="${input.id}"]`);
  const update=()=>{if(output)output.textContent=input.value+(input.dataset.unit||'');};
  input.addEventListener('input',update); update();
});
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.querySelectorAll('.stage').forEach(stage=>{
  stage.classList.add('spotlight');
  stage.addEventListener('pointermove',event=>{const box=stage.getBoundingClientRect();stage.style.setProperty('--mx',`${(event.clientX-box.left)/box.width*100}%`);stage.style.setProperty('--my',`${(event.clientY-box.top)/box.height*100}%`);});
});
