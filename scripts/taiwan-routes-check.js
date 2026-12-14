// Playwright MCP function; requires local server and existing screenshot folder.
async (page) => {
  const base='http://127.0.0.1:8765';
  const routes=['taiwan','north','mountains','south','east','penghu','kinmen','matsu','islands'];
  const errors=[],foreign=[],badResponses=[];
  const onError=e=>errors.push(e.message);
  const onRequest=r=>{if(new URL(r.url()).origin!==base)foreign.push(r.url())};
  const onResponse=r=>{if(r.status()>=400)badResponses.push({url:r.url(),status:r.status()})};
  page.on('pageerror',onError);page.on('request',onRequest);page.on('response',onResponse);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  await cdp.send('Network.setBypassServiceWorker',{bypass:true});
  const results=[];
  try {
    for(const width of [1440,390]) {
      const height=width===1440?900:844;
      await page.setViewportSize({width,height});
      for(const route of routes) {
        await page.goto(`${base}/taiwan.html?route=${route}&t=0.02&w=clear&time=morning`);
        await page.waitForFunction(()=>document.body.classList.contains('ready')&&document.body.dataset.streamPending==='0');
        const result=await page.evaluate(()=>({title:document.title,selected:document.querySelector('#route').value,
          state:{...document.body.dataset},place:document.querySelector('#place').textContent,
          canvas:{width:document.querySelector('canvas').width,height:document.querySelector('canvas').height},
          bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0),
          sources:document.querySelector('#source-credit').textContent}));
        if(result.selected!==route||result.state.streamFailed!=='0'||Number(result.state.streamActive)<1)
          throw new Error(`Route ${route}: ${JSON.stringify(result)}`);
        if(width===390&&(Number(result.state.streamActive)>4||result.bytes>8*1024*1024))
          throw new Error(`Mobile budget ${route}: ${JSON.stringify(result)}`);
        const filename=`C:/Users/TESTER/Documents/Codex/2026-12-14/mywesite/outputs/taiwan-validation/full/${route}-${width}.png`;
        await page.screenshot({path:filename,scale:'css'});
        results.push({route,width,height,...result,sources:undefined,filename});
      }
    }
    // Exercise the actual selector navigation rather than only direct URLs.
    await page.locator('#route').selectOption('north');
    await page.waitForURL('**/taiwan.html?route=north');
    await page.waitForFunction(()=>document.body.classList.contains('ready'));
    if(errors.length||foreign.length||badResponses.length)
      throw new Error(JSON.stringify({errors,foreign,badResponses}));
    return {results,selectorNavigation:'pass',errors,foreign,badResponses};
  } finally {
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:false});
    await cdp.send('Network.setBypassServiceWorker',{bypass:false});
    await cdp.detach();
    page.removeListener('pageerror',onError);page.removeListener('request',onRequest);page.removeListener('response',onResponse);
  }
}
