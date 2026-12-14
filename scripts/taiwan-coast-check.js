// Playwright MCP function. Elevates only the test camera to expose distant
// sea/terrain depth fighting. Production flight coordinates stay unchanged.
async (page) => {
  const base = 'http://127.0.0.1:8765';
  const response = await page.request.get(base + '/lab/flyover/app.js');
  if (!response.ok()) throw new Error('Cannot load local flight source');
  const diagnostic = (await response.text()).replace('coast * 300', 'coast * 850')
    .replace('), -0.17, coast', '), -0.27, coast');
  const errors = [];
  const onConsole = message => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text());
  };
  page.on('console', onConsole);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.route('**/lab/flyover/app.js*', route => route.fulfill({ contentType: 'text/javascript', body: diagnostic }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + '/taiwan.html?route=stream&t=0.435&w=clear&time=morning&depth-check=1');
    await page.waitForFunction(() => document.body.dataset.streamPending === '0');
    await page.screenshot({ path: 'C:/Users/TESTER/Documents/Codex/2026-12-14/mywesite/outputs/taiwan-validation/1440-coast-depth-fixed.png' });
    if (errors.length) throw new Error(errors.join('; '));
    return { shaderConsoleIssues: errors, altitude: await page.locator('#alt').textContent(),
      state: await page.evaluate(() => ({ ...document.body.dataset })),
      visualReview: 'Compare against 1440-coast-revised.png; visual review is required.' };
  } finally {
    await page.unroute('**/lab/flyover/app.js*');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
    await cdp.send('Network.setBypassServiceWorker', { bypass: false });
    await cdp.detach();
    page.removeListener('console', onConsole);
  }
}
