// 真實 Chrome 瀏覽器驗收：只用 Node 內建模組與 Chrome CDP，不安裝套件。
// 執行：node scripts/pulse-tiles.browser-check.mjs
// 結果：docs/pulse-tiles-browser-results.json

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TEMP_ROOT = 'C:\\Users\\TESTER\\AppData\\Local\\Temp\\opencode';
const DOCS = path.join(ROOT, 'docs');
const RESULT = path.join(DOCS, 'pulse-tiles-browser-results.json');
const SHORT = 'scripts/fixtures/pulse-tiles/selfmade-120bpm-18s.wav';
const LONG = 'scripts/fixtures/pulse-tiles/selfmade-80bpm-272s.wav';
const SILENT = 'scripts/fixtures/pulse-tiles/selfmade-silent-5s.wav';
const TINY = 'scripts/fixtures/pulse-tiles/selfmade-too-short-1s.wav';
const INVALID = 'scripts/fixtures/pulse-tiles/invalid-audio.bin';
const KEYS = [
  { code: 'KeyD', key: 'd', vk: 68 },
  { code: 'KeyF', key: 'f', vk: 70 },
  { code: 'KeyJ', key: 'j', vk: 74 },
  { code: 'KeyK', key: 'k', vk: 75 },
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const approx = (actual, expected, tolerance) => Math.abs(actual - expected) <= tolerance;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.bin': 'application/octet-stream',
};

function serve(root, log) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      const target = path.resolve(root, '.' + pathname);
      if (!target.startsWith(root)) throw new Error('path outside project');
      const file = target.endsWith(path.sep) || pathname === '/' ? path.join(root, 'pulse-tiles.html') : target;
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
      response.end(body);
      log?.({ url: request.url, file, status: 200 });
    } catch (error) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('not found');
      log?.({ url: request.url, error: error.message, status: 404 });
    }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = [];
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(`${message.error.message} (${JSON.stringify(message.params || {})})`));
        else entry.resolve(message.result);
      } else {
        for (const listener of this.listeners) listener(message);
      }
    });
  }

  on(listener) { this.listeners.push(listener); }

  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  return new CDP(ws);
}

async function waitFor(label, probe, timeout = 20000, interval = 50) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      last = await probe();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(interval);
  }
  throw new Error(`${label} 逾時：${last instanceof Error ? last.message : JSON.stringify(last)}`);
}

