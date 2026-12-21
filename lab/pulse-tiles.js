import { TRACK } from './pulse-tiles-chart.js?v=holds';
import { HIT_WINDOW, advance, makeRound, release, strike } from './pulse-tiles-core.js?v=holds';

const $ = id => document.getElementById(id);
const music = $('music'), board = $('board'), file = $('audio-file'), tileBox = $('tiles');
const trial = $('trial'), full = $('full'), pause = $('pause');
const message = $('message'), feedback = $('feedback'), audioStatus = $('audio-status');
const lanes = [...$('lanes').children];
const shortcuts = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const travel = 1.5;
const drawn = new Map();
const flashTimers = [];
const inputs = new Map();
const voices = new Map();
let audio;
let round;
let blobUrl;
let verdictTimer;
let suspended = false;
let animation;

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
  envelope.gain.exponentialRampToValueAtTime(long ? .09 : .12, now + .012);
  oscillator.connect(envelope).connect(audio.destination);
  oscillator.start();
  if (long) {
    envelope.gain.exponentialRampToValueAtTime(.062, now + .16);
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
  const completion = Math.round((music.currentTime - round.start) / (round.end - round.start) * 100);
  $('progress').value = Math.max(0, Math.min(completion, 100));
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
  cancelAnimationFrame(animation);
  clearTimeout(verdictTimer);
  clearInputs();
  enableEffects();
  music.pause();
  clearTiles();
  feedback.textContent = '';
  round = makeRound(kind, music.duration);
  if (!round.notes.length) { finish('這個音檔長度與譜面不符。'); return; }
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
  if (!round || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.target.closest('input')) return;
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

function prepare(src) {
  if (round) finish('音檔已更換');
  full.disabled = trial.disabled = true;
  music.src = src;
  audioStatus.textContent = '正在讀取音檔…';
}

file.addEventListener('change', () => {
  const selected = file.files[0];
  if (!selected) return;
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = URL.createObjectURL(selected);
  prepare(blobUrl);
});
music.addEventListener('loadedmetadata', () => {
  const matches = Math.abs(music.duration - TRACK.duration) < 3;
  full.disabled = trial.disabled = !matches;
  audioStatus.textContent = matches ? '4:29 · 30 秒試玩從 0:45 開始' : '請選擇約 4 分 29 秒的《しわあわせ》版本。';
});
music.addEventListener('error', () => {
  if (round) finish('音檔無法播放');
  full.disabled = trial.disabled = true;
  $('audio-options').open = true;
  audioStatus.textContent = '無法載入音檔，請在音檔設定重新選取。';
});
music.addEventListener('ended', () => { if (round) finish(); });

if (location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('local')) {
  prepare('/__pulse_preview__/shiwa.m4a');
} else {
  $('audio-options').open = true;
  audioStatus.textContent = '先選擇音檔。檔案只在這台裝置播放。';
}
