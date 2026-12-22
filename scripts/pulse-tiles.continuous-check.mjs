// 自然連續播放驗收：全程不呼叫 __pulseTiles.seek，計分事件由 CDP 真實鍵盤／觸控送出。
// 執行：node scripts/pulse-tiles.continuous-check.mjs
// 結果：docs/pulse-tiles-continuous-results.json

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
const RESULT = path.join(ROOT, 'docs', 'pulse-tiles-continuous-results.json');
const SILENT = 'scripts/fixtures/pulse-tiles/selfmade-silent-5s.wav';
const INVALID = 'scripts/fixtures/pulse-tiles/invalid-audio.bin';
const M4A = 'assets/pulse-tiles/music/journeys-derived-from-mp3.m4a';
const HASHES = {
  'horizons.mp3': 'e61b3588333d284fab24411f3f7dcc495890235c49e465e33ceb072012df45c6',
  'journeys.mp3': '86c70eeb02654b46771da58a8adced30fe8d512b6e09c529d27fe615cbe07529',
  'journeys-derived-from-mp3.m4a': '3415065b6db8f531bf234461f54d4195da23c74b060b9abbd2cd5b484e6946ba',
};
const KEYS = [
  { code: 'KeyD', key: 'd', vk: 68 },
  { code: 'KeyF', key: 'f', vk: 70 },
  { code: 'KeyJ', key: 'j', vk: 74 },
  { code: 'KeyK', key: 'k', vk: 75 },
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const percentile = (values, ratio) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio))];
};
const roundMs = value => Math.round(value * 1000) / 1000;
const existsSyncSafe = file => {
  try { readFileSync(file); return true; } catch { return false; }
};

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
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
      log?.({ url: request.url, status: 200 });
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

function summarize(label, samples) {
  const playing = samples.filter(sample => !sample.paused && !sample.seeking);
  const base = playing[0];
  const drift = base
    ? playing.map(sample => (sample.time - base.time) - (sample.wall - base.wall) / 1000)
    : [];
  const absolute = drift.map(Math.abs);
  const stats = values => ({
    samples: values.length,
    maxAbs: roundMs(values.length ? Math.max(...values.map(Math.abs)) : 0),
    p95Abs: roundMs(percentile(values.map(Math.abs), 0.95)),
  });
  const matches = samples.flatMap(sample => sample.matches);
  const withError = matches.filter(match => match.topError !== null);
  const valid = matches.filter(match => match.valid && match.topError !== null);
  const held = matches.filter(match => match.kind === 'held' && match.topError !== null);
  const excludedReasons = {};
  for (const match of matches) {
    if (match.valid) continue;
    excludedReasons[match.reason || 'unknown'] = (excludedReasons[match.reason || 'unknown'] || 0) + 1;
  }
  return {
    label,
    sampleIntervalMs: 100,
    driftDefinition: 'drift=(media.currentTime-baseTime)-(performance.now-baseWall)/1000；使用未暫停、未 seeking 的取樣',
    visibleDefinition: '全部樣本保留；有效可見=非 held 格子且在同軌找到未結算音符（future -0.19~1.5 秒，預期頂端 -0.5~89.2%，含已過判定線但仍在視窗內的格子）。held 格子另計，預期頂端固定 79%；找不到對應音符的孤兒格不計入有效比較。',
    samples: samples.length,
    playingSamples: playing.length,
    spanSeconds: base && playing.length ? roundMs(playing[playing.length - 1].time - base.time) : 0,
    first: base ? { time: roundMs(base.time), wall: roundMs(base.wall / 1000) } : null,
    last: playing.length ? { time: roundMs(playing[playing.length - 1].time), wall: roundMs(playing[playing.length - 1].wall / 1000) } : null,
    driftMs: {
      maxAbs: roundMs(1000 * (absolute.length ? Math.max(...absolute) : 0)),
      p95Abs: roundMs(1000 * percentile(absolute, 0.95)),
      maxSigned: roundMs(1000 * (drift.length ? Math.max(...drift) : 0)),
    },
    allMatchesTileTopErrorPercentagePoints: stats(withError.map(match => match.topError)),
    tileTopErrorPercentagePoints: stats(valid.map(match => match.topError)),
    heldTileTopErrorPercentagePoints: stats(held.map(match => match.topError)),
    excludedReasons,
  };
}

