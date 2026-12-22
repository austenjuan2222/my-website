import { chartFingerprint, decodeAudioFile } from './pulse-tiles-analyzer.js?v=balance-4-library';
import { HIT_WINDOW, advance, makeRound, release, strike } from './pulse-tiles-core.js?v=balance-4-library';

const $ = id => document.getElementById(id);
const music = $('music'), board = $('board'), file = $('audio-file'), tileBox = $('tiles');
music.volume = .42;
const trial = $('trial'), full = $('full'), pause = $('pause');
const message = $('message'), feedback = $('feedback'), audioStatus = $('audio-status');
const lanes = [...$('lanes').children];
const shortcuts = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const libraryButtons = [...document.querySelectorAll('[data-track]')];
const TRACKS = {
  horizons: {
    title: 'Horizons',
    url: 'assets/pulse-tiles/music/horizons.mp3',
    file: 'horizons.mp3',
    type: 'audio/mpeg',
  },
  journeys: {
    title: 'Journeys',
    url: 'assets/pulse-tiles/music/journeys.mp3',
    file: 'journeys.mp3',
    type: 'audio/mpeg',
  },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const travel = 1.5;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const drawn = new Map();
const flashTimers = [];
const inputs = new Map();
const voices = new Map();
let audio;
let round;
let track;
let chart = [];
let sourceLabel = '';
let blobUrl;
let verdictTimer;
let suspended = false;
let animation;
let analyzing = false;
let loadToken = 0;

function clearTiles() {
  drawn.clear();
  tileBox.replaceChildren();
}

function enableEffects() {
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio ??= new Context();
    audio.resume().catch(() => {});
  } catch { /* Timing and score work if audio effects are unavailable. */ }
}

function soundTile(lane, long) {
  if (audio?.state !== 'running') return;
  const now = audio.currentTime;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.value = [392, 440, 523.25, 587.33][lane];
  envelope.gain.setValueAtTime(.001, now);
  envelope.gain.exponentialRampToValueAtTime(long ? .12 : .16, now + .012);
  oscillator.connect(envelope).connect(audio.destination);
  oscillator.start();
  if (long) {
    envelope.gain.exponentialRampToValueAtTime(.085, now + .16);
    voices.set(lane, { oscillator, envelope });
  } else {
    envelope.gain.exponentialRampToValueAtTime(.001, now + .16);
    oscillator.stop(now + .17);
  }
}

function stopFinishedVoices() {
  for (const [lane, { oscillator, envelope }] of voices) {
    if (round?.holds.has(lane)) continue;
    const now = audio.currentTime;
    envelope.gain.cancelScheduledValues(now);
    envelope.gain.setTargetAtTime(.001, now, .015);
    oscillator.stop(now + .08);
    voices.delete(lane);
  }
}

function stopAllVoices() {
  if (!audio) return voices.clear();
  const now = audio.currentTime;
  for (const { oscillator, envelope } of voices.values()) {
    try {
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.setTargetAtTime(.001, now, .01);
      oscillator.stop(now + .06);
    } catch { /* An already stopped oscillator needs no cleanup. */ }
  }
  voices.clear();
}

function clearInputs() {
  for (const lane of inputs.values()) {
    if (round) release(round, lane, music.currentTime);
  }
  inputs.clear();
  stopFinishedVoices();
}

function points() {
  return round.perfect * 100 + round.good * 65;
}

function refreshHud() {
  $('score').textContent = points();
  $('combo').textContent = round.combo;
  const span = Math.max(0.001, round.end - round.start);
  const completion = Math.round((music.currentTime - round.start) / span * 100);
  $('progress').value = clamp(completion, 0, 100);
}

