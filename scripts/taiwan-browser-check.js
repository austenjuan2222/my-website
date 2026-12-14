// Run with Playwright MCP browser_run_code_unsafe(filename=<absolute path>).
// Uses an existing local server on port 8765; no packages are installed.
async (page) => {
  const base = 'http://127.0.0.1:8765';
  const errors = [], foreign = [], requests = [], consoleIssues = [];
  const onConsole = message => {
    if (['warning', 'error'].includes(message.type())) consoleIssues.push(message.text());
  };
  const onError = error => errors.push(error.message);
  const onRequest = request => {
    requests.push(request.url());
    if (new URL(request.url()).origin !== base) foreign.push(request.url());
  };
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const state = () => page.evaluate(() => ({ ...document.body.dataset }));
  const ready = () => page.waitForFunction(() => document.body.classList.contains('ready'));
  const settled = () => page.waitForFunction(() => document.body.dataset.streamPending === '0');
  const fixed = `${base}/taiwan.html?route=stream&t=0.100&w=clear&time=morning`;
  page.on('pageerror', onError);
  page.on('request', onRequest);
  page.on('console', onConsole);
  const results = {};
  let phase = 'healthy load';
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setBypassServiceWorker', { bypass: true });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(fixed);
    await ready(); await settled();
    results.mobile = await state();
    check(results.mobile.streamActive === '4', 'Mobile tile budget must be four');
    check(results.mobile.streamFailed === '0', 'Healthy mobile load failed');
    results.downloadBytes = await page.evaluate(() => performance.getEntriesByType('resource')
      .reduce((sum, entry) => sum + entry.transferSize, 0));
    check(results.downloadBytes <= 8 * 1024 * 1024, 'Mobile download exceeds 8 MiB');

    await page.getByRole('button', { name: '黃昏', exact: true }).click();
    check(await page.locator('[data-time="dusk"]').getAttribute('aria-pressed') === 'true', 'Time control');
    await page.getByRole('button', { name: '雲海', exact: true }).click();
    check(await page.locator('[data-weather="sea"]').getAttribute('aria-pressed') === 'true', 'Weather control');
    await page.locator('#fast').click();
    check(await page.locator('#fast').getAttribute('aria-pressed') === 'true', 'Speed control');
    await page.locator('#pause').click();
    check(await page.locator('#pause').textContent() === '暫停', 'Resume control');
    await page.locator('#pause').click();
    check(await page.locator('#pause').textContent() === '繼續飛行', 'Pause control');
    await page.locator('#route').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    check(await page.locator('#pause').textContent() === '繼續飛行', 'Space on route picker must not toggle flight');
    results.controls = 'pass';
    results.healthyConsoleIssues = [...consoleIssues];
    check(consoleIssues.length === 0, `Healthy console: ${consoleIssues.join('; ')}`);
    page.removeListener('console', onConsole);

    // Deliberately exhaust the bounded retry budget, then restore connectivity.
    const pattern = '**/*-map.jpg';
    phase = 'injected tile failures';
    let injected = 0;
    await page.route(pattern, route => {
      if (/\/r\d+c\d+-(?:mobile-)?map\.jpg$/.test(route.request().url())) {
        injected++;
        return route.fulfill({ status: 404, body: 'Injected missing tile' });
      }
      return route.continue();
    });
    await page.goto(fixed);
    await ready();
    await page.waitForFunction(() => Number(document.body.dataset.streamFailed) === 4);
    results.missingTiles = await state();
    results.injectedRequests = injected;
    check(results.missingTiles.streamActive === '0', 'Fault injection did not hit every selected tile');
    check(await page.locator('body').evaluate(el => el.classList.contains('ready')), 'Parent fallback disappeared');
    await page.unroute(pattern);
    phase = 'reconnect';
    await page.context().setOffline(true);
    await page.context().setOffline(false);
    await page.waitForFunction(() => document.body.dataset.streamActive === '4' && document.body.dataset.streamPending === '0');
    results.reconnected = await state();
    check(results.reconnected.streamFailed === '0', 'Retry budget remained exhausted after reconnect');

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => {
      const ratio = Math.min(devicePixelRatio, 1.5), canvas = document.querySelector('canvas');
      return canvas.width === Math.floor(844*ratio) && canvas.height === Math.floor(390*ratio);
    });
    results.rotated = await page.locator('canvas').evaluate(el => ({ width: el.width, height: el.height }));
    results.devicePixelRatio = await page.evaluate(() => devicePixelRatio);
    check(errors.length === 0, `Unhandled errors: ${errors.join('; ')}`);
    check(foreign.length === 0, `External runtime requests: ${foreign.join('; ')}`);
    results.unhandledErrors = errors;
    results.foreignRequests = foreign;
    results.requestCount = requests.length;
    return results;
  } catch (error) {
    throw new Error(`${phase}: ${error.message}; state=${JSON.stringify(await state())}`);
  } finally {
    await page.unrouteAll({ behavior: 'wait' });
    await page.context().setOffline(false);
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
    await cdp.send('Network.setBypassServiceWorker', { bypass: false });
    await cdp.detach();
    page.removeListener('pageerror', onError);
    page.removeListener('request', onRequest);
    page.removeListener('console', onConsole);
  }
}
