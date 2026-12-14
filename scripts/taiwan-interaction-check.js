async (page) => {
  const context=await page.context().browser().newContext({viewport:{width:390,height:844},
    deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  try {
    await p.goto('http://127.0.0.1:8765/taiwan.html?route=mountains&t=0.02&w=clear&time=morning');
    await p.waitForFunction(()=>document.body.dataset.streamPending==='0');
    const before=await p.locator('#pause').boundingBox();
    await p.locator('.credit summary').click();
    const panel=await p.locator('#source-credit').boundingBox();
    const after=await p.locator('#pause').boundingBox();
    if(panel.x<0||panel.y<0||panel.x+panel.width>390||panel.y+panel.height>after.y||Math.abs(before.y-after.y)>1)
      throw new Error('Credits cover controls or move them: '+JSON.stringify({before,panel,after}));
    await p.locator('#pause').click();
    if(await p.locator('#pause').textContent()!=='暫停')throw new Error('Pause/resume inaccessible with credits open');
    await p.locator('#pause').click();
    await p.locator('.credit summary').click();
    // Rapidly turn the view to exercise request cancellation and stale decode.
    for(const target of [[30,230],[350,650],[30,650],[350,230]]) {
      await p.mouse.move(195,400);await p.mouse.down();await p.mouse.move(...target,{steps:8});await p.mouse.up();
    }
    await p.waitForFunction(()=>document.body.dataset.streamPending==='0');
    const cdp=await context.newCDPSession(p);
    await cdp.send('Page.setWebLifecycleState',{state:'frozen'});
    await p.waitForTimeout(1500);
    await cdp.send('Page.setWebLifecycleState',{state:'active'});
    await cdp.detach();
    await p.waitForFunction(()=>document.body.dataset.streamPending==='0');
    const state=await p.evaluate(()=>({...document.body.dataset}));
    if(errors.length||state.streamFailed!=='0'||Number(state.streamActive)>4)throw new Error(JSON.stringify({state,errors}));
    return {creditsBounds:panel,controlsStayInPlace:true,controlsRemainClickable:true,
      rapidTurns:'pass',freezeResume:'pass',state,errors};
  } finally {await context.close();}
}