function finish(notice = '') {
  cancelAnimationFrame(animation);
  clearTimeout(verdictTimer);
  clearInputs();
  music.pause();
  clearTiles();
  feedback.textContent = '';
  board.dataset.state = 'ready';
  pause.disabled = true;
  pause.textContent = '暫停';
  if (notice) message.textContent = notice;
  else {
    advance(round, round.end + HIT_WINDOW);
    refreshHud();
    message.textContent = `完成 · ${points()} 分 · 最長 ${round.best} 連擊`;
  }
  round = undefined;
}

function showTiles(time) {
  const next = reduced.matches ? round.notes.find((note, index) => index >= round.cursor && !note.result) : null;
  for (const [note, tile] of drawn) {
    if (note.result === 'holding') {
      tile.style.top = '79%';
      tile.style.height = `calc(26px + ${Math.max(0, note.time + note.duration - time) / travel * 79}%)`;
      tile.classList.add('held');
      continue;
    }
    if (!note.result && (!next || next === note)) continue;
    tile.remove();
    drawn.delete(note);
  }
  for (let index = round.cursor; index < round.notes.length; index++) {
    const note = round.notes[index];
    const future = note.time - time;
    if (future > travel) break;
    if (note.result || (next && next !== note)) continue;
    let tile = drawn.get(note);
    if (!tile) {
      tile = document.createElement('i');
      tile.className = 'tile';
      tile.style.left = (12.5 + 25 * note.lane) + '%';
      tile.dataset.lane = note.lane;
      tileBox.append(tile);
      drawn.set(note, tile);
    }
    tile.style.top = (reduced.matches ? 79 : 79 * (1 - future / travel)) + '%';
    if (note.duration) {
      tile.classList.add('long');
      tile.style.height = `calc(26px + ${note.duration / travel * 79}%)`;
    }
    tile.classList.toggle('cue', reduced.matches && future > HIT_WINDOW);
  }
}

function frame() {
  if (!round) return;
  if (!suspended && !music.paused && !music.seeking) {
    const time = music.currentTime;
    if (time >= round.end) { finish(); return; }
    const missedBefore = round.missed;
    const holdsBefore = round.holds.size;
    advance(round, time);
    stopFinishedVoices();
    if (round.missed > missedBefore) showFeedback('漏拍');
    else if (round.holds.size < holdsBefore) showFeedback('長按完成');
    refreshHud();
    showTiles(time);
  }
  animation = requestAnimationFrame(frame);
}

function resumeAudio() {
  const session = round;
  music.play().catch(error => {
    if (round === session && error.name !== 'AbortError') finish('音檔無法播放，請重新選取。');
  });
}

function start(kind) {
  if (!track || analyzing) return;
  cancelAnimationFrame(animation);
  clearTimeout(verdictTimer);
  clearInputs();
  enableEffects();
  music.pause();
  clearTiles();
  feedback.textContent = '';
  round = makeRound(kind, chart, track.duration);
  if (!round.notes.length) { finish('這段音檔沒有可玩的音符。'); return; }
  suspended = false;
  music.currentTime = round.start;
  refreshHud();
  pause.disabled = false;
  pause.textContent = '暫停';
  board.dataset.state = 'playing';
  lanes[0].focus({ preventScroll: true });
  board.scrollIntoView({ block: 'nearest' });
  resumeAudio();
  animation = requestAnimationFrame(frame);
}

function showFeedback(text) {
  clearTimeout(verdictTimer);
  feedback.textContent = text;
  verdictTimer = setTimeout(() => { feedback.textContent = ''; }, 440);
}

function press(lane, source) {
  if (!round || suspended || music.paused || music.seeking) return;
  if (inputs.has(source) || [...inputs.values()].includes(lane)) return;
  inputs.set(source, lane);
  const result = strike(round, lane, music.currentTime);
  stopFinishedVoices();
  if (result !== 'miss') soundTile(lane, result === 'hold');
  clearTimeout(flashTimers[lane]);
  const key = lanes[lane];
  key.classList.remove('hit', 'miss');
  key.classList.add(result === 'miss' ? 'miss' : 'hit');
  flashTimers[lane] = setTimeout(() => key.classList.remove('hit', 'miss'), 140);
  showFeedback({ perfect: '完美', good: '命中', miss: '踩空', hold: '按住直到尾端過線' }[result]);
  refreshHud();
}