async function main() {
  mkdirSync(path.dirname(RESULT), { recursive: true });
  mkdirSync(TEMP_ROOT, { recursive: true });
  const profile = mkdtempSync(path.join(TEMP_ROOT, 'pulse-tiles-continuous-'));
  const evidence = {
    ranAt: new Date().toISOString(),
    node: process.version,
    browser: '',
    source: '',
    mode: 'natural continuous playback; no __pulseTiles.seek calls',
    checks: [],
    observations: {},
    segments: {},
    samples: {},
    externalRequests: [],
    serverRequests: [],
    pageErrors: [],
    consoleErrors: [],
  };
  const server = await serve(ROOT, entry => evidence.serverRequests.push(entry));
  const serverPort = server.address().port;
  evidence.source = `http://127.0.0.1:${serverPort}/pulse-tiles.html?test`;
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
      '--window-size=1280,800',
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
    const clickFull = () => evaluate("document.getElementById('full').click()");
    const clickPause = () => evaluate("document.getElementById('pause').click()");
    const clickLibrary = id => evaluate(`document.querySelector('[data-track="${id}"]').click()`);

    const setFile = async relative => {
      const { root } = await cdp.send('DOM.getDocument');
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#audio-file' });
      await cdp.send('DOM.setFileInputFiles', { files: [path.join(ROOT, relative)], nodeId });
    };
    const ready = async (fragment, timeout = 90000) => waitFor(fragment, async () => {
      const state = await status();
      return !state.analyzing && state.statusText.includes(fragment) ? state : null;
    }, timeout);
    const waitForMedia = (target, timeout = 90000) => waitFor(`media>=${target}`, async () => {
      const state = await audio();
      return state.currentTime >= target ? state : null;
    }, timeout, 5);

    const hashAudioSource = () => evaluate(`(async () => {
      const src = document.getElementById('music').getAttribute('src');
      if (!src) return '';
      const buffer = await (await fetch(src)).arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    })()`);
    const decodeOriginal = () => evaluate(`(async () => {
      const src = document.getElementById('music').getAttribute('src');
      const context = new AudioContext();
      try {
        const buffer = await context.decodeAudioData(await (await fetch(src)).arrayBuffer());
        return { channels: buffer.numberOfChannels, duration: buffer.duration, sampleRate: buffer.sampleRate };
      } finally { await context.close(); }
    })()`);

    const startSampling = label => evaluate(`(() => {
      const label = ${JSON.stringify(label)};
      window.__pulseSamples ||= {};
      window.__pulseSamples[label] = [];
      window.__pulseSampleGeneration = (window.__pulseSampleGeneration || 0) + 1;
      const generation = window.__pulseSampleGeneration;
      let last = -Infinity;
      const travel = 1.5;
      const sample = raf => {
        if (window.__pulseSampleGeneration !== generation) return;
        if (raf - last >= 100) {
          last = raf;
          const media = document.getElementById('music');
          const state = window.__pulseTiles.round();
          const time = media.currentTime;
          const tiles = [...document.querySelectorAll('#tiles .tile')].map(element => ({
            lane: Number(element.dataset.lane),
            actualTop: parseFloat(element.style.top),
            long: element.classList.contains('long'),
            held: element.classList.contains('held'),
          }));
          const visibleNotes = state ? state.notes
            .map(note => ({ ...note, future: note.time - time }))
            .filter(note => note.result === 'holding' || (note.future <= travel && note.future >= -0.19))
            .map(note => ({
              time: note.time, lane: note.lane, duration: note.duration, result: note.result,
              future: note.future, expectedTop: note.result === 'holding' ? 79 : 79 * (1 - note.future / travel),
            })) : [];
          const matches = tiles.map(tile => {
            const kind = tile.held ? 'held' : 'moving';
            const pool = visibleNotes.filter(note => note.lane === tile.lane && (tile.held ? note.result === 'holding' : !note.result));
            let best = null;
            for (const note of pool) {
              const difference = Math.abs(tile.actualTop - note.expectedTop);
              if (!best || difference < best.difference) best = { note, difference };
            }
            if (!best) {
              return {
                kind, valid: false, reason: tile.held ? 'held-note-not-found' : 'no-expected-note',
                lane: tile.lane, actualTop: tile.actualTop, noteTime: null, expectedTop: null, topError: null,
              };
            }
            const expectedTop = best.note.expectedTop;
            const valid = tile.actualTop >= -0.5 && tile.actualTop <= 89.2 && expectedTop >= -0.5 && expectedTop <= 89.2;
            return {
              kind, valid, reason: valid ? 'ok' : 'unexpected-position',
              lane: tile.lane, actualTop: tile.actualTop,
              noteTime: best.note.time, noteResult: best.note.result,
              future: best.note.future, expectedTop,
              topError: tile.actualTop - expectedTop,
            };
          });
          window.__pulseSamples[label].push({
            raf,
            wall: performance.now(),
            time,
            paused: media.paused,
            seeking: media.seeking,
            tiles: tiles.length,
            holds: state?.holds || [],
            noteStates: visibleNotes,
            matches,
          });
        }
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
      return true;
    })()`);
    const stopSampling = async label => {
      await evaluate('window.__pulseSampleGeneration = (window.__pulseSampleGeneration || 0) + 1');
      return evaluate(`window.__pulseSamples[${JSON.stringify(label)}] || []`);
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
      const element = document.querySelectorAll('#lanes button')[${lane}];
      element.scrollIntoView({ block: 'center' });
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return { x, y, hit: document.elementFromPoint(x, y)?.closest('#lanes button') === element };
    })()`);
    const touchStart = point => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: point.x, y: point.y, id: 1 }] });
    const touchEnd = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    const chooseEvents = (notes, from, to, maxShort, maxHold) => {
      const candidates = notes
        .filter(note => note.time >= from && note.time <= to)
        .sort((a, b) => a.time - b.time);
      const events = [];
      let busy = -Infinity;
      let shorts = 0;
      let holds = 0;
      for (const note of candidates) {
        const hold = note.duration > 0;
        if (hold && holds >= maxHold) continue;
        if (!hold && shorts >= maxShort) continue;
        if (note.time < busy) continue;
        events.push({ hold, note });
        busy = note.time + (note.duration || 0) + 0.2;
        if (hold) holds++; else shorts++;
      }
      return events;
    };
    const dispatchShort = async (note, kind) => {
      await waitForMedia(note.time - 0.025);
      const before = await audio();
      if (kind === 'key') {
        await tapKey(note.lane);
      } else {
        const point = await pointFor(note.lane);
        check(`touch target lane ${note.lane} @${note.time}`, point.hit, point);
        await touchStart(point);
        await sleep(25);
        await touchEnd();
      }
      const after = await audio();
      const state = await hud();
      return { type: 'short', kind, noteTime: note.time, lane: note.lane, before: roundMs(before.currentTime), after: roundMs(after.currentTime), score: Number(state.score), feedback: state.feedback };
    };
    const dispatchHold = async (note, kind) => {
      await waitForMedia(note.time - 0.025);
      const before = await audio();
      if (kind === 'key') {
        await holdKey(note.lane);
      } else {
        const point = await pointFor(note.lane);
        check(`touch hold target lane ${note.lane} @${note.time}`, point.hit, point);
        await touchStart(point);
      }
      const down = await audio();
      const holding = (await round()).holds.includes(note.lane);
      await waitForMedia(note.time + note.duration + 0.03);
      const beforeUp = await audio();
      if (kind === 'key') await releaseKey(note.lane); else await touchEnd();
      const after = await audio();
      const state = await round();
      return {
        type: 'hold', kind, noteTime: note.time, lane: note.lane, duration: note.duration,
        before: roundMs(before.currentTime), down: roundMs(down.currentTime), holding,
        beforeUp: roundMs(beforeUp.currentTime), after: roundMs(after.currentTime),
        holdsAfter: state.holds, score: Number((await hud()).score),
      };
    };
    const dispatchEarlyRelease = async note => {
      await waitForMedia(note.time - 0.02);
      const before = await audio();
      const missedBefore = (await round()).missed;
      const point = await pointFor(note.lane);
      check(`early release target lane ${note.lane} @${note.time}`, point.hit, point);
      await touchStart(point);
      await sleep(80);
      const beforeEnd = await audio();
      await touchEnd();
      const state = await round();
      return {
        type: 'early-release', noteTime: note.time, lane: note.lane, duration: note.duration,
        before: roundMs(before.currentTime), beforeEnd: roundMs(beforeEnd.currentTime),
        missedBefore, missedAfter: state.missed, feedback: (await hud()).feedback,
      };
    };

    await waitFor('文件就緒', async () => await evaluate('document.readyState') === 'complete' ? true : null, 10000);
    await waitFor('測試鉤子', async () => await evaluate('!!window.__pulseTiles') ? true : null, 10000);
    evidence.browser = await evaluate('navigator.userAgent');

    // 1) Horizons：真實 MP3、鍵盤；先 61 秒不中斷，暫停／恢復在那之後另測。
    await clickLibrary('horizons');
    const horizonsReady = await ready('本機解碼');
    const horizonsHash = await hashAudioSource();
    const horizonsDecoded = await decodeOriginal();
    check('Horizons 曲庫載入與署名', horizonsReady.sourceName === 'horizons.mp3' && !horizonsReady.buttons.full && (await evaluate("document.getElementById('track-credit').textContent")).includes("'Horizons' by Scott Buckley"), horizonsReady);
    check('Horizons 播放來源位元組與官方檔一致', horizonsHash === HASHES['horizons.mp3'], { horizonsHash, expected: HASHES['horizons.mp3'] });
    check('Horizons 解碼資料保留雙聲道原軌', horizonsDecoded.channels === 2 && Math.abs(horizonsDecoded.duration - 293.369705) < 0.2, horizonsDecoded);

    await clickFull();
    const horizonsRound = await round();
    const horizonsChart = await chart();
    check('Horizons 自然播放從 0 開始且未呼叫 seek', horizonsRound.start === 0 && (await audio()).currentTime < 0.5, { start: horizonsRound.start });
    const hEvents = chooseEvents(horizonsRound.notes, 2, 58, 10, 3);
    evidence.observations.horizons = {
      duration: horizonsReady.duration,
      bpm: horizonsReady.bpm,
      chartLength: horizonsChart.length,
      fingerprint: horizonsReady.fingerprint,
      decoded: horizonsDecoded,
      sourceSha256: horizonsHash,
      keyboardEvents: hEvents.map(event => ({ type: event.hold ? 'hold' : 'short', time: event.note.time, lane: event.note.lane, duration: event.note.duration })),
    };
    check('Horizons 61 秒排程含短按與長按', hEvents.filter(event => !event.hold).length >= 5 && hEvents.filter(event => event.hold).length >= 2, evidence.observations.horizons.keyboardEvents);

    await startSampling('horizons-continuous');
    const hInputs = [];
    for (const event of hEvents) {
      hInputs.push(event.hold
        ? await dispatchHold(event.note, 'key')
        : await dispatchShort(event.note, 'key'));
    }
    await waitForMedia(61);
    const hSamples = await stopSampling('horizons-continuous');
    evidence.observations.horizons.inputs = hInputs;
    evidence.segments['horizons-continuous'] = summarize('horizons-continuous', hSamples);
    evidence.samples['horizons-continuous'] = hSamples;
    const hMonotonic = hSamples.every((sample, index) => index === 0 || sample.time >= hSamples[index - 1].time - 0.001);
    const initialSeekingFrames = hSamples.findIndex(sample => !sample.seeking);
    const settledSamples = hSamples.slice(Math.max(0, initialSeekingFrames));
    const noMidSeek = settledSamples.length > 0 && settledSamples.every(sample => !sample.paused && !sample.seeking);
    const oldOutlierMatch = hSamples.flatMap(sample => sample.matches)
      .find(match => match.kind === 'held' && Math.abs(match.noteTime - 2.68) < 0.01);
    evidence.observations.horizons.oldOutlierDiagnosis = {
      previousMaxAbs: 60.713,
      cause: 'v1 量測把 holding 格子固定 79% 與下一個同軌音符配對；不是產品顯示跳動',
      correctedMatch: oldOutlierMatch || null,
    };
    evidence.observations.horizons.initialSeekingFrames = initialSeekingFrames;
    check('Horizons 至少 60 媒體秒不中斷且起始後無 seek', evidence.segments['horizons-continuous'].spanSeconds >= 60 && settledSamples.length > 580 && noMidSeek && hMonotonic, { span: evidence.segments['horizons-continuous'].spanSeconds, samples: hSamples.length, initialSeekingFrames, settled: settledSamples.length, monotonic: hMonotonic, noMidSeek });
    check('v1 的 60.713 百分點異常已定位為 holding 分類', oldOutlierMatch && Math.abs(oldOutlierMatch.topError) < 1, oldOutlierMatch || null);
    check('Horizons 鍵盤事件在自然播放中得分', hInputs.some(item => item.type === 'hold' ? item.holding : item.score > 0), hInputs);
    check('Horizons 漂移 p95 小於 100ms', evidence.segments['horizons-continuous'].driftMs.p95Abs < 100, evidence.segments['horizons-continuous'].driftMs);
    check('Horizons 全部與有效可見格子誤差都在 3 百分點內', evidence.segments['horizons-continuous'].allMatchesTileTopErrorPercentagePoints.maxAbs < 3 && evidence.segments['horizons-continuous'].tileTopErrorPercentagePoints.maxAbs < 3, { all: evidence.segments['horizons-continuous'].allMatchesTileTopErrorPercentagePoints, valid: evidence.segments['horizons-continuous'].tileTopErrorPercentagePoints, excluded: evidence.segments['horizons-continuous'].excludedReasons });

    // 暫停／恢復在 61 秒不中斷段落之後另測。
    await startSampling('horizons-pause');
    const pauseBefore = await audio();
    await clickPause();
    await waitFor('暫停生效', async () => (await audio()).paused ? true : null, 5000, 20);
    await sleep(1000);
    const pauseAfter = await audio();
    check('暫停期間媒體時鐘不推進', Math.abs(pauseAfter.currentTime - pauseBefore.currentTime) < 0.05, { pauseBefore: pauseBefore.currentTime, pauseAfter: pauseAfter.currentTime });
    const pauseSamples = await stopSampling('horizons-pause');
    await clickPause();
    await waitFor('恢復播放', async () => !(await audio()).paused ? true : null, 5000, 20);
    await sleep(1500);
    const resumed = await audio();
    check('恢復後媒體時鐘繼續推進', resumed.currentTime > pauseAfter.currentTime + 1, { pauseAfter: pauseAfter.currentTime, resumed: resumed.currentTime });
    evidence.observations.horizons.pauseResume = { before: roundMs(pauseBefore.currentTime), after: roundMs(pauseAfter.currentTime), resumed: roundMs(resumed.currentTime) };
    evidence.segments['horizons-pause'] = summarize('horizons-pause', pauseSamples);
    evidence.samples['horizons-pause'] = pauseSamples;

    // 2) 切歌到 Journeys，390×844 觸控連續 60 秒。
    const beforeSwitch = await status();
    await clickLibrary('journeys');
    let sawAnalyzing = false;
    for (let index = 0; index < 100; index++) {
      if ((await status()).analyzing) { sawAnalyzing = true; break; }
      await sleep(20);
    }
    const journeysReady = await ready('本機解碼');
    const journeysHash = await hashAudioSource();
    const journeysDecoded = await decodeOriginal();
    check('切歌出現分析中狀態並完成 Journeys', sawAnalyzing && journeysReady.sourceName === 'journeys.mp3' && journeysReady.fingerprint !== horizonsReady.fingerprint, { sawAnalyzing, journeysReady, beforeSwitch: beforeSwitch.sourceName });
    check('Journeys 播放來源位元組與官方檔一致', journeysHash === HASHES['journeys.mp3'], { journeysHash, expected: HASHES['journeys.mp3'] });
    check('Journeys 原檔為雙聲道且保留 backing vocals 所在原軌', journeysDecoded.channels === 2 && Math.abs(journeysDecoded.duration - 115.477823) < 0.2, journeysDecoded);

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5, configuration: 'mobile' });
    const mobileLayout = await evaluate(`(() => {
      const buttons = [...document.querySelectorAll('[data-track]')].map(button => {
        button.scrollIntoView({ block: 'center' });
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        return {
          id: button.dataset.track,
          disabled: button.disabled,
          width: rect.width,
          height: rect.height,
          inViewport: rect.left >= -1 && rect.right <= innerWidth + 1 && rect.top >= -1 && rect.bottom <= innerHeight + 1,
          hit: document.elementFromPoint(x, y)?.closest('[data-track]') === button,
          pressed: button.getAttribute('aria-pressed'),
        };
      });
      return {
        innerWidth,
        documentScrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        buttons,
        credit: document.getElementById('track-credit').textContent,
      };
    })()`);
    check('390x844 無橫向溢出', !mobileLayout.horizontalOverflow && mobileLayout.documentScrollWidth <= mobileLayout.innerWidth + 1, mobileLayout);
    check('390x844 曲庫兩按鈕可見可操作', mobileLayout.buttons.length === 2 && mobileLayout.buttons.every(button => !button.disabled && button.width > 0 && button.height > 0 && button.inViewport && button.hit), mobileLayout.buttons);
    check('390x844 署名文字可讀', mobileLayout.credit.includes('Scott Buckley') && mobileLayout.credit.includes('CC-BY 4.0'), mobileLayout.credit);
    evidence.observations.mobileLayout = mobileLayout;
    await clickFull();
    const journeysRound = await round();
    const jEvents = chooseEvents(journeysRound.notes, 2, 56, 7, 2);
    const jEarly = jEvents.find(event => event.hold && event.note.time > 12) || jEvents.find(event => event.hold);
    evidence.observations.journeys = {
      viewport: '390x844 touch emulation',
      duration: journeysReady.duration,
      bpm: journeysReady.bpm,
      chartLength: (await chart()).length,
      fingerprint: journeysReady.fingerprint,
      decoded: journeysDecoded,
      sourceSha256: journeysHash,
      touchEvents: jEvents.map(event => ({ type: event.hold ? 'hold' : 'short', time: event.note.time, lane: event.note.lane, duration: event.note.duration })),
      earlyReleaseNote: jEarly?.note?.time ?? null,
    };
    check('Journeys 390x844 排程含短按、長按與提早放開', jEvents.filter(event => !event.hold).length >= 2 && jEvents.some(event => event.hold) && !!jEarly, evidence.observations.journeys.touchEvents);

    await startSampling('journeys-touch');
    const jInputs = [];
    for (const event of jEvents) {
      if (event === jEarly) {
        jInputs.push(await dispatchEarlyRelease(event.note));
        continue;
      }
      jInputs.push(event.hold
        ? await dispatchHold(event.note, 'touch')
        : await dispatchShort(event.note, 'touch'));
    }
    await waitForMedia(61);
    const jSamples = await stopSampling('journeys-touch');
    evidence.observations.journeys.inputs = jInputs;
    evidence.segments['journeys-touch'] = summarize('journeys-touch', jSamples);
    evidence.samples['journeys-touch'] = jSamples;
    check('Journeys 自然觸控播放至少 60 媒體秒', evidence.segments['journeys-touch'].spanSeconds >= 60, evidence.segments['journeys-touch'].spanSeconds);
    check('Journeys 觸控短按與長按得分', jInputs.some(item => item.type === 'hold' && item.holding && !item.holdsAfter.includes(item.lane)) && jInputs.some(item => item.type === 'short' && item.score > 0), jInputs);
    check('Journeys 提早放開顯示太早放開並計漏拍', jInputs.some(item => item.type === 'early-release' && item.feedback === '太早放開' && item.missedAfter > item.missedBefore), jInputs.filter(item => item.type === 'early-release'));
    check('Journeys 漂移 p95 小於 100ms', evidence.segments['journeys-touch'].driftMs.p95Abs < 100, evidence.segments['journeys-touch'].driftMs);
    check('Journeys 全部與有效可見格子誤差都在 3 百分點內', evidence.segments['journeys-touch'].allMatchesTileTopErrorPercentagePoints.maxAbs < 3 && evidence.segments['journeys-touch'].tileTopErrorPercentagePoints.maxAbs < 3, { all: evidence.segments['journeys-touch'].allMatchesTileTopErrorPercentagePoints, valid: evidence.segments['journeys-touch'].tileTopErrorPercentagePoints, excluded: evidence.segments['journeys-touch'].excludedReasons });

    // 3) M4A 派生檔：既有 ffmpeg 轉碼，檢查格式、原檔位元組與短段自然播放。
    await setFile(M4A);
    const m4aReady = await ready('本機解碼');
    const m4aHash = await hashAudioSource();
    const m4aDecoded = await decodeOriginal();
    check('M4A 派生檔可在本機分析', m4aReady.sourceName === 'journeys-derived-from-mp3.m4a' && !m4aReady.buttons.full, m4aReady);
    check('M4A 播放來源位元組與派生檔一致', m4aHash === HASHES['journeys-derived-from-mp3.m4a'], { m4aHash, expected: HASHES['journeys-derived-from-mp3.m4a'] });
    check('M4A 解碼為雙聲道且長度與授權來源相同', m4aDecoded.channels === 2 && Math.abs(m4aDecoded.duration - 115.477823) < 0.2, m4aDecoded);
    await clickFull();
    const m4aStart = (await audio()).currentTime;
    await sleep(5000);
    const m4aEnd = await audio();
    evidence.observations.m4a = { decoded: m4aDecoded, sourceSha256: m4aHash, start: roundMs(m4aStart), end: roundMs(m4aEnd.currentTime) };
    check('M4A 自然播放 5 秒且未呼叫 seek', m4aEnd.currentTime - m4aStart > 4.5 && !m4aEnd.paused, evidence.observations.m4a);

    // 4) 390×844 錯誤流程與回復。
    await setFile(SILENT);
    const silent = await ready('靜音', 30000);
    check('390x844 靜音錯誤流程', !silent.hasTrack && silent.buttons.full && silent.buttons.trial && !(await audio()).hasSource, silent);
    await setFile(INVALID);
    const invalid = await ready('無法分析', 30000);
    check('390x844 解碼失敗流程', !invalid.hasTrack && invalid.buttons.full && invalid.buttons.trial, invalid);
    await setFile(M4A);
    const recovered = await ready('本機解碼');
    check('390x844 錯誤後回復可用', recovered.hasTrack && !recovered.buttons.full && (await hud()).tiles === 0, recovered);

    check('沒有外部網路請求', evidence.externalRequests.length === 0, evidence.externalRequests);
    check('沒有未捕獲頁面錯誤', evidence.pageErrors.length === 0, evidence.pageErrors);
    evidence.observations.consoleErrors = evidence.consoleErrors;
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
  console.log(`自然連續播放驗收通過 ${passed}/${evidence.checks.length} 項；證據：${RESULT}`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