async function main() {
  mkdirSync(DOCS, { recursive: true });
  mkdirSync(TEMP_ROOT, { recursive: true });
  const profile = mkdtempSync(path.join(TEMP_ROOT, 'pulse-tiles-chrome-'));
  const server = await serve(ROOT, entry => evidence.serverRequests.push(entry));
  const serverPort = server.address().port;
  const evidence = {
    ranAt: new Date().toISOString(),
    node: process.version,
    browser: '',
    source: `http://127.0.0.1:${serverPort}/pulse-tiles.html?test`,
    checks: [],
    observations: {},
    externalRequests: [],
    serverRequests: [],
    pageErrors: [],
    consoleErrors: [],
  };
  let chrome;
  let cdp;

  const check = (name, condition, detail) => {
    const ok = Boolean(condition);
    evidence.checks.push({ name, ok, detail });
    assert.ok(ok, `${name}：${JSON.stringify(detail)}`);
  };

  try {
    chrome = spawn(CHROME, [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--autoplay-policy=no-user-gesture-required',
      '--mute-audio',
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      '--window-size=390,844',
      '--force-device-scale-factor=2',
      'about:blank',
    ], { stdio: 'ignore', windowsHide: true });

    const portFile = path.join(profile, 'DevToolsActivePort');
    const cdpPort = await waitFor('Chrome CDP 啟動', async () => {
      if (!existsSyncSafe(portFile)) return null;
      const line = readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
      return /^\d+$/.test(line) ? Number(line) : null;
    }, 20000, 100);

    const target = await waitFor('Chrome 分頁', async () => {
      const response = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
      const pages = await response.json();
      return pages.find(page => page.type === 'page')?.webSocketDebuggerUrl || null;
    }, 20000, 100);

    cdp = await connect(target);
    cdp.on(message => {
      if (message.method === 'Network.requestWillBeSent') {
        const url = message.params.request.url;
        if (!url.startsWith(`http://127.0.0.1:${serverPort}/`) && !url.startsWith('blob:') && !url.startsWith('data:')) {
          evidence.externalRequests.push(url);
        }
      }
      if (message.method === 'Runtime.exceptionThrown') {
        evidence.pageErrors.push(message.params.exceptionDetails.text);
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        const text = message.params.args.map(arg => arg.value ?? arg.description ?? '').join(' ');
        if (!text.includes('favicon')) evidence.consoleErrors.push(text);
      }
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('DOM.enable');
    const navigation = await cdp.send('Page.navigate', { url: evidence.source });
    evidence.observations.navigation = navigation;
    if (navigation.errorText) throw new Error(`Page.navigate: ${navigation.errorText}`);

    const evaluate = async expression => {
      const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };
    const status = () => evaluate('window.__pulseTiles.status()');
    const chart = () => evaluate('window.__pulseTiles.chart()');
    const round = () => evaluate('window.__pulseTiles.round()');
    const audio = () => evaluate('window.__pulseTiles.audio()');
    const hud = () => evaluate('window.__pulseTiles.hud()');

    await waitFor('文件就緒', async () => await evaluate('document.readyState') === 'complete' ? true : null, 10000);
    evidence.observations.page = await evaluate(`({
      url: location.href,
      title: document.title,
      text: document.body?.innerText.slice(0, 200),
      scripts: [...document.scripts].map(script => script.src),
    })`);
    await waitFor('測試鉤子', async () => await evaluate('!!window.__pulseTiles') ? true : null, 10000);
    evidence.browser = await evaluate('navigator.userAgent');

    const setFile = async relative => {
      const { root } = await cdp.send('DOM.getDocument');
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#audio-file' });
      await cdp.send('DOM.setFileInputFiles', { files: [path.join(ROOT, relative)], nodeId });
    };
    const ready = async (fragment, timeout = 30000) => {
      const value = await waitFor(fragment, async () => {
        const state = await status();
        return !state.analyzing && state.statusText.includes(fragment) ? state : null;
      }, timeout);
      return value;
    };
    const seek = async time => {
      await evaluate(`window.__pulseTiles.seek(${time})`);
      await waitFor('seek 完成', async () => !(await audio()).seeking ? true : null, 5000, 10);
    };
    const clickFull = async () => {
      await evaluate("document.getElementById('full').click()");
      await waitFor('全曲開始', async () => {
        const state = await round();
        return state && !(await audio()).paused ? state : null;
      });
    };
    const tapKey = async lane => {
      const key = KEYS[lane];
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: key.key, code: key.code, windowsVirtualKeyCode: key.vk, nativeVirtualKeyCode: key.vk, text: key.key, unmodifiedText: key.key });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: key.key, code: key.code, windowsVirtualKeyCode: key.vk, nativeVirtualKeyCode: key.vk });
    };
    const holdKey = async lane => {
      const key = KEYS[lane];
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: key.key, code: key.code, windowsVirtualKeyCode: key.vk, nativeVirtualKeyCode: key.vk, text: key.key, unmodifiedText: key.key });
    };
    const releaseKey = async lane => {
      const key = KEYS[lane];
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: key.key, code: key.code, windowsVirtualKeyCode: key.vk, nativeVirtualKeyCode: key.vk });
    };
    const pointFor = lane => evaluate(`(() => {
      const el = document.querySelectorAll('#lanes button')[${lane}];
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return { x, y, hit: document.elementFromPoint(x, y)?.closest('#lanes button') === el };
    })()`);
    const touchStart = async point => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y, id: 1 }] });
    };
    const touchEnd = async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    const initial = await status();
    check('初始狀態等待選檔', !initial.hasTrack && initial.buttons.full && initial.buttons.trial, initial);

    await setFile(SHORT);
    const shortReady = await ready('本機解碼', 40000);
    const shortChart = await chart();
    evidence.observations.short = shortReady;
    check('18 秒自製音檔完成離線分析', approx(shortReady.duration, 18, 0.05) && shortReady.chartLength > 8 && !shortReady.buttons.full && shortReady.boardState === 'ready', shortReady);
    check('檔案不上傳且音量設定保留', (await audio()).volume === 0.42 && (await audio()).hasSource, await audio());
    check('短格高度保留 38px', (await evaluate("[...document.styleSheets].flatMap(s => { try { return [...s.cssRules] } catch { return [] } }).filter(r => r.selectorText === '.tile:not(.long)').map(r => r.style.height)[0]")) === '38px', 'CSS .tile:not(.long)');

    await clickFull();
    const firstRound = await round();
    check('全曲播放整段 18 秒音檔', approx(firstRound.end, 18, 0.01) && firstRound.notes.length > 8, { end: firstRound.end, notes: firstRound.notes.length });
    const t0 = (await audio()).currentTime;
    await sleep(250);
    const t1 = (await audio()).currentTime;
    check('播放時鐘推進', t1 > t0 + 0.1, { t0, t1 });

    const shortNote = firstRound.notes.find(note => !note.duration && note.time > 4);
    await seek(shortNote.time);
    const beforeShort = await audio();
    const scoreBeforeShort = Number((await hud()).score);
    await tapKey(shortNote.lane);
    const afterShort = await hud();
    const roundAfterShort = await round();
    check('鍵盤短按依媒體時鐘計分', approx(beforeShort.currentTime, shortNote.time, 0.19) && Number(afterShort.score) > scoreBeforeShort && (roundAfterShort.perfect + roundAfterShort.good) > 0, { note: shortNote.time, currentTime: beforeShort.currentTime, scoreBeforeShort, afterShort });

    const longNote = firstRound.notes.find(note => note.duration > 0 && note.time > 4);
    await seek(longNote.time);
    await holdKey(longNote.lane);
    const holdingRound = await round();
    check('鍵盤長按進入 holding', holdingRound.holds.includes(longNote.lane), holdingRound.holds);
    await waitFor('鍵盤長按到尾端', async () => (await audio()).currentTime >= longNote.time + longNote.duration + 0.02, 8000, 20);
    await releaseKey(longNote.lane);
    const roundAfterHold = await round();
    check('鍵盤長按釋放完成計分', !roundAfterHold.holds.includes(longNote.lane) && roundAfterHold.perfect + roundAfterHold.good > roundAfterShort.perfect + roundAfterShort.good, { longNote, holds: roundAfterHold.holds, perfect: roundAfterHold.perfect, good: roundAfterHold.good });

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5, configuration: 'mobile' });

    await clickFull();
    const touchRound = await round();
    const touchShortNote = touchRound.notes.find(note => !note.duration && note.time > 4);
    await seek(touchShortNote.time);
    const pointShort = await pointFor(touchShortNote.lane);
    check('手機尺寸下觸控目標可命中', pointShort.hit, pointShort);
    const scoreBeforeTouch = Number((await hud()).score);
    await touchStart(pointShort);
    await sleep(30);
    await touchEnd();
    const afterTouchShort = await hud();
    check('手機模擬觸控短按與釋放計分', Number(afterTouchShort.score) > scoreBeforeTouch, { note: touchShortNote.time, scoreBeforeTouch, afterTouchShort });

    await clickFull();
    const releaseRound = await round();
    const earlyNote = releaseRound.notes.find(note => note.duration > 0);
    await seek(earlyNote.time);
    const pointEarly = await pointFor(earlyNote.lane);
    await touchStart(pointEarly);
    await sleep(80);
    await touchEnd();
    const earlyHud = await hud();
    const earlyRound = await round();
    check('手機模擬長按過早放開不計分', earlyHud.feedback === '太早放開' && earlyRound.holds.length === 0 && earlyRound.missed > 0, { note: earlyNote.time, earlyHud, missed: earlyRound.missed });

    const completeNote = releaseRound.notes.find(note => note.duration > 0 && note.time > earlyNote.time + 1);
    await seek(completeNote.time);
    const pointComplete = await pointFor(completeNote.lane);
    const scoreBeforeComplete = Number((await hud()).score);
    await touchStart(pointComplete);
    await waitFor('觸控長按到尾端', async () => (await audio()).currentTime >= completeNote.time + completeNote.duration + 0.02, 8000, 20);
    await touchEnd();
    const completeRound = await round();
    check('手機模擬長按到尾端計分', Number((await hud()).score) > scoreBeforeComplete && completeRound.holds.length === 0, { note: completeNote.time, scoreBeforeComplete, scoreAfter: (await hud()).score });

    await setFile(LONG);
    let sawAnalyzing = false;
    for (let i = 0; i < 80; i++) {
      const state = await status();
      if (state.analyzing) { sawAnalyzing = true; break; }
      await sleep(20);
    }
    check('切換檔時出現分析中狀態', sawAnalyzing, { sawAnalyzing });
    const longReady = await ready('本機解碼', 60000);
    const longChart = await chart();
    evidence.observations.long = longReady;
    check('272 秒音檔不受 269 秒限制', approx(longReady.duration, 272, 0.05) && longReady.chartLength > 8 && !longReady.buttons.full, longReady);
    check('兩段音檔產生不同譜面', shortReady.fingerprint !== longReady.fingerprint && shortReady.bpm !== longReady.bpm, { short: shortReady.fingerprint, long: longReady.fingerprint, bpm: [shortReady.bpm, longReady.bpm] });
    check('切檔清理舊回合與格子', (await round()) === null && Number((await hud()).tiles) === 0 && (await audio()).hasSource, { round: await round(), tiles: (await hud()).tiles });

    await clickFull();
    const longRound = await round();
    check('長檔全曲 round.end 為 272 秒', approx(longRound.end, 272, 0.01) && longRound.notes.some(note => note.time > 269), { end: longRound.end, maxNote: Math.max(...longRound.notes.map(note => note.time)) });
    const tailNote = longRound.notes.find(note => note.time > 269 && !note.duration);
    await seek(tailNote.time);
    const scoreBeforeTail = Number((await hud()).score);
    await tapKey(tailNote.lane);
    check('269 秒之後的音符仍可擊打', Number((await hud()).score) > scoreBeforeTail, { tailNote, scoreBeforeTail, scoreAfter: (await hud()).score });

    await setFile(SILENT);
    const silentState = await ready('靜音', 30000);
    check('靜音檔顯示錯誤且停用按鈕', !silentState.hasTrack && silentState.buttons.full && silentState.buttons.trial && !(await audio()).hasSource, { silentState, audio: await audio() });
    await setFile(TINY);
    const tinyState = await ready('過短', 30000);
    check('極短檔顯示錯誤且停用按鈕', !tinyState.hasTrack && tinyState.buttons.full && tinyState.buttons.trial, tinyState);
    await setFile(INVALID);
    const invalidState = await ready('無法分析', 30000);
    check('解碼失敗顯示錯誤且停用按鈕', !invalidState.hasTrack && invalidState.buttons.full && invalidState.buttons.trial, invalidState);
    await setFile(SHORT);
    const recovered = await ready('本機解碼', 40000);
    check('錯誤後重新選檔可恢復', recovered.hasTrack && !recovered.buttons.full && recovered.boardState === 'ready', recovered);

    check('沒有外部網路請求', evidence.externalRequests.length === 0, evidence.externalRequests);
    check('沒有未捕獲頁面錯誤', evidence.pageErrors.length === 0, evidence.pageErrors);
    evidence.observations.consoleErrors = evidence.consoleErrors;
    evidence.observations.shortFingerprint = shortReady.fingerprint;
    evidence.observations.longFingerprint = longReady.fingerprint;
  } catch (error) {
    evidence.error = error instanceof Error ? error.stack || error.message : String(error);
    throw error;
  } finally {
    writeFileSync(RESULT, JSON.stringify(evidence, null, 2) + '\n');
    try { cdp?.ws.close(); } catch { /* already closed */ }
    if (chrome?.pid) spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
    server.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold the profile briefly. */ }
  }

  const passed = evidence.checks.filter(item => item.ok).length;
  console.log(`瀏覽器驗收通過 ${passed}/${evidence.checks.length} 項；證據：${RESULT}`);
}

function existsSyncSafe(file) {
  try { readFileSync(file); return true; } catch { return false; }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