function lift(source) {
  const lane = inputs.get(source);
  if (lane === undefined) return;
  inputs.delete(source);
  if (!round) return;
  const result = release(round, lane, music.currentTime);
  if (result) showFeedback(result === 'early' ? '太早放開' : '長按完成');
  stopFinishedVoices();
  refreshHud();
}

lanes.forEach((button, lane) => {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    press(lane, 'pointer:' + event.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, event => lift('pointer:' + event.pointerId));
  }
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    press(lane, 'activation');
    lift('activation');
  });
});
addEventListener('keydown', event => {
  if (!round || analyzing || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.target.closest('input')) return;
  const lane = event.code === 'Enter' || event.code === 'Space'
    ? lanes.indexOf(event.target) : shortcuts.indexOf(event.code);
  if (lane < 0) return;
  event.preventDefault();
  press(lane, 'key:' + event.code);
});
addEventListener('keyup', event => lift('key:' + event.code));
addEventListener('blur', clearInputs);
trial.addEventListener('click', () => start('trial'));
full.addEventListener('click', () => start('full'));
pause.addEventListener('click', () => {
  if (!round) return;
  suspended = !suspended;
  pause.textContent = suspended ? '繼續' : '暫停';
  board.dataset.state = suspended ? 'paused' : 'playing';
  if (suspended) {
    message.textContent = '已暫停';
    clearInputs();
    music.pause();
  } else {
    lanes[0].focus({ preventScroll: true });
    resumeAudio();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && round && !suspended) pause.click();
});

function formatTime(seconds) {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function clearAudioSource() {
  music.pause();
  music.removeAttribute('src');
  music.load();
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = null;
}

function releaseSource() {
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = null;
  music.pause();
  music.removeAttribute('src');
  music.load();
}

async function prepare(selected) {
  const token = ++loadToken;
  sourceLabel = selected.name || '本機音檔';
  analyzing = true;
  if (round) finish('音檔已更換');
  stopAllVoices();
  inputs.clear();
  clearTiles();
  feedback.textContent = '';
  trial.disabled = full.disabled = pause.disabled = true;
  $('audio-options').open = true;
  board.dataset.state = 'analyzing';
  message.textContent = '正在分析音檔…';
  audioStatus.textContent = '正在讀取音檔…';
  releaseSource();
  blobUrl = URL.createObjectURL(selected);
  music.src = blobUrl;
  music.load();
  chart = [];
  track = null;

  try {
    const result = await decodeAudioFile(selected, status => {
      if (token === loadToken) audioStatus.textContent = status;
    });
    if (token !== loadToken) return;
    if (result.silent) throw new Error('音檔近乎靜音，無法產譜。');
    if (result.duration < 4) throw new Error('音檔過短（至少 4 秒），無法產譜。');
    if (!result.chart.length) throw new Error('找不到可用的節拍與瞬態，請換一個音檔。');
    chart = result.chart;
    track = result;
    full.disabled = false;
    trial.disabled = makeRound('trial', chart, result.duration).notes.length === 0;
    pause.disabled = true;
    board.dataset.state = 'ready';
    message.textContent = '按下試玩或全曲開始';
    audioStatus.textContent = `${formatTime(result.duration)} · ${Math.round(result.bpm)} BPM · ${chart.length} 格 · ${result.confidence >= 0.35 ? '節拍清晰' : '節拍粗略'} · 本機解碼`;
  } catch (error) {
    if (token !== loadToken) return;
    clearAudioSource();
    chart = [];
    track = null;
    sourceLabel = '';
    full.disabled = trial.disabled = true;
    board.dataset.state = 'ready';
    message.textContent = '請重新選擇音檔';
    audioStatus.textContent = `無法分析：${error.message || '請重新選取音檔。'}`;
  } finally {
    if (token === loadToken) analyzing = false;
  }
}

file.addEventListener('change', () => {
  const selected = file.files[0];
  if (!selected) return;
  for (const button of libraryButtons) button.setAttribute('aria-pressed', 'false');
  $('track-credit').textContent = "曲目署名：'Horizons' / 'Journeys' by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au";
  prepare(selected);
});

async function chooseTrack(id) {
  const item = TRACKS[id];
  if (!item) return;
  const requested = ++loadToken;
  analyzing = true;
  if (round) finish('音檔已更換');
  stopAllVoices();
  inputs.clear();
  clearTiles();
  feedback.textContent = '';
  trial.disabled = full.disabled = pause.disabled = true;
  board.dataset.state = 'analyzing';
  message.textContent = '正在讀取曲庫音檔…';
  audioStatus.textContent = `正在讀取 ${item.title}…`;
  try {
    const response = await fetch(item.url, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    if (requested !== loadToken) return;
    const selected = new File([buffer], item.file, { type: item.type });
    await prepare(selected);
    if (track) {
      for (const button of libraryButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.track === id));
      }
      $('track-credit').textContent = `'${item.title}' by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au`;
    }
  } catch (error) {
    if (requested !== loadToken) return;
    clearAudioSource();
    chart = [];
    track = null;
    sourceLabel = '';
    full.disabled = trial.disabled = true;
    board.dataset.state = 'ready';
    message.textContent = '請重新選擇音檔';
    audioStatus.textContent = `曲庫讀取失敗：${error.message || '請稍後再試。'}`;
    analyzing = false;
  }
}

