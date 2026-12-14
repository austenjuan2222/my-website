// Verify the actual installed service worker, not only its source routing rule.
async (page) => {
  const context=await page.context().browser().newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
  const p=await context.newPage();
  try {
    await p.goto('http://127.0.0.1:8765/index.html');
    await p.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
    const caches=await p.evaluate(()=>globalThis.caches.keys());
    if(!caches.includes('mj-v20261214b-taiwan'))throw new Error('New flight cache version did not activate');
    const resources=[];
    p.on('response',r=>{
      if(/\/lab\/flyover\/|\/data\/taiwan\//.test(r.url()))
        resources.push({url:r.url(),status:r.status(),fromServiceWorker:r.fromServiceWorker()});
    });
    await p.goto('http://127.0.0.1:8765/taiwan.html?route=north&t=0.02&w=clear&time=morning');
    await p.waitForFunction(()=>document.body.classList.contains('ready')&&document.body.dataset.streamPending==='0');
    if(!resources.length||resources.some(r=>r.fromServiceWorker||r.status>=400))throw new Error(JSON.stringify(resources));
    return {cacheVersion:'mj-v20261214b-taiwan',flightResourcesBypassServiceWorker:true,resources};
  } finally {await context.close();}
}
