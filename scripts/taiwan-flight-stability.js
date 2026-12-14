// Three cold browser contexts, DPR 2/touch/mobile layout, 90 s flight each.
// These measurements describe this desktop browser, not a physical phone GPU.
async (page) => {
  const results=[];
  for(const route of ['taiwan','north','mountains']) {
    const context=await page.context().browser().newContext({viewport:{width:390,height:844},
      deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const p=await context.newPage();
    const errors=[],foreign=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(new URL(r.url()).origin!=='http://127.0.0.1:8765')foreign.push(r.url())});
    try {
      await p.goto(`http://127.0.0.1:8765/taiwan.html?route=${route}&w=clear&time=morning`);
      await p.waitForFunction(()=>document.body.classList.contains('ready'));
      const startup=await p.evaluate(()=>({readyMs:performance.now(),bytesAtReady:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),
        userAgent:navigator.userAgent,devicePixelRatio,viewport:[innerWidth,innerHeight],
        gpuRenderer:(()=>{const gl=document.querySelector('canvas').getContext('webgl2');const e=gl.getExtension('WEBGL_debug_renderer_info');return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'unavailable'})()}));
      await p.locator('#fast').click();
      const phases=[];
      for(let phase=0;phase<2;phase++) {
        phases.push(await p.evaluate(()=>new Promise(resolve=>{
          const intervals=[];let start,last,maxActive=0,maxFailed=0,hidden=false;
          function frame(now) {
            start??=now;
            if(last!==undefined)intervals.push(now-last);
            last=now;hidden||=document.hidden;
            maxActive=Math.max(maxActive,Number(document.body.dataset.streamActive)||0);
            maxFailed=Math.max(maxFailed,Number(document.body.dataset.streamFailed)||0);
            if(now-start<45000)requestAnimationFrame(frame);
            else {
              intervals.sort((a,b)=>a-b);
              resolve({seconds:(now-start)/1000,frames:intervals.length,
                medianRafMs:intervals[Math.floor(intervals.length*.5)],p99RafMs:intervals[Math.floor(intervals.length*.99)],
                within33_3:intervals.filter(t=>t<=33.3).length/intervals.length,
                maxActive,maxFailed,hidden,state:{...document.body.dataset},place:document.querySelector('#place').textContent});
            }
          }
          requestAnimationFrame(frame);
        })));
      }
      if(errors.length||foreign.length||phases.some(p=>p.maxActive>4||p.maxFailed||p.hidden||p.within33_3<.95))
        throw new Error(JSON.stringify({route,errors,foreign,phases}));
      results.push({route,startup,phases,errors,foreign,
        conclusion:'Browser stability only; physical phone FPS and GPU memory remain unverified.'});
    } finally {
      await context.close();
    }
  }
  return results;
}