for (const button of libraryButtons) {
  button.addEventListener('click', () => chooseTrack(button.dataset.track));
}
music.addEventListener('error', () => {
  if (analyzing || !track) return;
  if (round) finish('音檔無法播放');
  full.disabled = trial.disabled = true;
  $('audio-options').open = true;
  audioStatus.textContent = '音檔無法播放，請在音檔設定重新選取。';
});
music.addEventListener('ended', () => { if (round) finish(); });

$('audio-options').open = true;
audioStatus.textContent = '先選擇本機音檔。檔案只在這台裝置解碼與播放。';

if (new URLSearchParams(location.search).has('test')) {
  window.__pulseTiles = {
    status: () => ({
      analyzing,
      hasTrack: !!track,
      duration: track?.duration ?? music.duration,
      bpm: track?.bpm ?? 0,
      confidence: track?.confidence ?? 0,
      chartLength: chart.length,
      fingerprint: chartFingerprint(chart),
      sourceName: sourceLabel,
      sourceSize: track?.size ?? 0,
      statusText: audioStatus.textContent,
      boardState: board.dataset.state,
      buttons: { trial: trial.disabled, full: full.disabled, pause: pause.disabled },
    }),
    chart: () => chart.map(([time, lane, long = 0]) => ({ time, lane, long })),
    round: () => round ? {
      start: round.start,
      end: round.end,
      perfect: round.perfect,
      good: round.good,
      missed: round.missed,
      mistakes: round.mistakes,
      combo: round.combo,
      best: round.best,
      holds: [...round.holds.keys()],
      notes: round.notes.map(note => ({ ...note })),
    } : null,
    audio: () => ({
      currentTime: music.currentTime,
      duration: music.duration,
      paused: music.paused,
      seeking: music.seeking,
      volume: music.volume,
      hasSource: !!music.getAttribute('src'),
      src: music.getAttribute('src') || '',
    }),
    hud: () => ({
      score: $('score').textContent,
      combo: $('combo').textContent,
      progress: Number($('progress').value),
      tiles: tileBox.children.length,
      message: message.textContent,
      feedback: feedback.textContent,
    }),
    seek: time => {
      const limit = music.duration || track?.duration || time;
      music.currentTime = clamp(time, 0, limit);
    },
  };
}
